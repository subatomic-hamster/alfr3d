import { useState, useCallback, useRef, useEffect } from 'react';
import { useAuth } from '@/auth';
import { hybridContactService, type StorageMode } from '@/lib/hybridContactService';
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
  /** Whether to automatically record "seen" events */
  autoRecordSeen?: boolean;
  /** Debounce time in ms for seen recording */
  seenDebounceMs?: number;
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
  /** Load/refresh contacts */
  loadContacts: () => Promise<void>;
  /** All contacts */
  contacts: Contact[];
  /** Delete a contact */
  deleteContact: (id: string) => Promise<boolean>;
  /** Update a contact */
  updateContact: (id: string, data: { name?: string; relationship?: string; notes?: string }) => Promise<Contact | null>;
  /** Remove a face descriptor from a contact */
  removeFaceDescriptor: (contactId: string, descriptorIndex: number) => Promise<Contact | null>;
  /** Export contacts as JSON (local backup) */
  exportContacts: () => string;
  /** Import contacts from JSON (local restore) */
  importContacts: (json: string) => number;
  /** Clear all local contacts */
  clearLocalContacts: () => void;
  /** Current storage mode */
  storageMode: StorageMode;
  /** Force refresh connectivity check */
  refreshConnection: () => Promise<StorageMode>;
  /** Whether contacts are loading */
  isLoading: boolean;
  /** Error message if any */
  error: string | null;
  /** Clear the error */
  clearError: () => void;
}

/**
 * Custom hook for face recognition with hybrid storage
 * Uses MongoDB when available, falls back to localStorage when offline
 */
export function useFaceRecognition(
  options: UseFaceRecognitionOptions = {}
): UseFaceRecognitionReturn {
  const {
    matchThreshold = 0.6,
    autoRecordSeen = true,
    seenDebounceMs = 30000, // 30 seconds debounce for seen recording
  } = options;

  const { getAccessToken, isAuthenticated } = useAuth();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [recognizedFaces, setRecognizedFaces] = useState<RecognizedFace[]>([]);
  const [storageMode, setStorageMode] = useState<StorageMode>('checking');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Track last seen times to avoid spamming
  const lastSeenRef = useRef<Map<string, number>>(new Map());

  /**
   * Initialize service with auth token
   */
  useEffect(() => {
    const initService = async () => {
      if (isAuthenticated) {
        try {
          const token = await getAccessToken();
          hybridContactService.setToken(token);
        } catch (err) {
          console.error('Failed to get access token:', err);
          hybridContactService.setToken(null);
        }
      } else {
        hybridContactService.setToken(null);
      }
    };

    initService();
  }, [isAuthenticated, getAccessToken]);

  /**
   * Subscribe to mode changes
   */
  useEffect(() => {
    const unsubscribe = hybridContactService.onModeChange((mode) => {
      setStorageMode(mode);
    });
    return unsubscribe;
  }, []);

  /**
   * Load contacts from service
   */
  const loadContacts = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const loadedContacts = await hybridContactService.getContacts();
      setContacts(loadedContacts);
      setStorageMode(hybridContactService.getMode());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load contacts');
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Load contacts on mount and when auth changes
   */
  useEffect(() => {
    loadContacts();
  }, [loadContacts, isAuthenticated]);

  /**
   * Process faces and match against contacts
   */
  const recognizeFaces = useCallback(
    async (faces: DetectedFace[]): Promise<RecognizedFace[]> => {
      const recognized: RecognizedFace[] = await Promise.all(
        faces.map(async (face) => {
          if (!face.descriptor) {
            return { ...face };
          }

          // Find matching contact
          const match = await hybridContactService.findMatch(face.descriptor, matchThreshold);

          if (match) {
            const confidence = Math.max(0, Math.min(1, 1 - match.distance / matchThreshold));

            // Record seen event if enabled (with debouncing)
            if (autoRecordSeen && confidence > 0.5) {
              const contactId = match.contact.id;
              const lastSeen = lastSeenRef.current.get(contactId) || 0;
              const now = Date.now();

              if (now - lastSeen > seenDebounceMs) {
                lastSeenRef.current.set(contactId, now);
                // Fire and forget - don't await
                hybridContactService.recordSeen(contactId).catch(console.error);
              }
            }

            return {
              ...face,
              contact: match.contact,
              matchConfidence: confidence,
              matchDistance: match.distance,
            };
          }

          return { ...face };
        })
      );

      // Deduplicate: if multiple faces match the same contact, keep only the best match
      const contactToFaces = new Map<string, RecognizedFace[]>();
      const unrecognizedFaces: RecognizedFace[] = [];

      for (const face of recognized) {
        if (face.contact) {
          const contactId = face.contact.id;
          if (!contactToFaces.has(contactId)) {
            contactToFaces.set(contactId, []);
          }
          contactToFaces.get(contactId)!.push(face);
        } else {
          unrecognizedFaces.push(face);
        }
      }

      // For each contact, keep only the face with the highest confidence
      const deduplicatedFaces: RecognizedFace[] = [];
      for (const [, faces] of contactToFaces) {
        if (faces.length === 1) {
          deduplicatedFaces.push(faces[0]);
        } else {
          // Sort by confidence (descending) and keep the best match
          faces.sort((a, b) => (b.matchConfidence || 0) - (a.matchConfidence || 0));
          const bestMatch = faces[0];
          deduplicatedFaces.push(bestMatch);
          
          // Convert other matches to unrecognized faces (remove contact info)
          for (let i = 1; i < faces.length; i++) {
            const demotedFace = { ...faces[i] };
            delete demotedFace.contact;
            delete demotedFace.matchConfidence;
            delete demotedFace.matchDistance;
            unrecognizedFaces.push(demotedFace);
          }
        }
      }

      const finalResult = [...deduplicatedFaces, ...unrecognizedFaces];
      setRecognizedFaces(finalResult);
      return finalResult;
    },
    [matchThreshold, autoRecordSeen, seenDebounceMs]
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
        const contact = await hybridContactService.createContact({
          name,
          relationship: metadata?.relationship,
          notes: metadata?.notes,
          faceDescriptor: {
            descriptor: Array.from(face.descriptor),
            confidence: face.confidence,
          },
        });

        if (contact) {
          // Refresh contacts list
          await loadContacts();
        }

        return contact;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create contact');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [loadContacts]
  );

  /**
   * Add a face to an existing contact
   */
  const addFaceToContact = useCallback(
    async (face: DetectedFace, contactId: string): Promise<Contact | null> => {
      if (!face.descriptor) {
        setError('Face descriptor not available');
        return null;
      }

      setIsLoading(true);
      setError(null);

      try {
        const contact = await hybridContactService.addFaceToContact(contactId, {
          descriptor: Array.from(face.descriptor),
          confidence: face.confidence,
        });

        if (contact) {
          // Refresh contacts list
          await loadContacts();
        }

        return contact;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to add face to contact');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [loadContacts]
  );

  /**
   * Delete a contact
   */
  const deleteContact = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const success = await hybridContactService.deleteContact(id);
        if (success) {
          await loadContacts();
        }
        return success;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to delete contact');
        return false;
      }
    },
    [loadContacts]
  );

  /**
   * Update a contact
   */
  const updateContact = useCallback(
    async (
      id: string,
      data: { name?: string; relationship?: string; notes?: string }
    ): Promise<Contact | null> => {
      try {
        const contact = await hybridContactService.updateContact(id, data);
        if (contact) {
          await loadContacts();
        }
        return contact;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update contact');
        return null;
      }
    },
    [loadContacts]
  );

  /**
   * Remove a face descriptor from a contact
   */
  const removeFaceDescriptor = useCallback(
    async (contactId: string, descriptorIndex: number): Promise<Contact | null> => {
      try {
        const contact = await hybridContactService.removeFaceFromContact(contactId, descriptorIndex);
        if (contact) {
          await loadContacts();
        }
        return contact;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to remove face');
        return null;
      }
    },
    [loadContacts]
  );

  /**
   * Export contacts as JSON (local backup)
   */
  const exportContacts = useCallback((): string => {
    return hybridContactService.exportLocal();
  }, []);

  /**
   * Import contacts from JSON (local restore)
   */
  const importContacts = useCallback((json: string): number => {
    const count = hybridContactService.importLocal(json);
    loadContacts(); // Refresh after import
    return count;
  }, [loadContacts]);

  /**
   * Clear all local contacts
   */
  const clearLocalContacts = useCallback(() => {
    hybridContactService.clearLocal();
    loadContacts();
  }, [loadContacts]);

  /**
   * Force refresh connectivity check
   */
  const refreshConnection = useCallback(async (): Promise<StorageMode> => {
    const mode = await hybridContactService.refresh();
    setStorageMode(mode);
    await loadContacts();
    return mode;
  }, [loadContacts]);

  /**
   * Clear the error
   */
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    recognizeFaces,
    recognizedFaces,
    addContact,
    addFaceToContact,
    loadContacts,
    contacts,
    deleteContact,
    updateContact,
    removeFaceDescriptor,
    exportContacts,
    importContacts,
    clearLocalContacts,
    storageMode,
    refreshConnection,
    isLoading,
    error,
    clearError,
  };
}
