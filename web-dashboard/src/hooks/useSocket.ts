import { useEffect, useRef } from 'react';
import { socketClient } from '@/lib/socket';
import type { SocketEvents } from '@/types';

/**
 * Hook to subscribe to socket events
 */
export function useSocketEvent<K extends keyof SocketEvents>(
  event: K,
  callback: (data: SocketEvents[K]) => void
): void {
  const callbackRef = useRef(callback);

  // Update the ref inside useEffect to avoid updating during render
  useEffect(() => {
    callbackRef.current = callback;
  });

  useEffect(() => {
    const unsubscribe = socketClient.on(event, (data) => {
      callbackRef.current(data);
    });

    return unsubscribe;
  }, [event]);
}

/**
 * Hook to manage socket connection
 */
export function useSocket(userId: string | undefined) {
  const connectedRef = useRef(false);

  useEffect(() => {
    if (!userId || connectedRef.current) return;

    socketClient.connect(userId).then(() => {
      connectedRef.current = true;
    }).catch((error) => {
      console.error('Failed to connect:', error);
    });

    return () => {
      // Don't disconnect on unmount to maintain connection across navigation
    };
  }, [userId]);

  return {
    connected: socketClient.connected,
    searchFiles: socketClient.searchFiles.bind(socketClient),
    startCall: socketClient.startCall.bind(socketClient),
    endCall: socketClient.endCall.bind(socketClient),
  };
}
