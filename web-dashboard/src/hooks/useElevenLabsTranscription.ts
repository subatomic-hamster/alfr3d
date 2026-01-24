import { useState, useCallback, useEffect, useRef } from 'react';
import { apiClient } from '@/lib/api';
import type { TranscriptionWord } from '@/lib/api';
import { useAuth } from '@/auth/useAuth';

export interface TranscriptResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
  timestamp: Date;
  words?: TranscriptionWord[];
  language?: string;
}

export interface UseElevenLabsTranscriptionOptions {
  /** How often to send audio for transcription (ms) */
  transcriptionIntervalMs?: number;
  /** Minimum audio duration before sending (ms) */
  minAudioDurationMs?: number;
  /** Callback when transcription is received */
  onTranscript?: (result: TranscriptResult) => void;
  /** Callback when error occurs */
  onError?: (error: string) => void;
  /** Enable voice activity detection to filter out silence/background noise */
  enableVAD?: boolean;
  /** VAD threshold (0-1) - audio level must exceed this to be considered speech */
  vadThreshold?: number;
  /** Minimum duration of speech required to trigger transcription (ms) */
  minSpeechDurationMs?: number;
}

export interface UseElevenLabsTranscriptionReturn {
  /** Whether the service is available */
  isAvailable: boolean;
  /** Whether the service availability is being checked */
  isCheckingAvailability: boolean;
  /** Whether actively recording */
  isListening: boolean;
  /** Whether transcription is in progress */
  isTranscribing: boolean;
  /** Whether speech is currently detected (VAD) */
  isSpeechDetected: boolean;
  /** Current audio level (0-1) */
  audioLevel: number;
  /** Current transcript (latest) */
  transcript: string;
  /** All transcript results */
  transcriptHistory: TranscriptResult[];
  /** Error message if any */
  error: string | null;
  /** Start listening/recording */
  startListening: () => Promise<void>;
  /** Stop listening/recording */
  stopListening: () => void;
  /** Toggle listening */
  toggleListening: () => void;
  /** Clear transcript history */
  clearTranscripts: () => void;
  /** Check service availability */
  checkAvailability: () => Promise<boolean>;
}

/**
 * Custom hook for ElevenLabs-powered speech-to-text transcription
 * 
 * Records audio from the microphone in complete segments and sends them
 * to the server for transcription using ElevenLabs Scribe v2.
 * 
 * The recording strategy stops and restarts the MediaRecorder for each
 * transcription cycle to ensure complete, valid audio files are sent.
 */
export function useElevenLabsTranscription(
  options: UseElevenLabsTranscriptionOptions = {}
): UseElevenLabsTranscriptionReturn {
  const {
    transcriptionIntervalMs = 4000, // Record for 4 seconds then transcribe
    minAudioDurationMs = 1500, // Minimum 1.5 seconds of audio
    onTranscript,
    onError,
    enableVAD = true, // Enable VAD by default
    vadThreshold = 0.015, // Audio level threshold (0-1) for speech detection
    minSpeechDurationMs = 500, // Minimum 500ms of speech to trigger transcription
  } = options;

  const { getAccessToken } = useAuth();

  const [isAvailable, setIsAvailable] = useState(false);
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSpeechDetected, setIsSpeechDetected] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [transcriptHistory, setTranscriptHistory] = useState<TranscriptResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Refs for audio recording
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const cycleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const shouldContinueRef = useRef(false);
  const isProcessingRef = useRef(false);
  const tokenRef = useRef<string | null>(null);
  const mimeTypeRef = useRef<string>('audio/webm');
  const recordingStartTimeRef = useRef<number>(0);

  // VAD refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vadIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const speechStartTimeRef = useRef<number | null>(null);
  const hasSpeechInCycleRef = useRef(false);
  const speechDurationRef = useRef<number>(0);

  // Get and cache access token
  useEffect(() => {
    const fetchToken = async () => {
      const token = await getAccessToken();
      tokenRef.current = token;
    };
    fetchToken();
  }, [getAccessToken]);

  // Check service availability on mount
  useEffect(() => {
    checkAvailability();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      shouldContinueRef.current = false;
      cleanupRecording();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Check if transcription service is available
   */
  const checkAvailability = useCallback(async (): Promise<boolean> => {
    setIsCheckingAvailability(true);
    try {
      const token = tokenRef.current || (await getAccessToken());
      const response = await apiClient.getTranscriptionStatus(token || undefined);
      const available = response.success && response.data?.available === true;
      setIsAvailable(available);
      setIsCheckingAvailability(false);
      return available;
    } catch (err) {
      console.error('Failed to check transcription availability:', err);
      setIsAvailable(false);
      setIsCheckingAvailability(false);
      return false;
    }
  }, [getAccessToken]);

  /**
   * Convert audio blob to base64
   */
  const blobToBase64 = useCallback((blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        // Remove data URL prefix (e.g., "data:audio/webm;base64,")
        const base64Data = base64.split(',')[1] || base64;
        resolve(base64Data);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }, []);

  /**
   * Send complete audio for transcription
   */
  const transcribeAudio = useCallback(async (audioBlob: Blob) => {
    if (audioBlob.size < 1000) {
      console.log('Audio too small, skipping:', audioBlob.size);
      return;
    }

    if (isProcessingRef.current) {
      console.log('Already processing, skipping...');
      return;
    }

    isProcessingRef.current = true;
    setIsTranscribing(true);

    try {
      const base64Audio = await blobToBase64(audioBlob);
      
      // Determine file extension from mime type
      const ext = mimeTypeRef.current.includes('webm') ? 'webm' : 
                  mimeTypeRef.current.includes('mp4') ? 'mp4' : 
                  mimeTypeRef.current.includes('ogg') ? 'ogg' : 'webm';
      
      console.log('Sending audio for transcription:', {
        size: audioBlob.size,
        type: audioBlob.type,
        base64Length: base64Audio.length,
        extension: ext,
      });

      const token = tokenRef.current || (await getAccessToken());
      const response = await apiClient.transcribeChunk(
        base64Audio,
        `recording.${ext}`,
        token || undefined
      );

      if (response.success && response.data) {
        const { text, words, language_code } = response.data;
        
        if (text && text.trim()) {
          const result: TranscriptResult = {
            transcript: text.trim(),
            confidence: words?.[0]?.confidence || 1,
            isFinal: true,
            timestamp: new Date(),
            words,
            language: language_code,
          };

          setTranscript(text.trim());
          setTranscriptHistory((prev) => [...prev, result]);
          onTranscript?.(result);
          
          console.log('Transcription received:', text);
        } else {
          console.log('No speech detected in audio');
        }
      } else if (response.error) {
        console.warn('Transcription error:', response.error);
        // Don't show error for common non-issues
        if (!response.error.includes('empty') && 
            !response.error.includes('no speech') &&
            !response.error.includes('too short')) {
          setError(response.error);
          onError?.(response.error);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Transcription failed';
      console.error('Transcription error:', err);
      setError(message);
      onError?.(message);
    } finally {
      setIsTranscribing(false);
      isProcessingRef.current = false;
    }
  }, [getAccessToken, blobToBase64, onTranscript, onError]);

  /**
   * Cleanup recording resources
   */
  const cleanupRecording = useCallback(() => {
    if (cycleTimerRef.current) {
      clearTimeout(cycleTimerRef.current);
      cycleTimerRef.current = null;
    }

    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore errors when stopping
      }
    }

    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {
        // Ignore errors when closing
      }
      audioContextRef.current = null;
      analyserRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    setIsSpeechDetected(false);
    setAudioLevel(0);
  }, []);

  /**
   * Start a single recording cycle
   */
  const startRecordingCycle = useCallback(async () => {
    if (!shouldContinueRef.current || !streamRef.current) {
      return;
    }

    // Check if stream is still active
    if (!streamRef.current.active) {
      console.log('Stream no longer active, stopping...');
      setIsListening(false);
      return;
    }

    audioChunksRef.current = [];
    recordingStartTimeRef.current = Date.now();
    hasSpeechInCycleRef.current = false;
    speechDurationRef.current = 0;

    try {
      const mediaRecorder = new MediaRecorder(streamRef.current, {
        mimeType: mimeTypeRef.current,
        audioBitsPerSecond: 128000,
      });

      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const recordingDuration = Date.now() - recordingStartTimeRef.current;
        
        // Only transcribe if we have enough audio AND (VAD disabled OR speech was detected)
        const shouldTranscribe = audioChunksRef.current.length > 0 && 
          recordingDuration >= minAudioDurationMs &&
          (!enableVAD || (hasSpeechInCycleRef.current && speechDurationRef.current >= minSpeechDurationMs));

        if (shouldTranscribe) {
          const audioBlob = new Blob(audioChunksRef.current, { type: mimeTypeRef.current });
          console.log('Recording cycle complete (speech detected):', {
            duration: recordingDuration,
            speechDuration: speechDurationRef.current,
            blobSize: audioBlob.size,
            chunks: audioChunksRef.current.length,
          });
          
          // Transcribe in background
          transcribeAudio(audioBlob);
        } else if (enableVAD) {
          console.log('Skipping transcription - no significant speech detected:', {
            duration: recordingDuration,
            speechDuration: speechDurationRef.current,
            hasSpeech: hasSpeechInCycleRef.current,
          });
        }

        // Start next cycle if we should continue
        if (shouldContinueRef.current) {
          // Small delay before starting next cycle
          cycleTimerRef.current = setTimeout(() => {
            startRecordingCycle();
          }, 100);
        }
      };

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        if (shouldContinueRef.current) {
          // Try to recover
          cycleTimerRef.current = setTimeout(() => {
            startRecordingCycle();
          }, 500);
        }
      };

      // Start recording
      mediaRecorder.start();
      
      // Schedule stop after interval
      cycleTimerRef.current = setTimeout(() => {
        if (mediaRecorder.state === 'recording') {
          mediaRecorder.stop();
        }
      }, transcriptionIntervalMs);

    } catch (err) {
      console.error('Failed to start recording cycle:', err);
      if (shouldContinueRef.current) {
        // Try to recover
        cycleTimerRef.current = setTimeout(() => {
          startRecordingCycle();
        }, 1000);
      }
    }
  }, [transcriptionIntervalMs, minAudioDurationMs, minSpeechDurationMs, enableVAD, transcribeAudio]);

  /**
   * Start listening/recording
   */
  const startListening = useCallback(async () => {
    if (!isAvailable) {
      setError('Transcription service not available');
      return;
    }

    // Clean up any existing recording
    cleanupRecording();
    
    setError(null);
    shouldContinueRef.current = true;

    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;

      // Set up VAD (Voice Activity Detection) if enabled
      if (enableVAD) {
        try {
          const audioContext = new AudioContext();
          audioContextRef.current = audioContext;
          
          const analyser = audioContext.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.5;
          analyserRef.current = analyser;
          
          const source = audioContext.createMediaStreamSource(stream);
          source.connect(analyser);
          
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          
          // Monitor audio levels
          vadIntervalRef.current = setInterval(() => {
            if (!analyserRef.current) return;
            
            analyserRef.current.getByteFrequencyData(dataArray);
            
            // Calculate average level (0-1)
            const sum = dataArray.reduce((a, b) => a + b, 0);
            const avg = sum / dataArray.length / 255;
            setAudioLevel(avg);
            
            // Check if audio exceeds threshold
            const isSpeaking = avg > vadThreshold;
            setIsSpeechDetected(isSpeaking);
            
            if (isSpeaking) {
              hasSpeechInCycleRef.current = true;
              
              // Track speech duration
              if (speechStartTimeRef.current === null) {
                speechStartTimeRef.current = Date.now();
              } else {
                speechDurationRef.current = Date.now() - speechStartTimeRef.current;
              }
            } else {
              // Reset speech start time when silence detected
              if (speechStartTimeRef.current !== null) {
                speechStartTimeRef.current = null;
              }
            }
          }, 50); // Check every 50ms
          
          console.log('VAD enabled with threshold:', vadThreshold);
        } catch (vadErr) {
          console.warn('Failed to set up VAD, continuing without it:', vadErr);
        }
      }

      // Determine best supported mime type
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        mimeTypeRef.current = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        mimeTypeRef.current = 'audio/webm';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeTypeRef.current = 'audio/mp4';
      } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
        mimeTypeRef.current = 'audio/ogg;codecs=opus';
      } else {
        mimeTypeRef.current = 'audio/webm'; // Fallback
      }

      console.log('Starting transcription with mime type:', mimeTypeRef.current);
      
      setIsListening(true);
      
      // Start the first recording cycle
      startRecordingCycle();

    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start recording';
      console.error('Failed to start recording:', err);
      
      shouldContinueRef.current = false;
      
      if (message.includes('Permission denied') || message.includes('NotAllowedError')) {
        setError('Microphone access denied. Please allow microphone access.');
      } else if (message.includes('NotFoundError')) {
        setError('No microphone found. Please check your audio devices.');
      } else {
        setError(message);
      }
      
      onError?.(message);
    }
  }, [isAvailable, cleanupRecording, startRecordingCycle, onError, enableVAD, vadThreshold]);

  /**
   * Stop listening/recording
   */
  const stopListening = useCallback(() => {
    shouldContinueRef.current = false;
    cleanupRecording();
    setIsListening(false);
  }, [cleanupRecording]);

  /**
   * Toggle listening
   */
  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  /**
   * Clear transcript history
   */
  const clearTranscripts = useCallback(() => {
    setTranscript('');
    setTranscriptHistory([]);
  }, []);

  return {
    isAvailable,
    isCheckingAvailability,
    isListening,
    isTranscribing,
    isSpeechDetected,
    audioLevel,
    transcript,
    transcriptHistory,
    error,
    startListening,
    stopListening,
    toggleListening,
    clearTranscripts,
    checkAvailability,
  };
}
