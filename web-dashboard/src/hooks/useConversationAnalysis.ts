/**
 * useConversationAnalysis hook
 * 
 * Analyzes speech transcripts in real-time to extract contact information
 * and associate it with detected faces. Integrates with Gemini via the server
 * for intelligent extraction.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { useAuth } from '@/auth/useAuth';
import apiClient, { 
  type ExtractedContactInfo, 
  type ConversationAnalysisResult,
  type DetectedFaceContext,
  type QuickNameResult,
} from '@/lib/api';
import type { RecognizedFace } from '@/hooks/useFaceRecognition';
import type { Contact } from '@/types';

/**
 * Result of auto-creating a contact
 */
export interface AutoCreatedContact {
  name: string;
  relationship?: string;
  faceId: string;
  confidence: number;
}

/**
 * Callback for auto-creating a contact
 */
export type AutoCreateContactCallback = (
  faceId: string,
  name: string,
  metadata?: { relationship?: string; notes?: string; organization?: string; tags?: string[] }
) => Promise<boolean>;

export interface ConversationAnalysisOptions {
  /** Minimum transcript length before attempting analysis (default: 50 chars) */
  minTranscriptLength?: number;
  /** Debounce time in ms before sending for analysis (default: 2000ms) */
  analysisDebounceMs?: number;
  /** Whether to use quick name extraction for intro phrases (default: true) */
  enableQuickNameExtraction?: boolean;
  /** Patterns that trigger quick name extraction */
  introPatterns?: RegExp[];
  /** Auto-analyze on silence detection (default: true) */
  analyzeOnSilence?: boolean;
  /** Silence threshold in ms (default: 3000ms) */
  silenceThresholdMs?: number;
  /** Enable automatic contact creation for high-confidence extractions (default: true) */
  enableAutoCreate?: boolean;
  /** Minimum confidence threshold for auto-creating contacts (default: 0.7) */
  autoCreateThreshold?: number;
  /** Callback when a contact is auto-created */
  onAutoCreateContact?: AutoCreateContactCallback;
  /** Callback when a contact is successfully auto-created (for notifications) */
  onContactAutoCreated?: (contact: AutoCreatedContact) => void;
}

export interface PendingContactSuggestion {
  id: string;
  extractedInfo: ExtractedContactInfo;
  associatedFace?: RecognizedFace;
  timestamp: Date;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
}

export interface UseConversationAnalysisReturn {
  /** Whether analysis is currently in progress */
  isAnalyzing: boolean;
  /** Last analysis result */
  lastResult: ConversationAnalysisResult | null;
  /** Pending contact suggestions from analysis (only low-confidence ones not auto-created) */
  pendingSuggestions: PendingContactSuggestion[];
  /** Contacts that were auto-created */
  autoCreatedContacts: AutoCreatedContact[];
  /** Error message if any */
  error: string | null;
  /** Total transcript analyzed so far */
  transcriptBuffer: string;
  /** Manually trigger analysis of current buffer */
  analyzeNow: () => Promise<void>;
  /** Add transcript text to the buffer */
  addTranscript: (text: string, isFinal: boolean) => void;
  /** Update face context for analysis */
  updateFaces: (faces: RecognizedFace[]) => void;
  /** Update existing contacts for filtering */
  updateExistingContacts: (contacts: Contact[]) => void;
  /** Accept a suggestion and prepare contact data */
  acceptSuggestion: (suggestionId: string) => ExtractedContactInfo | null;
  /** Reject a suggestion */
  rejectSuggestion: (suggestionId: string) => void;
  /** Clear all suggestions */
  clearSuggestions: () => void;
  /** Clear the transcript buffer */
  clearBuffer: () => void;
  /** Clear error */
  clearError: () => void;
  /** Clear auto-created contacts list */
  clearAutoCreated: () => void;
}

const DEFAULT_OPTIONS: Required<ConversationAnalysisOptions> = {
  minTranscriptLength: 50,
  analysisDebounceMs: 2000,
  enableQuickNameExtraction: true,
  introPatterns: [
    /this is (\w+)/i,
    /that's (\w+)/i,
    /meet (\w+)/i,
    /i'm (\w+)/i,
    /my name is (\w+)/i,
    /call me (\w+)/i,
    /name's (\w+)/i,
  ],
  analyzeOnSilence: true,
  silenceThresholdMs: 3000,
  enableAutoCreate: true,
  autoCreateThreshold: 0.7,
  onAutoCreateContact: undefined as unknown as AutoCreateContactCallback,
  onContactAutoCreated: undefined as unknown as (contact: AutoCreatedContact) => void,
};

/**
 * Hook for analyzing conversations and extracting contact information
 */
export function useConversationAnalysis(
  options: ConversationAnalysisOptions = {}
): UseConversationAnalysisReturn {
  const { getAccessToken, isAuthenticated } = useAuth();
  
  const opts = { ...DEFAULT_OPTIONS, ...options };
  
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastResult, setLastResult] = useState<ConversationAnalysisResult | null>(null);
  const [pendingSuggestions, setPendingSuggestions] = useState<PendingContactSuggestion[]>([]);
  const [autoCreatedContacts, setAutoCreatedContacts] = useState<AutoCreatedContact[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [transcriptBuffer, setTranscriptBuffer] = useState('');
  
  // Refs for tracking state without re-renders
  const facesRef = useRef<RecognizedFace[]>([]);
  const existingContactsRef = useRef<Contact[]>([]);
  const lastAnalyzedRef = useRef<string>('');
  const analysisTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTranscriptTimeRef = useRef<number>(Date.now());

  // Clean up timeouts on unmount
  useEffect(() => {
    return () => {
      if (analysisTimeoutRef.current) clearTimeout(analysisTimeoutRef.current);
      if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
    };
  }, []);

  /**
   * Get auth token
   */
  const getToken = useCallback(async (): Promise<string | null> => {
    if (!isAuthenticated) return null;
    try {
      return await getAccessToken();
    } catch {
      return null;
    }
  }, [isAuthenticated, getAccessToken]);

  /**
   * Convert RecognizedFace to DetectedFaceContext for API
   */
  const facesToContext = useCallback((faces: RecognizedFace[]): DetectedFaceContext[] => {
    return faces.map(face => ({
      faceId: face.id,
      isRecognized: !!face.contact,
      contactName: face.contact?.name,
      confidence: face.matchConfidence || face.confidence,
    }));
  }, []);

  /**
   * Check for intro patterns in text and do quick extraction
   */
  const checkForIntroPattern = useCallback(async (text: string): Promise<QuickNameResult | null> => {
    if (!opts.enableQuickNameExtraction) return null;

    for (const pattern of opts.introPatterns) {
      if (pattern.test(text)) {
        try {
          const token = await getToken();
          const result = await apiClient.extractQuickName(text, undefined, token || undefined);
          if (result.success && result.data?.name) {
            return result.data;
          }
        } catch (err) {
          console.error('Quick name extraction failed:', err);
        }
        break; // Only try first matching pattern
      }
    }
    return null;
  }, [opts.enableQuickNameExtraction, opts.introPatterns, getToken]);

  /**
   * Main analysis function
   */
  const analyzeTranscript = useCallback(async (transcript: string) => {
    if (transcript.length < opts.minTranscriptLength) {
      return;
    }

    // Don't re-analyze the same content
    if (transcript === lastAnalyzedRef.current) {
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    try {
      const token = await getToken();
      const faceContext = facesToContext(facesRef.current);
      const existingContactsList = existingContactsRef.current.map(c => ({
        id: c.id,
        name: c.name,
      }));

      const result = await apiClient.analyzeConversation(
        transcript,
        faceContext,
        existingContactsList,
        token || undefined
      );

      if (!result.success) {
        throw new Error(result.error || 'Analysis failed');
      }

      lastAnalyzedRef.current = transcript;
      setLastResult(result.data || null);

      // Process extracted contacts
      if (result.data?.extractedContacts) {
        for (const extracted of result.data.extractedContacts) {
          // Try to find associated face
          let associatedFace: RecognizedFace | undefined;
          if (extracted.associatedFaceId) {
            associatedFace = facesRef.current.find(
              f => f.id === extracted.associatedFaceId && !f.contact
            );
          }
          // If no specific association, use first unknown face with descriptor
          if (!associatedFace) {
            associatedFace = facesRef.current.find(f => !f.contact && f.descriptor);
          }

          // Check if we should auto-create this contact
          const shouldAutoCreate = 
            opts.enableAutoCreate &&
            opts.onAutoCreateContact &&
            extracted.confidence >= opts.autoCreateThreshold &&
            associatedFace?.descriptor;

          if (shouldAutoCreate && associatedFace) {
            // Auto-create the contact
            console.log(`Auto-creating contact: ${extracted.name} (confidence: ${extracted.confidence})`);
            
            try {
              const success = await opts.onAutoCreateContact(
                associatedFace.id,
                extracted.name,
                {
                  relationship: extracted.relationship,
                  notes: extracted.notes,
                  organization: extracted.organization,
                  tags: extracted.tags,
                }
              );

              if (success) {
                const autoCreated: AutoCreatedContact = {
                  name: extracted.name,
                  relationship: extracted.relationship,
                  faceId: associatedFace.id,
                  confidence: extracted.confidence,
                };
                
                setAutoCreatedContacts(prev => [...prev, autoCreated]);
                
                // Notify callback if provided
                if (opts.onContactAutoCreated) {
                  opts.onContactAutoCreated(autoCreated);
                }
              } else {
                // Failed to auto-create, add as suggestion instead
                const suggestion: PendingContactSuggestion = {
                  id: `suggestion-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                  extractedInfo: extracted,
                  associatedFace,
                  timestamp: new Date(),
                  status: 'pending',
                };
                setPendingSuggestions(prev => [...prev, suggestion]);
              }
            } catch (err) {
              console.error('Auto-create contact failed:', err);
              // Add as suggestion on error
              const suggestion: PendingContactSuggestion = {
                id: `suggestion-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                extractedInfo: extracted,
                associatedFace,
                timestamp: new Date(),
                status: 'pending',
              };
              setPendingSuggestions(prev => [...prev, suggestion]);
            }
          } else if (!shouldAutoCreate) {
            // Low confidence or no face - add as pending suggestion
            const suggestion: PendingContactSuggestion = {
              id: `suggestion-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
              extractedInfo: extracted,
              associatedFace,
              timestamp: new Date(),
              status: 'pending',
            };
            setPendingSuggestions(prev => [...prev, suggestion]);
          }
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Analysis failed';
      setError(message);
      console.error('Conversation analysis error:', err);
    } finally {
      setIsAnalyzing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- we intentionally list specific opts properties
  }, [opts.minTranscriptLength, opts.enableAutoCreate, opts.autoCreateThreshold, opts.onAutoCreateContact, opts.onContactAutoCreated, getToken, facesToContext]);

  /**
   * Add transcript text to buffer
   */
  const addTranscript = useCallback((text: string, isFinal: boolean) => {
    lastTranscriptTimeRef.current = Date.now();

    // Reset silence timeout
    if (silenceTimeoutRef.current) {
      clearTimeout(silenceTimeoutRef.current);
    }

    if (isFinal && text.trim()) {
      setTranscriptBuffer(prev => {
        const newBuffer = prev ? `${prev} ${text.trim()}` : text.trim();
        return newBuffer;
      });

      // Check for intro patterns immediately on final transcripts
      if (opts.enableQuickNameExtraction) {
        checkForIntroPattern(text).then(async (quickResult) => {
          if (quickResult?.name) {
            // Find unknown face with descriptor
            const unknownFace = facesRef.current.find(f => !f.contact && f.descriptor);
            
            if (unknownFace) {
              // Check if we should auto-create
              const shouldAutoCreate = 
                opts.enableAutoCreate &&
                opts.onAutoCreateContact &&
                quickResult.confidence >= opts.autoCreateThreshold;

              if (shouldAutoCreate) {
                // Auto-create contact from quick extraction
                console.log(`Quick auto-create: ${quickResult.name} (confidence: ${quickResult.confidence})`);
                
                try {
                  const success = await opts.onAutoCreateContact(
                    unknownFace.id,
                    quickResult.name,
                    {
                      relationship: quickResult.relationship || undefined,
                      notes: 'Auto-created from voice introduction',
                    }
                  );

                  if (success) {
                    const autoCreated: AutoCreatedContact = {
                      name: quickResult.name,
                      relationship: quickResult.relationship || undefined,
                      faceId: unknownFace.id,
                      confidence: quickResult.confidence,
                    };
                    
                    setAutoCreatedContacts(prev => [...prev, autoCreated]);
                    
                    if (opts.onContactAutoCreated) {
                      opts.onContactAutoCreated(autoCreated);
                    }
                    return; // Don't add as suggestion if auto-created
                  }
                } catch (err) {
                  console.error('Quick auto-create failed:', err);
                }
              }

              // If not auto-created, add as suggestion
              const suggestion: PendingContactSuggestion = {
                id: `quick-${Date.now()}`,
                extractedInfo: {
                  name: quickResult.name,
                  confidence: quickResult.confidence,
                  relationship: quickResult.relationship || undefined,
                  extractionReason: 'Quick extraction from introduction phrase',
                },
                associatedFace: unknownFace,
                timestamp: new Date(),
                status: 'pending',
              };
              setPendingSuggestions(prev => [...prev, suggestion]);
            }
          }
        });
      }

      // Debounce full analysis
      if (analysisTimeoutRef.current) {
        clearTimeout(analysisTimeoutRef.current);
      }
      
      analysisTimeoutRef.current = setTimeout(() => {
        setTranscriptBuffer(current => {
          if (current.length >= opts.minTranscriptLength) {
            analyzeTranscript(current);
          }
          return current;
        });
      }, opts.analysisDebounceMs);

      // Set up silence detection
      if (opts.analyzeOnSilence) {
        silenceTimeoutRef.current = setTimeout(() => {
          setTranscriptBuffer(current => {
            if (current.length >= opts.minTranscriptLength && current !== lastAnalyzedRef.current) {
              analyzeTranscript(current);
            }
            return current;
          });
        }, opts.silenceThresholdMs);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- we intentionally list specific opts properties
  }, [
    opts.enableQuickNameExtraction,
    opts.minTranscriptLength,
    opts.analysisDebounceMs,
    opts.analyzeOnSilence,
    opts.silenceThresholdMs,
    checkForIntroPattern,
    analyzeTranscript,
  ]);

  /**
   * Manually trigger analysis
   */
  const analyzeNow = useCallback(async () => {
    if (transcriptBuffer.length >= opts.minTranscriptLength) {
      await analyzeTranscript(transcriptBuffer);
    }
  }, [transcriptBuffer, opts.minTranscriptLength, analyzeTranscript]);

  /**
   * Update face context
   */
  const updateFaces = useCallback((faces: RecognizedFace[]) => {
    facesRef.current = faces;
  }, []);

  /**
   * Update existing contacts list
   */
  const updateExistingContacts = useCallback((contacts: Contact[]) => {
    existingContactsRef.current = contacts;
  }, []);

  /**
   * Accept a suggestion
   */
  const acceptSuggestion = useCallback((suggestionId: string): ExtractedContactInfo | null => {
    let acceptedInfo: ExtractedContactInfo | null = null;
    
    setPendingSuggestions(prev => 
      prev.map(s => {
        if (s.id === suggestionId) {
          acceptedInfo = s.extractedInfo;
          return { ...s, status: 'accepted' as const };
        }
        return s;
      })
    );
    
    return acceptedInfo;
  }, []);

  /**
   * Reject a suggestion
   */
  const rejectSuggestion = useCallback((suggestionId: string) => {
    setPendingSuggestions(prev =>
      prev.map(s =>
        s.id === suggestionId ? { ...s, status: 'rejected' as const } : s
      )
    );
  }, []);

  /**
   * Clear all suggestions
   */
  const clearSuggestions = useCallback(() => {
    setPendingSuggestions([]);
  }, []);

  /**
   * Clear transcript buffer
   */
  const clearBuffer = useCallback(() => {
    setTranscriptBuffer('');
    lastAnalyzedRef.current = '';
    if (analysisTimeoutRef.current) {
      clearTimeout(analysisTimeoutRef.current);
    }
    if (silenceTimeoutRef.current) {
      clearTimeout(silenceTimeoutRef.current);
    }
  }, []);

  /**
   * Clear error
   */
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  /**
   * Clear auto-created contacts list
   */
  const clearAutoCreated = useCallback(() => {
    setAutoCreatedContacts([]);
  }, []);

  // Expire old suggestions (after 5 minutes)
  useEffect(() => {
    const interval = setInterval(() => {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      setPendingSuggestions(prev =>
        prev.map(s =>
          s.status === 'pending' && s.timestamp < fiveMinutesAgo
            ? { ...s, status: 'expired' as const }
            : s
        ).filter(s => s.status === 'pending') // Only keep pending suggestions
      );
    }, 30000); // Check every 30 seconds

    return () => clearInterval(interval);
  }, []);

  return {
    isAnalyzing,
    lastResult,
    pendingSuggestions: pendingSuggestions.filter(s => s.status === 'pending'),
    autoCreatedContacts,
    error,
    transcriptBuffer,
    analyzeNow,
    addTranscript,
    updateFaces,
    updateExistingContacts,
    acceptSuggestion,
    rejectSuggestion,
    clearSuggestions,
    clearBuffer,
    clearError,
    clearAutoCreated,
  };
}

export default useConversationAnalysis;
