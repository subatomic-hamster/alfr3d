import { useState, useCallback, useEffect, useRef } from 'react';

// Type definitions for Web Speech API
interface WebSpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: WebSpeechRecognitionResultList;
}

interface WebSpeechRecognitionResultList {
  readonly length: number;
  item(index: number): WebSpeechRecognitionResult;
  [index: number]: WebSpeechRecognitionResult;
}

interface WebSpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): WebSpeechRecognitionAlternative;
  [index: number]: WebSpeechRecognitionAlternative;
}

interface WebSpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface WebSpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message?: string;
}

interface WebSpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((this: WebSpeechRecognitionInstance, ev: Event) => void) | null;
  onend: ((this: WebSpeechRecognitionInstance, ev: Event) => void) | null;
  onerror: ((this: WebSpeechRecognitionInstance, ev: WebSpeechRecognitionErrorEvent) => void) | null;
  onresult: ((this: WebSpeechRecognitionInstance, ev: WebSpeechRecognitionEvent) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface WebSpeechRecognitionConstructor {
  new (): WebSpeechRecognitionInstance;
}

// Extend Window interface for Speech Recognition API
declare global {
  interface Window {
    SpeechRecognition: WebSpeechRecognitionConstructor;
    webkitSpeechRecognition: WebSpeechRecognitionConstructor;
  }
}

export interface SpeechTranscriptResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
  timestamp: Date;
}

export interface UseSpeechRecognitionOptions {
  /** Language for recognition (default: 'en-US') */
  language?: string;
  /** Whether to return continuous results (default: true) */
  continuous?: boolean;
  /** Return interim results while speaking (default: true) */
  interimResults?: boolean;
  /** Maximum alternatives to return (default: 1) */
  maxAlternatives?: number;
  /** Auto-restart on end (default: true) */
  autoRestart?: boolean;
}

export interface UseSpeechRecognitionReturn {
  /** Whether speech recognition is supported in this browser */
  isSupported: boolean;
  /** Whether actively listening */
  isListening: boolean;
  /** Current transcript (interim or final) */
  transcript: string;
  /** Final transcripts history */
  transcriptHistory: SpeechTranscriptResult[];
  /** Error message if any */
  error: string | null;
  /** Start listening */
  startListening: () => void;
  /** Stop listening */
  stopListening: () => void;
  /** Toggle listening */
  toggleListening: () => void;
  /** Clear transcript history */
  clearTranscripts: () => void;
}

/**
 * Custom hook for browser-based speech recognition using Web Speech API
 */
export function useSpeechRecognition(
  options: UseSpeechRecognitionOptions = {}
): UseSpeechRecognitionReturn {
  const {
    language = 'en-US',
    continuous = true,
    interimResults = true,
    maxAlternatives = 1,
    autoRestart = true,
  } = options;

  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [transcriptHistory, setTranscriptHistory] = useState<SpeechTranscriptResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<WebSpeechRecognitionInstance | null>(null);
  const shouldRestartRef = useRef(false);

  // Check for browser support
  useEffect(() => {
    const SpeechRecognitionAPI =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    setIsSupported(!!SpeechRecognitionAPI); // eslint-disable-line react-hooks/set-state-in-effect

    if (SpeechRecognitionAPI) {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = language;
      recognition.continuous = continuous;
      recognition.interimResults = interimResults;
      recognition.maxAlternatives = maxAlternatives;

      recognition.onstart = () => {
        setIsListening(true);
        setError(null);
        console.log('Speech recognition started');
      };

      recognition.onend = () => {
        setIsListening(false);
        console.log('Speech recognition ended');

        // Auto-restart if enabled and intended to keep listening
        if (autoRestart && shouldRestartRef.current) {
          try {
            recognition.start();
          } catch (err) {
            console.warn('Failed to auto-restart speech recognition:', err);
          }
        }
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);

        // Don't treat aborted as an error (happens when we stop)
        if (event.error === 'aborted') {
          return;
        }

        // Handle specific errors
        switch (event.error) {
          case 'no-speech':
            // Don't show error for no speech, just restart if auto-restart
            if (autoRestart && shouldRestartRef.current) {
              try {
                recognition.start();
              } catch {
                // Ignore
              }
            }
            break;
          case 'audio-capture':
            setError('No microphone found. Please check your microphone settings.');
            shouldRestartRef.current = false;
            break;
          case 'not-allowed':
            setError('Microphone access denied. Please allow microphone access.');
            shouldRestartRef.current = false;
            break;
          case 'network':
            setError('Network error. Speech recognition requires an internet connection.');
            break;
          default:
            setError(`Speech recognition error: ${event.error}`);
        }
      };

      recognition.onresult = (event) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcriptText = result[0].transcript;

          if (result.isFinal) {
            finalTranscript += transcriptText;

            // Add to history
            setTranscriptHistory((prev) => [
              ...prev,
              {
                transcript: transcriptText.trim(),
                confidence: result[0].confidence,
                isFinal: true,
                timestamp: new Date(),
              },
            ]);
          } else {
            interimTranscript += transcriptText;
          }
        }

        // Update current transcript
        setTranscript(finalTranscript || interimTranscript);
      };

      recognitionRef.current = recognition;
    }

    return () => {
      if (recognitionRef.current) {
        shouldRestartRef.current = false;
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
      }
    };
  }, [language, continuous, interimResults, maxAlternatives, autoRestart]);

  /**
   * Start listening
   */
  const startListening = useCallback(() => {
    if (!recognitionRef.current) {
      setError('Speech recognition not supported in this browser');
      return;
    }

    setError(null);
    shouldRestartRef.current = true;

    try {
      recognitionRef.current.start();
    } catch (err) {
      // May already be started
      console.warn('Could not start speech recognition:', err);
    }
  }, []);

  /**
   * Stop listening
   */
  const stopListening = useCallback(() => {
    shouldRestartRef.current = false;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
    }
    setIsListening(false);
  }, []);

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
    isSupported,
    isListening,
    transcript,
    transcriptHistory,
    error,
    startListening,
    stopListening,
    toggleListening,
    clearTranscripts,
  };
}
