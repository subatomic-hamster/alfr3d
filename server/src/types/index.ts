// Types for Friday server
// Types for alfr3d server
// Mirrors web-dashboard types with server-specific additions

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
  email?: string;
  name?: string;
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

// ============ Socket Events ============
export interface ClientToServerEvents {
  // From web clients
  register_user: (data: { userId: string }) => void;
  search_files: (data: SearchQuery) => void;
  start_call: (data: { phoneNumber?: string }) => void;
  end_call: (data: { callSid: string }) => void;
  voice_command: (data: VoiceCommand) => void;
  send_message: (data: { conversationId: string; content: string }) => void;
  verify_face: (data: { image: string; clientRequestId?: string }) => void;
  register_face: (data: { image: string; name: string; clientRequestId?: string }) => void;

  // From desktop agents
  register_agent: (data: { agentId: string; userId: string; computerName: string; capabilities: string[] }) => void;
  agent_heartbeat: (data: { agentId: string; systemInfo: SystemInfo }) => void;
  search_results: (data: SearchResult & { requestId?: string }) => void;
  file_ready: (data: { requestId: string; fileUrl: string; fileName: string }) => void;
  system_info: (data: { requestId?: string; success: boolean; data?: SystemInfo; error?: string }) => void;
  screenshot_result: (data: { requestId?: string; success: boolean; data?: unknown; filePath?: string; error?: string }) => void;
  clipboard_content: (data: { requestId?: string; success: boolean; text?: string; error?: string }) => void;
  face_verified: (data: { requestId: string; clientRequestId?: string; success: boolean; match?: { name: string; confidence: number }; all_matches?: Array<{ name: string; confidence: number; bbox: number[] }>; error?: string }) => void;
  face_registered: (data: { requestId: string; clientRequestId?: string; success: boolean; name?: string; error?: string }) => void;
}

export interface ServerToClientEvents {
  // To web clients
  search_results: (data: SearchResult) => void;
  call_status: (data: CallState) => void;
  agent_status: (data: DesktopAgent) => void;
  transcript: (data: { text: string; isFinal: boolean }) => void;
  ai_response: (data: { text: string; audioUrl?: string; audioData?: string }) => void;
  conversation_update: (data: Conversation) => void;
  error: (data: { message: string; code?: string }) => void;
  face_verified: (data: { clientRequestId?: string; success: boolean; match?: { name: string; confidence: number }; all_matches?: Array<{ name: string; confidence: number; bbox: number[] }>; error?: string }) => void;
  face_registered: (data: { clientRequestId?: string; success: boolean; name?: string; error?: string }) => void;

  // To desktop agents
  search_request: (data: SearchQuery & { requestId: string }) => void;
  file_request: (data: { requestId: string; filePath: string }) => void;
  take_screenshot: (data: { requestId: string; save?: boolean; format?: string }) => void;
  get_clipboard: (data: { requestId: string }) => void;
  get_system_info: (data: { requestId: string }) => void;
  verify_face: (data: { requestId: string; clientRequestId?: string; image: string }) => void;
  register_face: (data: { requestId: string; clientRequestId?: string; image: string; name: string }) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  userId?: string;
  auth0Id?: string;
  agentId?: string;
  type: 'web' | 'desktop';
}

// ============ API Responses ============
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// ============ Twilio Types ============
export interface TwilioCallRequest {
  userId: string;
  toNumber?: string; // If not provided, calls user's registered number
}

export interface TwilioWebhookData {
  CallSid: string;
  CallStatus: string;
  From: string;
  To: string;
  Direction: string;
  SpeechResult?: string;
}

// ============ AI Types ============
export interface AIMessage {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

export interface AIContext {
  userId: string;
  conversationId: string;
  history: AIMessage[];
  systemPrompt?: string;
}
