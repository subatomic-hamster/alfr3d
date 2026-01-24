import { useState, useCallback, useRef, useEffect } from 'react';
import { apiClient } from '@/lib/api';
import { useAuth } from '@/auth';
import type { Contact } from '@/types';
import type { DetectedFace } from './useFaceDetection';

export interface RecognizedFace extends DetectedFace {
  /** Matched contact, if found */
  contact?: Contact;
  /** Match confidence (0-1), only if contact is matched */
  matchConfidence?: number;
  /** Distance to nearest match */
  matchDistance?: number;
  /** Whether this face is currently being processed */
  isMatching?: boolean;
}

export interface UseFaceRecognitionOptions {
  /** Threshold for face matching (lower = stricter) */
  matchThreshold?: number;
  /** Debounce time in ms for API calls */
  debounceMs?: number;
  /** Whether to automatically record "seen" events */
  autoRecordSeen?: boolean;
  /** Minimum confidence change to trigger a new match */
  confidenceChangeThreshold?: number;
}

export interface UseFaceRecognitionReturn {
  /** Process detected faces and match against contacts */
  recognizeFaces: (faces: DetectedFace[]) => Promise<RecognizedFace[]>;
  /** Currently recognized faces with contact info */
  recognizedFaces: RecognizedFace[];
  /** Add a new contact from a detected face */
  addContact: (
    face: DetectedFace,
    name: string,
    metadata?: { relationship?: string; notes?: string }
  ) => Promise<Contact | null>;
  /** Add a face to an existing contact */
  addFaceToContact: (face: DetectedFace, contactId: string) => Promise<Contact | null>;
  /** Load all contacts for the user */
  loadContacts: () => Promise<void>;
  /** All contacts for the current user */
  contacts: Contact[];
  /** Whether contacts are loading */
  isLoading: boolean;
  /** Error message if any */
  error: string | null;
  /** Clear the error */
  clearError: () => void;
}

/**
 * Custom hook for face recognition against known contacts
 */
export function useFaceRecognition(
  options: UseFaceRecognitionOptions = {}
): UseFaceRecognitionReturn {
  const {
    matchThreshold = 0.6,
    debounceMs = 500,
    autoRecordSeen = true,
  } = options;

  const { getAccessToken } = useAuth();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [recognizedFaces, setRecognizedFaces] = useState<RecognizedFace[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Track last seen times to avoid spamming API
  const lastSeenRef = useRef<Map<string, number>>(new Map());
  // Debounce timer
  const debounceTimerRef = useRef<number | null>(null);
  // Pending faces to process
  const pendingFacesRef = useRef<DetectedFace[]>([]);

  /**
   * Load all contacts for the current user
   */
  const loadContacts = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const token = await getAccessToken();
      const response = await apiClient.getContacts({ limit: 1000 }, token ?? undefined);

      if (response.success && response.data) {
        setContacts(response.data.contacts);
      } else {
        setError(response.error || 'Failed to load contacts');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load contacts');
    } finally {
      setIsLoading(false);
    }
  }, [getAccessToken]);

  // Load contacts on mount
  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  /**
   * Calculate Euclidean distance between two descriptors
   */
  const euclideanDistance = useCallback((a: Float32Array | number[], b: number[]): number => {
    if (a.length !== b.length) {
      throw new Error('Descriptors must have same length');
    }
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += (a[i] - b[i]) ** 2;
    }
    return Math.sqrt(sum);
  }, []);

  /**
   * Find the best matching contact for a face descriptor locally
   */
  const findLocalMatch = useCallback(
    (descriptor: Float32Array): { contact: Contact; distance: number } | null => {
      let bestMatch: { contact: Contact; distance: number } | null = null;

      for (const contact of contacts) {
        if (contact.faceDescriptors.length === 0) continue;

        // Find the best matching descriptor for this contact
        let bestDistance = Infinity;
        for (const fd of contact.faceDescriptors) {
          const distance = euclideanDistance(descriptor, fd.descriptor);
          if (distance < bestDistance) {
            bestDistance = distance;
          }
        }

        // Check if this is better than current best
        if (bestDistance < matchThreshold && (!bestMatch || bestDistance < bestMatch.distance)) {
          bestMatch = { contact, distance: bestDistance };
        }
      }

      return bestMatch;
    },
    [contacts, matchThreshold, euclideanDistance]
  );

  /**
   * Process faces and match against contacts (with debouncing)
   */
  const recognizeFaces = useCallback(
    async (faces: DetectedFace[]): Promise<RecognizedFace[]> => {
      // Store pending faces
      pendingFacesRef.current = faces;

      // Clear existing debounce timer
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      // Process immediately with local matching
      const recognized: RecognizedFace[] = faces.map((face) => {
        if (!face.descriptor) {
          return { ...face };
        }

        // Try local matching first
        const localMatch = findLocalMatch(face.descriptor);

        if (localMatch) {
          const confidence = Math.max(0, Math.min(1, 1 - localMatch.distance / matchThreshold));

          return {
            ...face,
            contact: localMatch.contact,
            matchConfidence: confidence,
            matchDistance: localMatch.distance,
          };
        }

        return { ...face };
      });

      setRecognizedFaces(recognized);

      // Set up debounced API call for recording "seen" events
      if (autoRecordSeen) {
        debounceTimerRef.current = window.setTimeout(async () => {
          const token = await getAccessToken();

          for (const face of recognized) {
            if (face.contact && face.matchConfidence && face.matchConfidence > 0.5) {
              const contactId = face.contact.id;
              const lastSeen = lastSeenRef.current.get(contactId) || 0;
              const now = Date.now();

              // Only record seen if more than 30 seconds since last record
              if (now - lastSeen > 30000) {
                lastSeenRef.current.set(contactId, now);
                try {
                  await apiClient.recordContactSeen(contactId, token ?? undefined);
                } catch (err) {
                  console.error('Failed to record contact seen:', err);
                }
              }
            }
          }
        }, debounceMs);
      }

      return recognized;
    },
    [findLocalMatch, matchThreshold, debounceMs, autoRecordSeen, getAccessToken]
  );

  /**
   * Add a new contact from a detected face
   */
  const addContact = useCallback(
    async (
      face: DetectedFace,
      name: string,
      metadata?: { relationship?: string; notes?: string }
    ): Promise<Contact | null> => {
      if (!face.descriptor) {
        setError('Face descriptor not available');
        return null;
      }

      setIsLoading(true);
      setError(null);

      try {
        const token = await getAccessToken();
        const response = await apiClient.createContact(
          {
            name,
            relationship: metadata?.relationship,
            notes: metadata?.notes,
            faceDescriptor: {
              descriptor: Array.from(face.descriptor),
              confidence: face.confidence,
            },
          },
          token ?? undefined
        );

        if (response.success && response.data) {
          // Add to local contacts list
          setContacts((prev) => [...prev, response.data!]);
          return response.data;
        } else {
          setError(response.error || 'Failed to create contact');
          return null;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create contact');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [getAccessToken]
  );

  /**
   * Add a face to an existing contact
   */
  const addFaceToContactFn = useCallback(
    async (face: DetectedFace, contactId: string): Promise<Contact | null> => {
      if (!face.descriptor) {
        setError('Face descriptor not available');
        return null;
      }

      setIsLoading(true);
      setError(null);

      try {
        const token = await getAccessToken();
        const response = await apiClient.addFaceToContact(
          contactId,
          {
            descriptor: Array.from(face.descriptor),
            confidence: face.confidence,
          },
          token ?? undefined
        );

        if (response.success && response.data) {
          // Update local contacts list
          setContacts((prev) =>
            prev.map((c) => (c.id === contactId ? response.data! : c))
          );
          return response.data;
        } else {
          setError(response.error || 'Failed to add face to contact');
          return null;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to add face to contact');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [getAccessToken]
  );

  /**
   * Clear the error
   */
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  return {
    recognizeFaces,
    recognizedFaces,
    addContact,
    addFaceToContact: addFaceToContactFn,
    loadContacts,
    contacts,
    isLoading,
    error,
    clearError,
  };
}
