// Types for Friday web dashboard
// Types for alfr3d web dashboard

// ============ User & Auth ============
export interface User {
  id: string;
  auth0Id?: string;
  email: string;
  name: string;
  picture?: string;
  phoneNumber?: string;
  preferences?: UserPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  theme?: 'light' | 'dark' | 'system';
  notifications?: boolean;
  voiceId?: string;
}

export interface AuthUser {
  auth0Id: string;
  email: string;
  name: string;
  picture?: string;
}

// ============ Conversations & Messages ============
export interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  metadata?: {
    audioUrl?: string;
    duration?: number;
    sentiment?: string;
  };
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  summary?: string;
  messages: Message[];
  startedAt: string;
  endedAt?: string;
  source: 'phone' | 'web' | 'desktop';
}

// ============ Files ============
export interface FileInfo {
  name: string;
  path: string;
  extension: string;
  sizeBytes: number;
  createdAt: string;
  modifiedAt: string;
  isDirectory: boolean;
}

export interface SearchQuery {
  query: string;
  extensions?: string[];
  maxResults?: number;
  timeRange?: 'today' | 'yesterday' | 'week' | 'month';
}

export interface SearchResult {
  success: boolean;
  files: FileInfo[];
  totalFound: number;
  searchTimeMs: number;
}

// ============ System Info ============
export interface SystemInfo {
  hostname: string;
  platform: string;
  platformVersion: string;
  cpuUsagePercent: number;
  cpuCount: number;
  memoryTotalGb: number;
  memoryUsedGb: number;
  memoryPercent: number;
  diskInfo: DiskInfo[];
  uptime: string;
  timestamp: string;
}

export interface DiskInfo {
  mountpoint: string;
  device: string;
  fstype: string;
  totalGb: number;
  usedGb: number;
  freeGb: number;
  percent: number;
}

// ============ Voice Call ============
export interface CallState {
  status: 'idle' | 'connecting' | 'ringing' | 'active' | 'ended';
  callSid?: string;
  startedAt?: string;
  duration?: number;
  error?: string;
}

export interface VoiceCommand {
  command: string;
  params: Record<string, unknown>;
  timestamp: string;
}

// ============ Desktop Agent ============
export interface DesktopAgent {
  id: string;
  userId: string;
  computerName: string;
  status: 'online' | 'offline' | 'busy';
  lastSeen: string;
  capabilities: string[];
  systemInfo?: SystemInfo;
}

// ============ Contacts & Face Recognition ============
export interface FaceDescriptor {
  descriptor: number[]; // 128-dimensional face descriptor array
  capturedAt: string;
  confidence: number;
  imageUrl?: string;
}

export interface Contact {
  id: string;
  userId: string;
  name: string;
  relationship?: string;
  notes?: string;
  faceDescriptors: FaceDescriptor[];
  lastSeenAt?: string;
  seenCount: number;
  metadata?: ContactMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface ContactMetadata {
  email?: string;
  phone?: string;
  organization?: string;
  tags?: string[];
}

export interface FaceMatchResult {
  contact: Contact;
  distance: number; // Euclidean distance (lower = more similar)
  confidence: number; // 0-1 confidence score
}

export interface CreateContactRequest {
  name: string;
  relationship?: string;
  notes?: string;
  faceDescriptor?: {
    descriptor: number[];
    confidence?: number;
    imageUrl?: string;
  };
  metadata?: ContactMetadata;
}

export interface MatchFaceRequest {
  descriptor: number[];
  threshold?: number;
  limit?: number;
}

// ============ Socket Events ============
export interface SocketEvents {
  // Client -> Server
  register_user: { userId: string };
  search_files: SearchQuery;
  start_call: { phoneNumber?: string };
  end_call: { callSid: string };
  voice_command: VoiceCommand;
  send_message: { conversationId: string; content: string };
  verify_face: { image: string; clientRequestId?: string };
  register_face: { image: string; name: string; clientRequestId?: string };
  
  // Server -> Client
  search_results: SearchResult;
  call_status: CallState;
  agent_status: DesktopAgent;
  transcript: { text: string; isFinal: boolean };
  ai_response: { text: string; audioUrl?: string; audioData?: string };
  error: { message: string; code?: string };
  face_verified: { requestId: string; clientRequestId?: string; success: boolean; match?: { name: string; confidence: number }; all_matches?: Array<{ name: string; confidence: number; bbox: number[] }>; error?: string };
  face_registered: { requestId: string; clientRequestId?: string; success: boolean; name?: string; error?: string };
}

// ============ API Responses ============
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}
