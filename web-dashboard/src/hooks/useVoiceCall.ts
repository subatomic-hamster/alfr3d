/**
 * Custom hook for voice calling with Friday
 * Custom hook for voice calling with Alfr3d
 * 
 * Integrates ElevenLabs transcription with AI chat to create a voice call experience.
 * When a user speaks, the transcript is sent to Gemini, and the AI response is played back.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { socketClient } from '@/lib/socket';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/auth/useAuth';
import { useSocketEvent } from '@/hooks/useSocket';

export interface VoiceCallMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  audioData?: string;
}

export interface UseVoiceCallOptions {
  /** Called when a new message is added */
  onMessage?: (message: VoiceCallMessage) => void;
  /** Called when AI starts/stops speaking */
  onSpeaking?: (isSpeaking: boolean) => void;
  /** Called when an error occurs */
  onError?: (error: string) => void;
  /** Minimum silence duration before sending transcript (ms) */
  silenceBeforeSend?: number;
  /** Auto-play AI audio responses */
  autoPlayAudio?: boolean;
  /** Audio playback speed (1.0 = normal) */
  playbackRate?: number;
}

export interface UseVoiceCallReturn {
  /** Whether a call is active */
  isCallActive: boolean;
  /** Whether waiting for AI response */
  isProcessing: boolean;
  /** Whether AI audio is playing */
  isSpeaking: boolean;
  /** Call duration in seconds */
  callDuration: number;
  /** Conversation messages */
  messages: VoiceCallMessage[];
  /** Current conversation ID */
  conversationId: string | null;
  /** Error message if any */
  error: string | null;
  /** Start a voice call */
  startCall: () => Promise<void>;
  /** End the call */
  endCall: () => void;
  /** Process a transcript (send to AI) */
  processTranscript: (transcript: string) => void;
  /** Clear messages */
  clearMessages: () => void;
}

export function useVoiceCall(options: UseVoiceCallOptions = {}): UseVoiceCallReturn {
  const {
    onMessage,
    onSpeaking,
    onError,
    autoPlayAudio = true,
    playbackRate = 1.15,
  } = options;

  const { getAccessToken } = useAuth();

  const [isCallActive, setIsCallActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [messages, setMessages] = useState<VoiceCallMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const callStartTimeRef = useRef<number | null>(null);
  const durationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastTranscriptRef = useRef<string>('');
  const processingRef = useRef(false);

  /**
   * Update speaking state and notify callback
   */
  const setSpeakingState = useCallback((speaking: boolean) => {
    setIsSpeaking(speaking);
    onSpeaking?.(speaking);
  }, [onSpeaking]);

  /**
   * Play audio from base64 data
   */
  const playAudio = useCallback((audioData: string) => {
    if (!autoPlayAudio) return;

    try {
      // Stop any currently playing audio
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

      // Convert base64 to blob and play
      const binaryString = atob(audioData);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'audio/mpeg' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);

      audio.playbackRate = playbackRate;
      audioRef.current = audio;

      setSpeakingState(true);

      audio.onended = () => {
        URL.revokeObjectURL(url);
        audioRef.current = null;
        setSpeakingState(false);
      };

      audio.onerror = () => {
        URL.revokeObjectURL(url);
        audioRef.current = null;
        setSpeakingState(false);
      };

      audio.play().catch(err => {
        console.error('Failed to play audio:', err);
        setSpeakingState(false);
      });
    } catch (err) {
      console.error('Failed to decode audio:', err);
      setSpeakingState(false);
    }
  }, [autoPlayAudio, playbackRate, setSpeakingState]);

  /**
   * Handle AI response from socket
   */
  useSocketEvent('ai_response', (data) => {
    if (!isCallActive) return;

    setIsProcessing(false);
    processingRef.current = false;

    const aiMessage: VoiceCallMessage = {
      id: `ai-${Date.now()}`,
      role: 'assistant',
      content: data.text,
      timestamp: new Date(),
      audioData: data.audioData,
    };

    setMessages(prev => [...prev, aiMessage]);
    onMessage?.(aiMessage);

    // Play audio if available
    if (data.audioData) {
      playAudio(data.audioData);
    }
  });

  /**
   * Handle socket errors
   */
  useSocketEvent('error', (data) => {
    if (!isCallActive) return;

    setIsProcessing(false);
    processingRef.current = false;
    setError(data.message);
    onError?.(data.message);
  });

  /**
   * Start a voice call
   */
  const startCall = useCallback(async () => {
    if (isCallActive) return;

    setError(null);
    setMessages([]);
    lastTranscriptRef.current = '';

    try {
      // Create a new conversation
      const token = await getAccessToken();
      const response = await apiClient.createConversation(
        { source: 'voice_call', title: 'Voice Call' },
        token ?? undefined
      );

      if (response.success && response.data) {
        setConversationId(response.data.id);
      } else {
        // Fallback to a generated ID if API fails
        setConversationId(`call-${Date.now()}`);
      }

      // Start call
      setIsCallActive(true);
      callStartTimeRef.current = Date.now();

      // Start duration timer
      durationIntervalRef.current = setInterval(() => {
        if (callStartTimeRef.current) {
          setCallDuration(Math.floor((Date.now() - callStartTimeRef.current) / 1000));
        }
      }, 1000);

      console.log('Voice call started');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start call';
      setError(message);
      onError?.(message);
    }
  }, [isCallActive, getAccessToken, onError]);

  /**
   * End the voice call
   */
  const endCall = useCallback(() => {
    if (!isCallActive) return;

    // Stop duration timer
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }

    // Stop any playing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    setIsCallActive(false);
    setIsProcessing(false);
    setIsSpeaking(false);
    setSpeakingState(false);
    callStartTimeRef.current = null;
    processingRef.current = false;

    console.log('Voice call ended');
  }, [isCallActive, setSpeakingState]);

  /**
   * Process a transcript and send to AI
   */
  const processTranscript = useCallback((transcript: string) => {
    if (!isCallActive || !conversationId || processingRef.current) return;
    
    const trimmedTranscript = transcript.trim();
    if (!trimmedTranscript) return;

    // Skip if same as last transcript (avoid duplicates)
    if (trimmedTranscript === lastTranscriptRef.current) return;
    lastTranscriptRef.current = trimmedTranscript;

    // Add user message
    const userMessage: VoiceCallMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmedTranscript,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    onMessage?.(userMessage);

    // Send to AI
    setIsProcessing(true);
    processingRef.current = true;
    socketClient.sendMessage(conversationId, trimmedTranscript);

    console.log('Sent transcript to AI:', trimmedTranscript);
  }, [isCallActive, conversationId, onMessage]);

  /**
   * Clear all messages
   */
  const clearMessages = useCallback(() => {
    setMessages([]);
    lastTranscriptRef.current = '';
  }, []);

  /**
   * Cleanup on unmount
   */
  useEffect(() => {
    return () => {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  return {
    isCallActive,
    isProcessing,
    isSpeaking,
    callDuration,
    messages,
    conversationId,
    error,
    startCall,
    endCall,
    processTranscript,
    clearMessages,
  };
}
