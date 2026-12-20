import { io, Socket } from 'socket.io-client';

let sharedSocket: Socket | null = null;

/**
 * Returns a shared Socket.IO client connected via the Vite/same-origin `/socket.io` endpoint.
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
    });
  }
  return sharedSocket;
}
