import { io, Socket } from 'socket.io-client';

let sharedSocket: Socket | null = null;

/**
 * Returns a shared Socket.IO client connected via the Vite/same-origin `/socket.io` endpoint,
 * authenticated with the active session's JWT access token.
 */
export function getSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      auth: (cb) => {
        cb({ token: localStorage.getItem('accessToken') || '' });
      },
    });
  }
  return sharedSocket;
}

/**
 * Disconnects and resets the shared Socket.IO client (call on login/logout so room memberships reset cleanly).
 */
export function resetSocket(): void {
  if (sharedSocket) {
    sharedSocket.disconnect();
    sharedSocket = null;
  }
}
