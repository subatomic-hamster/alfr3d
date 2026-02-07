/**
 * API client for REST calls to the Friday server
 * API client for REST calls to the alfr3d server
 * Handles authentication and request/response formatting
 */

import type { ApiResponse, User, Conversation, Contact, CreateContactRequest, FaceMatchResult } from '@/types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

type RequestMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

interface RequestOptions {
  method?: RequestMethod;
  body?: unknown;
  token?: string | null;
}

// ============ Transcription Types ============

export interface TranscriptionWord {
  text: string;
  start: number | null;
  end: number | null;
  type: 'word' | 'spacing' | 'audio_event';
  speaker_id?: string | null;
  confidence?: number;
}

export interface TranscriptionResult {
  text: string;
  language_code: string;
  language_probability: number;
  words: TranscriptionWord[];
  transcription_id?: string;
}

export interface TranscriptionStatus {
  available: boolean;
  provider: string;
  model: string;
}

// ============ Analysis Types ============

export interface DetectedFaceContext {
  faceId: string;
  isRecognized: boolean;
  contactName?: string;
  confidence: number;
  speakingProbability?: number;
}

export interface ExtractedContactInfo {
  name: string;
  confidence: number;
  relationship?: string;
  organization?: string;
  email?: string;
  phone?: string;
  notes?: string;
  tags?: string[];
  associatedFaceId?: string;
  extractionReason: string;
}

export interface ConversationAnalysisResult {
  extractedContacts: ExtractedContactInfo[];
  conversationSummary?: string;
  topics?: string[];
  sentiment?: 'positive' | 'neutral' | 'negative';
  actionItems?: string[];
}

export interface QuickNameResult {
  name: string | null;
  confidence: number;
  relationship?: string | null;
}

export interface ConversationSummaryResult {
  title: string;
  summary: string;
  highlights: string[];
  topics: string[];
  actionItems: string[];
  mood: string;
}

class ApiClient {
  private token: string | null = null;

  /**
   * Set the authentication token for all requests
   */
  setToken(token: string | null): void {
    this.token = token;
  }

  /**
   * Make an authenticated API request
   */
  private async request<T>(
    endpoint: string,
    options: RequestOptions = {}
  ): Promise<ApiResponse<T>> {
    const { method = 'GET', body, token } = options;
    const authToken = token ?? this.token;

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
    };

    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      const data = await response.json();

      if (!response.ok) {
        return {
          success: false,
          error: data.error || `Request failed with status ${response.status}`,
        };
      }

      return data;
    } catch (error) {
      console.error('API request failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Request failed',
      };
    }
  }

  // ============ User endpoints ============

  /**
   * Get or create the current authenticated user
   */
  async getCurrentUser(token?: string): Promise<ApiResponse<User>> {
    return this.request<User>('/users/me', { token });
  }

  /**
   * Update the current user's profile
   */
  async updateCurrentUser(
    data: Partial<Pick<User, 'name' | 'phoneNumber' | 'preferences'>>,
    token?: string
  ): Promise<ApiResponse<User>> {
    return this.request<User>('/users/me', {
      method: 'PATCH',
      body: data,
      token,
    });
  }

  /**
   * Delete the current user's account
   */
  async deleteCurrentUser(token?: string): Promise<ApiResponse<void>> {
    return this.request<void>('/users/me', {
      method: 'DELETE',
      token,
    });
  }

  // ============ Conversation endpoints ============

  /**
   * Get all conversations for the current user
   */
  async getConversations(
    params?: { limit?: number; offset?: number },
    token?: string
  ): Promise<ApiResponse<Conversation[]>> {
    const query = params
      ? `?${new URLSearchParams(
          Object.entries(params).map(([k, v]) => [k, String(v)])
        ).toString()}`
      : '';
    return this.request<Conversation[]>(`/conversations${query}`, { token });
  }

  /**
   * Get a single conversation by ID
   */
  async getConversation(
    conversationId: string,
    token?: string
  ): Promise<ApiResponse<Conversation>> {
    return this.request<Conversation>(`/conversations/${conversationId}`, {
      token,
    });
  }

  /**
   * Create a new conversation
   */
  async createConversation(
    data?: { title?: string; source?: 'web' | 'phone' | 'desktop' },
    token?: string
  ): Promise<ApiResponse<Conversation>> {
    return this.request<Conversation>('/conversations', {
      method: 'POST',
      body: data,
      token,
    });
  }

  /**
   * Delete a conversation
   */
  async deleteConversation(
    conversationId: string,
    token?: string
  ): Promise<ApiResponse<void>> {
    return this.request<void>(`/conversations/${conversationId}`, {
      method: 'DELETE',
      token,
    });
  }

  // ============ File endpoints ============

  /**
   * Upload a file
   */
  async uploadFile(
    file: File,
    token?: string
  ): Promise<ApiResponse<{ url: string; filename: string; size: number }>> {
    const authToken = token ?? this.token;
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(`${API_URL}/files/upload`, {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        return {
          success: false,
          error: data.error || 'Upload failed',
        };
      }

      return data;
    } catch (error) {
      console.error('File upload failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Upload failed',
      };
    }
  }

  /**
   * Delete a file
   */
  async deleteFile(filename: string, token?: string): Promise<ApiResponse<void>> {
    return this.request<void>(`/files/${filename}`, {
      method: 'DELETE',
      token,
    });
  }

  // ============ Contact endpoints ============

  /**
   * Get all contacts for the current user
   */
  async getContacts(
    params?: { relationship?: string; search?: string; limit?: number; skip?: number },
    token?: string
  ): Promise<ApiResponse<{ contacts: Contact[]; total: number }>> {
    const query = params
      ? `?${new URLSearchParams(
          Object.entries(params)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)])
        ).toString()}`
      : '';
    return this.request<{ contacts: Contact[]; total: number }>(`/contacts${query}`, { token });
  }

  /**
   * Get a single contact by ID
   */
  async getContact(contactId: string, token?: string): Promise<ApiResponse<Contact>> {
    return this.request<Contact>(`/contacts/${contactId}`, { token });
  }

  /**
   * Create a new contact
   */
  async createContact(data: CreateContactRequest, token?: string): Promise<ApiResponse<Contact>> {
    return this.request<Contact>('/contacts', {
      method: 'POST',
      body: data,
      token,
    });
  }

  /**
   * Update a contact
   */
  async updateContact(
    contactId: string,
    data: Partial<Omit<CreateContactRequest, 'faceDescriptor'>>,
    token?: string
  ): Promise<ApiResponse<Contact>> {
    return this.request<Contact>(`/contacts/${contactId}`, {
      method: 'PATCH',
      body: data,
      token,
    });
  }

  /**
   * Delete a contact
   */
  async deleteContact(contactId: string, token?: string): Promise<ApiResponse<void>> {
    return this.request<void>(`/contacts/${contactId}`, {
      method: 'DELETE',
      token,
    });
  }

  /**
   * Add a face descriptor to an existing contact
   */
  async addFaceToContact(
    contactId: string,
    faceData: { descriptor: number[]; confidence?: number; imageUrl?: string },
    token?: string
  ): Promise<ApiResponse<Contact>> {
    return this.request<Contact>(`/contacts/${contactId}/face`, {
      method: 'POST',
      body: faceData,
      token,
    });
  }

  /**
   * Remove a face descriptor from a contact
   */
  async removeFaceFromContact(
    contactId: string,
    faceIndex: number,
    token?: string
  ): Promise<ApiResponse<Contact>> {
    return this.request<Contact>(`/contacts/${contactId}/face/${faceIndex}`, {
      method: 'DELETE',
      token,
    });
  }

  /**
   * Match a face descriptor against all contacts
   */
  async matchFace(
    descriptor: number[],
    options?: { threshold?: number; limit?: number },
    token?: string
  ): Promise<ApiResponse<{ matches: FaceMatchResult[]; searched: number }>> {
    return this.request<{ matches: FaceMatchResult[]; searched: number }>('/contacts/match', {
      method: 'POST',
      body: { descriptor, ...options },
      token,
    });
  }

  /**
   * Record that a contact was seen
   */
  async recordContactSeen(contactId: string, token?: string): Promise<ApiResponse<Contact>> {
    return this.request<Contact>(`/contacts/${contactId}/seen`, {
      method: 'POST',
      token,
    });
  }

  // ============ Analyze endpoints ============

  /**
   * Analyze a conversation transcript to extract contact information
   */
  async analyzeConversation(
    transcript: string,
    faces?: DetectedFaceContext[],
    existingContacts?: { id: string; name: string }[],
    token?: string
  ): Promise<ApiResponse<ConversationAnalysisResult>> {
    return this.request<ConversationAnalysisResult>('/analyze/conversation', {
      method: 'POST',
      body: { transcript, faces, existingContacts },
      token,
    });
  }

  /**
   * Quick extraction of a name from a short phrase
   */
  async extractQuickName(
    phrase: string,
    context?: string,
    token?: string
  ): Promise<ApiResponse<QuickNameResult>> {
    return this.request<QuickNameResult>('/analyze/quick-name', {
      method: 'POST',
      body: { phrase, context },
      token,
    });
  }

  /**
   * Generate a summary of a conversation for journal/highlights
   */
  async generateConversationSummary(
    transcript: string,
    date?: string,
    participants?: string[],
    token?: string
  ): Promise<ApiResponse<ConversationSummaryResult>> {
    return this.request<ConversationSummaryResult>('/analyze/conversation-summary', {
      method: 'POST',
      body: { transcript, date, participants },
      token,
    });
  }

  // ============ Transcription endpoints ============

  /**
   * Check if transcription service is available
   */
  async getTranscriptionStatus(token?: string): Promise<ApiResponse<TranscriptionStatus>> {
    return this.request<TranscriptionStatus>('/transcribe/status', { token });
  }

  /**
   * Transcribe audio data using ElevenLabs Scribe v2
   * @param audio - Base64 encoded audio data
   * @param options - Transcription options
   */
  async transcribeAudio(
    audio: string,
    options?: {
      filename?: string;
      languageCode?: string;
      diarize?: boolean;
      numSpeakers?: number;
      tagAudioEvents?: boolean;
    },
    token?: string
  ): Promise<ApiResponse<TranscriptionResult>> {
    return this.request<TranscriptionResult>('/transcribe', {
      method: 'POST',
      body: { audio, ...options },
      token,
    });
  }

  /**
   * Transcribe a small audio chunk (optimized for real-time use)
   * @param audio - Base64 encoded audio data
   * @param filename - Optional filename for format detection
   */
  async transcribeChunk(
    audio: string,
    filename?: string,
    token?: string
  ): Promise<ApiResponse<{ text: string; words: TranscriptionWord[]; language_code: string }>> {
    return this.request<{ text: string; words: TranscriptionWord[]; language_code: string }>('/transcribe/chunk', {
      method: 'POST',
      body: { audio, filename },
      token,
    });
  }
}

// Export singleton instance
export const apiClient = new ApiClient();

export default apiClient;
