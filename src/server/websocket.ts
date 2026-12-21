import { Server as SocketIOServer } from 'socket.io';
import { Server as HttpServer } from 'http';
import logger from './utils/logger.js';
import { verifyAccessToken } from './utils/jwt.util.js';
import { UserRole } from '../shared/enums.js';

export interface ConsultationRoomPeer {
  socketId: string;
  userId: string;
  fullName: string;
  role: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
}

export function setupWebSocket(httpServer: HttpServer) {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  // Track active peers per consultation room for WebRTC signaling
  const roomPeers = new Map<string, Map<string, ConsultationRoomPeer>>();
  const socketToRoom = new Map<string, string>();

  const removePeerFromRoom = (socketId: string) => {
    const roomSessionId = socketToRoom.get(socketId);
    if (!roomSessionId) return;

    const peers = roomPeers.get(roomSessionId);
    if (peers) {
      const removed = peers.get(socketId);
      peers.delete(socketId);
      if (peers.size === 0) {
        roomPeers.delete(roomSessionId);
      }
      io.to(`consult_${roomSessionId}`).emit('webrtc:peer_left', {
        socketId,
        roomSessionId,
        userId: removed?.userId,
        fullName: removed?.fullName,
        role: removed?.role,
      });
    }
    socketToRoom.delete(socketId);
  };

  io.use((socket, next) => {
    const authToken =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : typeof socket.handshake.headers?.authorization === 'string' &&
          socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7)
        : '';

    if (authToken) {
      const decoded = verifyAccessToken(authToken);
      if (decoded) {
        socket.data.user = decoded;
        return next();
      }
    }
    return next(new Error('UNAUTHORIZED'));
  });

  io.on('connection', (socket) => {
    const sessionUser = socket.data.user;
    logger.info({ socketId: socket.id, userId: sessionUser?.userId }, 'Socket client connected');

    socket.on('join_clinic_room', (clinicId: string) => {
      if (!clinicId || !sessionUser) return;
      if (
        sessionUser.role !== UserRole.MASTER_ADMIN &&
        sessionUser.clinicId !== clinicId
      ) {
        return;
      }
      socket.join(`clinic_${clinicId}`);
      logger.info({ socketId: socket.id, clinicId }, 'Joined clinic room');
    });

    socket.on('join_doctor_room', (doctorId: string) => {
      if (!doctorId || !sessionUser) return;
      if (
        sessionUser.role !== UserRole.MASTER_ADMIN &&
        sessionUser.doctorId !== doctorId
      ) {
        return;
      }
      socket.join(`doctor_${doctorId}`);
      logger.info({ socketId: socket.id, doctorId }, 'Joined doctor room');
    });

    socket.on('join_patient_room', (patientId: string) => {
      if (!patientId || !sessionUser) return;
      if (
        sessionUser.role !== UserRole.MASTER_ADMIN &&
        sessionUser.patientId !== patientId
      ) {
        return;
      }
      socket.join(`patient_${patientId}`);
      logger.info({ socketId: socket.id, patientId }, 'Joined patient room');
    });

    socket.on(
      'join_consultation_room',
      (
        payload:
          | string
          | {
              roomSessionId: string;
              userId?: string;
              fullName?: string;
              role?: string;
              audioEnabled?: boolean;
              videoEnabled?: boolean;
            }
      ) => {
        const normalized =
          typeof payload === 'string'
            ? { roomSessionId: payload, userId: socket.id, fullName: 'Participant', role: 'USER' }
            : payload;

        const roomSessionId = normalized?.roomSessionId;
        if (!roomSessionId) return;

        // Clean up any prior room membership on the same socket
        if (socketToRoom.get(socket.id) && socketToRoom.get(socket.id) !== roomSessionId) {
          socket.leave(`consult_${socketToRoom.get(socket.id)}`);
          removePeerFromRoom(socket.id);
        }

        const roomChannel = `consult_${roomSessionId}`;
        socket.join(roomChannel);
        socketToRoom.set(socket.id, roomSessionId);

        if (!roomPeers.has(roomSessionId)) {
          roomPeers.set(roomSessionId, new Map());
        }
        const peers = roomPeers.get(roomSessionId)!;

        // Send existing peers to the newly joined participant
        const existingPeers = Array.from(peers.values()).filter((p) => p.socketId !== socket.id);
        socket.emit('webrtc:existing_peers', {
          roomSessionId,
          peers: existingPeers,
        });

        const peerInfo: ConsultationRoomPeer = {
          socketId: socket.id,
          userId: normalized.userId || socket.id,
          fullName: normalized.fullName || 'Participant',
          role: normalized.role || 'USER',
          audioEnabled: normalized.audioEnabled ?? true,
          videoEnabled: normalized.videoEnabled ?? true,
          screenSharing: false,
        };

        peers.set(socket.id, peerInfo);
        socket.to(roomChannel).emit('webrtc:peer_joined', {
          roomSessionId,
          peer: peerInfo,
        });

        logger.info(
          { socketId: socket.id, roomSessionId, role: peerInfo.role, totalPeers: peers.size },
          'Joined consultation video room'
        );
      }
    );

    socket.on(
      'webrtc:offer',
      (data: { targetSocketId: string; roomSessionId: string; sdp: any }) => {
        if (!data?.targetSocketId || !data?.sdp || !data?.roomSessionId) return;
        if (socketToRoom.get(socket.id) !== data.roomSessionId) return;
        const peers = roomPeers.get(data.roomSessionId);
        if (!peers?.has(data.targetSocketId)) return;
        const sender = peers.get(socket.id);
        io.to(data.targetSocketId).emit('webrtc:offer', {
          fromSocketId: socket.id,
          roomSessionId: data.roomSessionId,
          sdp: data.sdp,
          peer: sender,
        });
      }
    );

    socket.on(
      'webrtc:answer',
      (data: { targetSocketId: string; roomSessionId: string; sdp: any }) => {
        if (!data?.targetSocketId || !data?.sdp || !data?.roomSessionId) return;
        if (socketToRoom.get(socket.id) !== data.roomSessionId) return;
        const peers = roomPeers.get(data.roomSessionId);
        if (!peers?.has(data.targetSocketId)) return;
        io.to(data.targetSocketId).emit('webrtc:answer', {
          fromSocketId: socket.id,
          roomSessionId: data.roomSessionId,
          sdp: data.sdp,
        });
      }
    );

    socket.on(
      'webrtc:ice_candidate',
      (data: { targetSocketId: string; roomSessionId: string; candidate: any }) => {
        if (!data?.targetSocketId || !data?.candidate || !data?.roomSessionId) return;
        if (socketToRoom.get(socket.id) !== data.roomSessionId) return;
        const peers = roomPeers.get(data.roomSessionId);
        if (!peers?.has(data.targetSocketId)) return;
        io.to(data.targetSocketId).emit('webrtc:ice_candidate', {
          fromSocketId: socket.id,
          roomSessionId: data.roomSessionId,
          candidate: data.candidate,
        });
      }
    );

    socket.on(
      'webrtc:media_state',
      (data: {
        roomSessionId: string;
        audioEnabled?: boolean;
        videoEnabled?: boolean;
        screenSharing?: boolean;
      }) => {
        if (!data?.roomSessionId) return;
        const peers = roomPeers.get(data.roomSessionId);
        const peer = peers?.get(socket.id);
        if (peer) {
          if (typeof data.audioEnabled === 'boolean') peer.audioEnabled = data.audioEnabled;
          if (typeof data.videoEnabled === 'boolean') peer.videoEnabled = data.videoEnabled;
          if (typeof data.screenSharing === 'boolean') peer.screenSharing = data.screenSharing;
        }
        socket.to(`consult_${data.roomSessionId}`).emit('webrtc:media_state', {
          socketId: socket.id,
          roomSessionId: data.roomSessionId,
          audioEnabled: peer?.audioEnabled ?? data.audioEnabled,
          videoEnabled: peer?.videoEnabled ?? data.videoEnabled,
          screenSharing: peer?.screenSharing ?? data.screenSharing,
        });
      }
    );

    socket.on('leave_consultation_room', (roomSessionId?: string) => {
      const activeRoom = roomSessionId || socketToRoom.get(socket.id);
      if (activeRoom) {
        socket.leave(`consult_${activeRoom}`);
      }
      removePeerFromRoom(socket.id);
    });

    socket.on('disconnect', () => {
      removePeerFromRoom(socket.id);
      logger.info({ socketId: socket.id }, 'Socket client disconnected');
    });
  });

  return io;
}
