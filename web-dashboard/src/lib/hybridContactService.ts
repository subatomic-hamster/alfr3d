/**
 * Hybrid Contact Service
 * 
 * Uses MongoDB via API when connected, falls back to localStorage when offline.
 * Automatically detects connection status and switches modes.
 */

import { apiClient } from './api';
import { contactStore } from './inMemoryContactStore';
import type { Contact, CreateContactRequest } from '@/types';

export type StorageMode = 'api' | 'local' | 'checking';

interface HybridContactServiceState {
  mode: StorageMode;
  lastChecked: number;
  isOnline: boolean;
}

class HybridContactService {
  private state: HybridContactServiceState = {
    mode: 'checking',
    lastChecked: 0,
    isOnline: false,
  };
  private token: string | null = null;
  private checkInterval = 30000; // Re-check every 30 seconds
  private listeners: Set<(mode: StorageMode) => void> = new Set();

  /**
   * Set the authentication token
   */
  setToken(token: string | null): void {
    this.token = token;
    // Re-check connectivity when token changes
    if (token) {
      this.checkConnectivity();
    }
  }

  /**
   * Subscribe to mode changes
   */
  onModeChange(listener: (mode: StorageMode) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Notify listeners of mode change
   */
  private notifyModeChange(): void {
    this.listeners.forEach((listener) => listener(this.state.mode));
  }

  /**
   * Get current storage mode
   */
  getMode(): StorageMode {
    return this.state.mode;
  }

  /**
   * Check if API/MongoDB is available
   */
  async checkConnectivity(): Promise<boolean> {
    // Skip if checked recently
    const now = Date.now();
    if (now - this.state.lastChecked < this.checkInterval && this.state.mode !== 'checking') {
      return this.state.isOnline;
    }

    this.state.lastChecked = now;

    // Need token to check API
    if (!this.token) {
      this.state.mode = 'local';
      this.state.isOnline = false;
      this.notifyModeChange();
      return false;
    }

    try {
      // Try to fetch contacts from API
      const response = await apiClient.getContacts({ limit: 1 }, this.token);
      
      if (response.success) {
        this.state.mode = 'api';
        this.state.isOnline = true;
        this.notifyModeChange();
        return true;
      } else {
        // API returned error - might be auth issue or server down
        console.warn('API check failed:', response.error);
        this.state.mode = 'local';
        this.state.isOnline = false;
        this.notifyModeChange();
        return false;
      }
    } catch (error) {
      // Network error - API not reachable
      console.warn('API not reachable, using local storage:', error);
      this.state.mode = 'local';
      this.state.isOnline = false;
      this.notifyModeChange();
      return false;
    }
  }

  /**
   * Get all contacts
   */
  async getContacts(): Promise<Contact[]> {
    await this.checkConnectivity();

    if (this.state.mode === 'api' && this.token) {
      const response = await apiClient.getContacts({ limit: 1000 }, this.token);
      if (response.success && response.data) {
        return response.data.contacts;
      }
      // Fall back to local on API error
      console.warn('API getContacts failed, falling back to local');
    }

    return contactStore.getAll();
  }

  /**
   * Get a contact by ID
   */
  async getContact(id: string): Promise<Contact | null> {
    await this.checkConnectivity();

    if (this.state.mode === 'api' && this.token) {
      const response = await apiClient.getContact(id, this.token);
      if (response.success && response.data) {
        return response.data;
      }
    }

    return contactStore.getById(id);
  }

  /**
   * Create a new contact
   */
  async createContact(data: {
    name: string;
    relationship?: string;
    notes?: string;
    faceDescriptor?: { descriptor: number[]; confidence: number };
  }): Promise<Contact | null> {
    await this.checkConnectivity();

    if (this.state.mode === 'api' && this.token) {
      const requestData: CreateContactRequest = {
        name: data.name,
        relationship: data.relationship,
        notes: data.notes,
        faceDescriptor: data.faceDescriptor,
      };
      const response = await apiClient.createContact(requestData, this.token);
      if (response.success && response.data) {
        return response.data;
      }
      console.warn('API createContact failed, falling back to local');
    }

    return contactStore.create(data);
  }

  /**
   * Update a contact
   */
  async updateContact(
    id: string,
    data: { name?: string; relationship?: string; notes?: string }
  ): Promise<Contact | null> {
    await this.checkConnectivity();

    if (this.state.mode === 'api' && this.token) {
      const response = await apiClient.updateContact(id, data, this.token);
      if (response.success && response.data) {
        return response.data;
      }
      console.warn('API updateContact failed, falling back to local');
    }

    return contactStore.update(id, data);
  }

  /**
   * Delete a contact
   */
  async deleteContact(id: string): Promise<boolean> {
    await this.checkConnectivity();

    if (this.state.mode === 'api' && this.token) {
      const response = await apiClient.deleteContact(id, this.token);
      if (response.success) {
        return true;
      }
      console.warn('API deleteContact failed, falling back to local');
    }

    return contactStore.delete(id);
  }

  /**
   * Add a face descriptor to a contact
   */
  async addFaceToContact(
    id: string,
    faceData: { descriptor: number[]; confidence: number }
  ): Promise<Contact | null> {
    await this.checkConnectivity();

    if (this.state.mode === 'api' && this.token) {
      const response = await apiClient.addFaceToContact(id, faceData, this.token);
      if (response.success && response.data) {
        return response.data;
      }
      console.warn('API addFaceToContact failed, falling back to local');
    }

    return contactStore.addFaceDescriptor(id, faceData);
  }

  /**
   * Remove a face descriptor from a contact
   */
  async removeFaceFromContact(id: string, faceIndex: number): Promise<Contact | null> {
    await this.checkConnectivity();

    if (this.state.mode === 'api' && this.token) {
      const response = await apiClient.removeFaceFromContact(id, faceIndex, this.token);
      if (response.success && response.data) {
        return response.data;
      }
      console.warn('API removeFaceFromContact failed, falling back to local');
    }

    return contactStore.removeFaceDescriptor(id, faceIndex);
  }

  /**
   * Record that a contact was seen
   */
  async recordSeen(id: string): Promise<Contact | null> {
    await this.checkConnectivity();

    if (this.state.mode === 'api' && this.token) {
      const response = await apiClient.recordContactSeen(id, this.token);
      if (response.success && response.data) {
        return response.data;
      }
      // Don't log warning for seen - it's not critical
    }

    return contactStore.recordSeen(id);
  }

  /**
   * Find matching contact for a face descriptor
   */
  async findMatch(
    descriptor: Float32Array | number[],
    threshold: number = 0.6
  ): Promise<{ contact: Contact; distance: number } | null> {
    await this.checkConnectivity();

    if (this.state.mode === 'api' && this.token) {
      const descriptorArray = descriptor instanceof Float32Array 
        ? Array.from(descriptor) 
        : descriptor;
      
      const response = await apiClient.matchFace(
        descriptorArray,
        { threshold, limit: 1 },
        this.token
      );
      
      if (response.success && response.data && response.data.matches.length > 0) {
        const match = response.data.matches[0];
        return {
          contact: match.contact,
          distance: match.distance,
        };
      }
      
      // If API returns no matches, that's valid - return null
      if (response.success) {
        return null;
      }
      
      console.warn('API matchFace failed, falling back to local');
    }

    return contactStore.findMatch(descriptor, threshold);
  }

  /**
   * Export contacts (local only - for backup)
   */
  exportLocal(): string {
    return contactStore.export();
  }

  /**
   * Import contacts (local only - for restore)
   */
  importLocal(json: string): number {
    return contactStore.import(json);
  }

  /**
   * Clear local contacts
   */
  clearLocal(): void {
    contactStore.clear();
  }

  /**
   * Force refresh connectivity check
   */
  async refresh(): Promise<StorageMode> {
    this.state.lastChecked = 0; // Reset timer to force check
    await this.checkConnectivity();
    return this.state.mode;
  }
}

// Singleton instance
export const hybridContactService = new HybridContactService();
