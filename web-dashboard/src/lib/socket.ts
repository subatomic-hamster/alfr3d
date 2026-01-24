/**
 * Socket.IO client for real-time communication with alfr3d server
 */

import { io, Socket } from 'socket.io-client';
import type { SocketEvents, SearchQuery, SearchResult, CallState, DesktopAgent } from '@/types';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001';

type EventCallback<K extends keyof SocketEvents> = (data: SocketEvents[K]) => void;

class SocketClient {
  private socket: Socket | null = null;
  private eventHandlers: Map<string, Set<EventCallback<any>>> = new Map();
  public connected = false;

  /**
   * Connect to the server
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
      });

      this.socket.on('connect', () => {
        console.log('✅ Socket connected:', this.socket?.id);
        this.connected = true;

        // Register user if userId provided
        if (userId) {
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
    }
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

    this.eventHandlers.get(event)!.add(callback);

    // Return unsubscribe function
    return () => {
      const handlers = this.eventHandlers.get(event);
      if (handlers) {
        handlers.delete(callback);
      }
    };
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
    ];

    events.forEach((event) => {
      this.socket!.on(event, (data: any) => {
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
}

// Export singleton instance
export const socketClient = new SocketClient();

// Auto-connect on module load
socketClient.connect().catch((error) => {
  console.error('Failed to auto-connect socket:', error);
});
