import { useState, useCallback, useRef, useEffect } from 'react';
import { useAuth } from '@/auth';
import { hybridContactService, type StorageMode } from '@/lib/hybridContactService';
import type { Contact } from '@/types';
import type { DetectedFace } from './useFaceDetection';
import { socket } from '@/lib/socket';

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

interface StickyResult {
  name: string;
  confidence: number;
  box: { x: number; y: number; width: number; height: number };
  timestamp: number;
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
 * Uses MongoDB for metadata and Socket/Desktop Agent for recognition
 */
export function useFaceRecognition(
  options: UseFaceRecognitionOptions = {}
): UseFaceRecognitionReturn {
  const {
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
  
  // Track pending verification requests to avoid flooding
  const pendingRequestsRef = useRef<Map<string, { box: { x: number; y: number; width: number; height: number }; timestamp: number }>>(new Map());
  
  // Track sticky results (recent matches)
  const stickyResultsRef = useRef<StickyResult[]>([]);

  // Cleanup old sticky results
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      stickyResultsRef.current = stickyResultsRef.current.filter(
        r => now - r.timestamp < 2000 // Keep results for 2 seconds
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Listen for verification results (with clientRequestId support)
  useEffect(() => {
    const handleFaceVerified = (data: { 
      requestId: string; 
      clientRequestId?: string;
      success: boolean; 
      match?: { name: string; confidence: number }; 
      error?: string 
    }) => {
      // Use clientRequestId if available, otherwise fallback to requestId
      const id = data.clientRequestId || data.requestId;
      
      if (pendingRequestsRef.current.has(id)) {
        const request = pendingRequestsRef.current.get(id)!;
        pendingRequestsRef.current.delete(id);

        if (data.success && data.match) {
          // Add to sticky results
          stickyResultsRef.current.push({
            name: data.match.name,
            confidence: data.match.confidence,
            box: request.box,
            timestamp: Date.now(),
          });
        }
      }
    };

    socket.on('face_verified', handleFaceVerified);
    return () => {
      socket.off('face_verified', handleFaceVerified);
    };
  }, []);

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
      const now = Date.now();
      const results: RecognizedFace[] = [];

      for (const face of faces) {
        // 1. Check sticky results (IoU or center distance)
        const center = { x: face.box.x + face.box.width / 2, y: face.box.y + face.box.height / 2 };
        
        const match = stickyResultsRef.current.find(result => {
          const rCenter = { x: result.box.x + result.box.width / 2, y: result.box.y + result.box.height / 2 };
          const dist = Math.sqrt(Math.pow(center.x - rCenter.x, 2) + Math.pow(center.y - rCenter.y, 2));
          // Simple heuristic: if center is within 50px, assume it's the same face
          return dist < 50; 
        });

        if (match) {
          // Found a recent match
          const contact = contacts.find(c => c.name === match.name);
          results.push({
            ...face,
            contact: contact || { id: 'temp', userId: '', name: match.name, faceDescriptors: [], seenCount: 1, createdAt: '', updatedAt: '' } as Contact,
            matchConfidence: match.confidence,
          });

          // Record seen event if it's a real contact
          if (contact && autoRecordSeen) {
            const lastSeen = lastSeenRef.current.get(contact.id) || 0;
            if (now - lastSeen > seenDebounceMs) {
              lastSeenRef.current.set(contact.id, now);
              hybridContactService.recordSeen(contact.id).catch(console.error);
            }
          }
        } else {
          // No match, maybe verify?
          // We limit verification frequency (throttle)
          // We can check if there's already a pending request for this approximate location?
          const isPending = Array.from(pendingRequestsRef.current.values()).some(req => {
            const rCenter = { x: req.box.x + req.box.width / 2, y: req.box.y + req.box.height / 2 };
            const dist = Math.sqrt(Math.pow(center.x - rCenter.x, 2) + Math.pow(center.y - rCenter.y, 2));
            return dist < 50; 
          });

          if (!isPending && face.dataUrl) {
            // Generate a client request ID for tracking
            const clientRequestId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            
            pendingRequestsRef.current.set(clientRequestId, {
              box: face.box,
              timestamp: now
            });

            // Send verification request with clientRequestId for correlation
            socket.emit('verify_face', { 
              image: face.dataUrl,
              clientRequestId
            });
          }

          results.push({ ...face, isMatching: isPending });
        }
      }

      setRecognizedFaces(results);
      return results;
    },
    [contacts, autoRecordSeen, seenDebounceMs]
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
      if (!face.dataUrl) {
        setError('Face image not available');
        return null;
      }

      setIsLoading(true);
      setError(null);

      try {
        // 1. Create in MongoDB (for metadata)
        const contact = await hybridContactService.createContact({
          name,
          relationship: metadata?.relationship,
          notes: metadata?.notes,
          faceDescriptor: {
            descriptor: face.descriptor ? Array.from(face.descriptor) : [], // Optional now
            confidence: face.confidence,
          },
        });

        // 2. Register in Python (for recognition)
        socket.emit('register_face', {
            image: face.dataUrl,
            name: name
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
       if (!face.dataUrl) {
        setError('Face image not available');
        return null;
      }

      setIsLoading(true);
      setError(null);

      try {
        const contact = contacts.find(c => c.id === contactId);
        if (!contact) throw new Error("Contact not found");

        // 1. Update MongoDB
        const updatedContact = await hybridContactService.addFaceToContact(contactId, {
          descriptor: face.descriptor ? Array.from(face.descriptor) : [],
          confidence: face.confidence,
        });

        // 2. Register in Python (re-registering improves the embedding if we support multiple? 
        // InsightFace's simple impl might just overwrite or we need to handle it. 
        // For now, let's just register again with the same name.
        socket.emit('register_face', {
            image: face.dataUrl,
            name: contact.name
        });

        if (updatedContact) {
          await loadContacts();
        }

        return updatedContact;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to add face to contact');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [loadContacts, contacts]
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
