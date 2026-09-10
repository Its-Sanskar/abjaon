import { Server as SocketIOServer } from 'socket.io';
import { Server as HttpServer } from 'http';
import logger from './utils/logger.js';

export function setupWebSocket(httpServer: HttpServer) {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket) => {
    logger.info({ socketId: socket.id }, 'Socket client connected');

    socket.on('join_clinic_room', (clinicId: string) => {
      socket.join(`clinic_${clinicId}`);
      logger.info({ socketId: socket.id, clinicId }, 'Joined clinic room');
    });

    socket.on('join_doctor_room', (doctorId: string) => {
      socket.join(`doctor_${doctorId}`);
      logger.info({ socketId: socket.id, doctorId }, 'Joined doctor room');
    });

    socket.on('join_consultation_room', (roomSessionId: string) => {
      socket.join(`consult_${roomSessionId}`);
      logger.info({ socketId: socket.id, roomSessionId }, 'Joined consultation video room');
    });

    socket.on('disconnect', () => {
      logger.info({ socketId: socket.id }, 'Socket client disconnected');
    });
  });

  return io;
}
