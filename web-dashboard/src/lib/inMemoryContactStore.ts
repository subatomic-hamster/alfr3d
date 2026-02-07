/**
 * In-memory contact store for face recognition without database
 * Stores contacts and face descriptors in browser memory (localStorage for persistence)
 */

import type { Contact } from '@/types';

const STORAGE_KEY = 'friday_contacts';
const STORAGE_KEY = 'alfr3d_contacts';

interface StoredContact {
  id: string;
  name: string;
  relationship?: string;
  notes?: string;
  faceDescriptors: Array<{
    descriptor: number[];
    confidence: number;
    capturedAt: string;
  }>;
  lastSeenAt?: string;
  seenCount: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Generate a unique ID
 */
function generateId(): string {
  return `contact_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Load contacts from localStorage
 */
function loadFromStorage(): StoredContact[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
      return JSON.parse(data);
    }
  } catch (e) {
    console.error('Failed to load contacts from localStorage:', e);
  }
  return [];
}

/**
 * Save contacts to localStorage
 */
function saveToStorage(contacts: StoredContact[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(contacts));
  } catch (e) {
    console.error('Failed to save contacts to localStorage:', e);
  }
}

/**
 * Convert stored contact to Contact type
 */
function toContact(stored: StoredContact): Contact {
  return {
    id: stored.id,
    userId: 'local',
    name: stored.name,
    relationship: stored.relationship,
    notes: stored.notes,
    faceDescriptors: stored.faceDescriptors.map((fd) => ({
      descriptor: fd.descriptor,
      confidence: fd.confidence,
      capturedAt: fd.capturedAt,
    })),
    lastSeenAt: stored.lastSeenAt,
    seenCount: stored.seenCount,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
  };
}

/**
 * In-memory contact store
 */
class InMemoryContactStore {
  private contacts: StoredContact[] = [];
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.contacts = loadFromStorage();
  }

  /**
   * Subscribe to changes
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Notify all listeners of changes
   */
  private notify(): void {
    saveToStorage(this.contacts);
    this.listeners.forEach((listener) => listener());
  }

  /**
   * Get all contacts
   */
  getAll(): Contact[] {
    return this.contacts.map(toContact);
  }

  /**
   * Get a contact by ID
   */
  getById(id: string): Contact | null {
    const stored = this.contacts.find((c) => c.id === id);
    return stored ? toContact(stored) : null;
  }

  /**
   * Create a new contact
   */
  create(data: {
    name: string;
    relationship?: string;
    notes?: string;
    faceDescriptor?: { descriptor: number[]; confidence: number };
  }): Contact {
    const now = new Date().toISOString();
    const newContact: StoredContact = {
      id: generateId(),
      name: data.name,
      relationship: data.relationship,
      notes: data.notes,
      faceDescriptors: data.faceDescriptor
        ? [
            {
              descriptor: data.faceDescriptor.descriptor,
              confidence: data.faceDescriptor.confidence,
              capturedAt: now,
            },
          ]
        : [],
      seenCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    this.contacts.push(newContact);
    this.notify();
    return toContact(newContact);
  }

  /**
   * Update a contact
   */
  update(
    id: string,
    data: { name?: string; relationship?: string; notes?: string }
  ): Contact | null {
    const index = this.contacts.findIndex((c) => c.id === id);
    if (index === -1) return null;

    const contact = this.contacts[index];
    if (data.name !== undefined) contact.name = data.name;
    if (data.relationship !== undefined) contact.relationship = data.relationship;
    if (data.notes !== undefined) contact.notes = data.notes;
    contact.updatedAt = new Date().toISOString();

    this.notify();
    return toContact(contact);
  }

  /**
   * Delete a contact
   */
  delete(id: string): boolean {
    const index = this.contacts.findIndex((c) => c.id === id);
    if (index === -1) return false;

    this.contacts.splice(index, 1);
    this.notify();
    return true;
  }

  /**
   * Add a face descriptor to a contact
   */
  addFaceDescriptor(
    id: string,
    descriptor: { descriptor: number[]; confidence: number }
  ): Contact | null {
    const index = this.contacts.findIndex((c) => c.id === id);
    if (index === -1) return null;

    const contact = this.contacts[index];
    contact.faceDescriptors.push({
      descriptor: descriptor.descriptor,
      confidence: descriptor.confidence,
      capturedAt: new Date().toISOString(),
    });
    contact.updatedAt = new Date().toISOString();

    this.notify();
    return toContact(contact);
  }

  /**
   * Remove a face descriptor from a contact
   */
  removeFaceDescriptor(id: string, descriptorIndex: number): Contact | null {
    const index = this.contacts.findIndex((c) => c.id === id);
    if (index === -1) return null;

    const contact = this.contacts[index];
    if (descriptorIndex < 0 || descriptorIndex >= contact.faceDescriptors.length) {
      return null;
    }

    contact.faceDescriptors.splice(descriptorIndex, 1);
    contact.updatedAt = new Date().toISOString();

    this.notify();
    return toContact(contact);
  }

  /**
   * Record that a contact was seen
   */
  recordSeen(id: string): Contact | null {
    const index = this.contacts.findIndex((c) => c.id === id);
    if (index === -1) return null;

    const contact = this.contacts[index];
    contact.lastSeenAt = new Date().toISOString();
    contact.seenCount += 1;
    contact.updatedAt = new Date().toISOString();

    this.notify();
    return toContact(contact);
  }

  /**
   * Find best matching contact for a face descriptor
   */
  findMatch(
    descriptor: Float32Array | number[],
    threshold: number = 0.6
  ): { contact: Contact; distance: number } | null {
    let bestMatch: { contact: StoredContact; distance: number } | null = null;

    for (const contact of this.contacts) {
      if (contact.faceDescriptors.length === 0) continue;

      // Find the best matching descriptor for this contact
      let bestDistance = Infinity;
      for (const fd of contact.faceDescriptors) {
        const distance = this.euclideanDistance(descriptor, fd.descriptor);
        if (distance < bestDistance) {
          bestDistance = distance;
        }
      }

      // Check if this is better than current best
      if (bestDistance < threshold && (!bestMatch || bestDistance < bestMatch.distance)) {
        bestMatch = { contact, distance: bestDistance };
      }
    }

    if (bestMatch) {
      return {
        contact: toContact(bestMatch.contact),
        distance: bestMatch.distance,
      };
    }
    return null;
  }

  /**
   * Calculate Euclidean distance between two descriptors
   */
  private euclideanDistance(a: Float32Array | number[], b: number[]): number {
    if (a.length !== b.length) {
      throw new Error('Descriptors must have same length');
    }
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += (a[i] - b[i]) ** 2;
    }
    return Math.sqrt(sum);
  }

  /**
   * Clear all contacts (for testing)
   */
  clear(): void {
    this.contacts = [];
    this.notify();
  }

  /**
   * Export contacts as JSON
   */
  export(): string {
    return JSON.stringify(this.contacts, null, 2);
  }

  /**
   * Import contacts from JSON
   */
  import(json: string): number {
    try {
      const imported = JSON.parse(json) as StoredContact[];
      let count = 0;
      for (const contact of imported) {
        // Avoid duplicates by ID
        if (!this.contacts.find((c) => c.id === contact.id)) {
          this.contacts.push(contact);
          count++;
        }
      }
      this.notify();
      return count;
    } catch (e) {
      console.error('Failed to import contacts:', e);
      return 0;
    }
  }
}

// Singleton instance
export const contactStore = new InMemoryContactStore();
