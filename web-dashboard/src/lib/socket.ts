/**
 * Socket.IO client for real-time communication with Friday server
 * Socket.IO client for real-time communication with alfr3d server
 */

import { io, Socket } from 'socket.io-client';
import type { SocketEvents, SearchQuery } from '@/types';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001';

type EventCallback<K extends keyof SocketEvents> = (data: SocketEvents[K]) => void;

class SocketClient {
  private socket: Socket | null = null;
  private eventHandlers: Map<string, Set<EventCallback<keyof SocketEvents>>> = new Map();
  private token: string | null = null;
  public connected = false;

  /**
   * Connect to the server with authentication
   */
  async connectWithAuth(token: string | null): Promise<void> {
    this.token = token;
    
    if (this.socket?.connected) {
      // If already connected with same auth, no need to reconnect
      console.log('Socket already connected');
      return;
    }

    // Disconnect existing socket if any
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    return new Promise((resolve, reject) => {
      console.log('Connecting to socket server:', SOCKET_URL);

      this.socket = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        timeout: 10000,
        auth: token ? { token } : undefined,
        extraHeaders: {
          'ngrok-skip-browser-warning': 'true',
        },
      });

      this.socket.on('connect', () => {
        console.log('Socket connected:', this.socket?.id);
        this.connected = true;
        resolve();
      });

      this.socket.on('connect_error', (error) => {
        console.error('Socket connection error:', error.message);
        this.connected = false;
        
        // If auth error, don't reject immediately - might need to refresh token
        if (error.message === 'Authentication required' || error.message === 'Invalid token') {
          console.warn('Socket authentication failed - token may need refresh');
        }
        
        reject(error);
      });

      this.socket.on('disconnect', (reason) => {
        console.log('Socket disconnected:', reason);
        this.connected = false;
      });

      this.socket.on('reconnect', (attemptNumber) => {
        console.log('Socket reconnected after', attemptNumber, 'attempts');
        this.connected = true;
      });

      // Set up event forwarding
      this.setupEventForwarding();
    });
  }

  /**
   * Connect to the server (legacy - without explicit auth)
   */
  async connect(userId?: string): Promise<void> {
    if (this.socket?.connected) {
      console.log('Socket already connected');
      return;
    }

    return new Promise((resolve, reject) => {
      console.log('Connecting to socket server:', SOCKET_URL);

      this.socket = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        timeout: 10000,
        auth: this.token ? { token: this.token } : undefined,
      });

      this.socket.on('connect', () => {
        console.log('Socket connected:', this.socket?.id);
        this.connected = true;

        // Register user if userId provided (legacy mode)
        if (userId && !this.token) {
          this.emit('register_user', { userId });
        }

        resolve();
      });

      this.socket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
        this.connected = false;
        reject(error);
      });

      this.socket.on('disconnect', (reason) => {
        console.log('Socket disconnected:', reason);
        this.connected = false;
      });

      this.socket.on('reconnect', (attemptNumber) => {
        console.log('Socket reconnected after', attemptNumber, 'attempts');
        this.connected = true;
      });

      // Set up event forwarding
      this.setupEventForwarding();
    });
  }

  /**
   * Disconnect from the server
   */
  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.connected = false;
      this.token = null;
    }
  }

  /**
   * Update the auth token (for token refresh)
   */
  setToken(token: string | null): void {
    this.token = token;
    // If connected, the token will be used on next reconnection
  }

  /**
   * Emit an event to the server
   */
  emit<K extends keyof SocketEvents>(event: K, data: SocketEvents[K]): void {
    if (!this.socket) {
      console.warn('Cannot emit - socket not connected');
      return;
    }

    console.log('Emitting event:', event, data);
    this.socket.emit(event, data);
  }

  /**
   * Subscribe to a socket event
   */
  on<K extends keyof SocketEvents>(
    event: K,
    callback: EventCallback<K>
  ): () => void {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, new Set());
    }

    // Cast to handle generic type inference
    this.eventHandlers.get(event)!.add(callback as EventCallback<keyof SocketEvents>);

    // Return unsubscribe function
    return () => {
      const handlers = this.eventHandlers.get(event);
      if (handlers) {
        handlers.delete(callback as EventCallback<keyof SocketEvents>);
      }
    };
  }

  /**
   * Unsubscribe from a socket event
   */
  off<K extends keyof SocketEvents>(
    event: K,
    callback: EventCallback<K>
  ): void {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      handlers.delete(callback as EventCallback<keyof SocketEvents>);
    }
  }

  /**
   * Set up forwarding of socket events to registered handlers
   */
  private setupEventForwarding(): void {
    if (!this.socket) return;

    // Forward all relevant events to handlers
    const events: (keyof SocketEvents)[] = [
      'search_results',
      'call_status',
      'agent_status',
      'transcript',
      'ai_response',
      'error',
      'face_verified',
      'face_registered',
    ];

    events.forEach((event) => {
      this.socket!.on(event, (data: SocketEvents[typeof event]) => {
        console.log('Received event:', event, data);
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
          handlers.forEach((handler) => handler(data));
        }
      });
    });
  }

  // ============ Convenience Methods ============

  /**
   * Search for files on the connected desktop agent
   */
  searchFiles(query: SearchQuery): void {
    this.emit('search_files', query);
  }

  /**
   * Start a voice call
   */
  startCall(phoneNumber?: string): void {
    this.emit('start_call', { phoneNumber });
  }

  /**
   * End an active call
   */
  endCall(callSid: string): void {
    this.emit('end_call', { callSid });
  }

  /**
   * Send a voice command
   */
  sendVoiceCommand(command: string, params: Record<string, unknown> = {}): void {
    this.emit('voice_command', {
      command,
      params,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Send a chat message to the AI
   */
  sendMessage(conversationId: string, content: string): void {
    this.emit('send_message', { conversationId, content });
  }

  /**
   * Register the current user with the server (for legacy/dev mode)
   */
  registerUser(userId: string): void {
    this.emit('register_user', { userId });
  }

  /**
   * Verify face with desktop agent
   */
  verifyFace(clientRequestId: string, image: string): void {
    this.emit('verify_face', { clientRequestId, image });
  }

  /**
   * Register face with desktop agent
   */
  registerFace(clientRequestId: string, name: string, image: string): void {
    this.emit('register_face', { clientRequestId, name, image });
  }
}

// Export singleton instance
export const socketClient = new SocketClient();
export const socket = socketClient; // Alias for backward compatibility

