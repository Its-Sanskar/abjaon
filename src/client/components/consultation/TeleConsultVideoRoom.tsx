import React, { useEffect, useRef, useState, useCallback } from 'react';
import { LiveKitRoom, VideoConference } from '@livekit/components-react';
import '@livekit/components-styles';
import api from '../../services/api';
import { getSocket } from '../../services/socket';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  MonitorUp,
  MonitorOff,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  Users,
  AlertCircle,
  Loader2,
  User,
  Maximize2,
  Minimize2,
} from 'lucide-react';

export interface VideoRoomGrant {
  roomName: string;
  token: string;
  transport: 'livekit' | 'webrtc_mesh';
  serverUrl: string;
  participantIdentity: string;
  participantName: string;
  role: string;
  appointmentStatus?: string;
  expiresInSeconds?: number;
}

interface RemotePeerState {
  socketId: string;
  userId: string;
  fullName: string;
  role: string;
  stream: MediaStream | null;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  connectionState: string;
}

interface TeleConsultVideoRoomProps {
  appointmentId: string;
  appointmentNumber?: string;
  roomTitle: string;
  roomSubtitle?: string;
  initialTokenData?: VideoRoomGrant | null;
  onCallEnded?: () => void;
  showEndCallButton?: boolean;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatRoleLabel(role: string): string {
  switch (role) {
    case 'DOCTOR':
      return 'Specialist Doctor';
    case 'CLINIC_STAFF':
    case 'CLINIC_ADMIN':
      return 'Clinic Booth';
    case 'PATIENT':
      return 'Patient';
    default:
      return role.replace(/_/g, ' ');
  }
}

const MediaStreamVideo: React.FC<{
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  className?: string;
}> = ({ stream, muted = false, mirrored = false, className = '' }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      el.play().catch(() => {
        // Autoplay fallback handled by browser muted/gesture policy
      });
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`${className} ${mirrored ? 'scale-x-[-1]' : ''}`}
    />
  );
};

export const TeleConsultVideoRoom: React.FC<TeleConsultVideoRoomProps> = ({
  appointmentId,
  appointmentNumber,
  roomTitle,
  roomSubtitle,
  initialTokenData = null,
  onCallEnded,
  showEndCallButton = false,
}) => {
  const [tokenData, setTokenData] = useState<VideoRoomGrant | null>(initialTokenData);
  const [loadingToken, setLoadingToken] = useState<boolean>(!initialTokenData);
  const [tokenError, setTokenError] = useState<string | null>(null);

  // Local media & controls
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  // Call session telemetry
  const [remotePeers, setRemotePeers] = useState<RemotePeerState[]>([]);
  const [callSeconds, setCallSeconds] = useState(0);
  const [reconnectSeed, setReconnectSeed] = useState(0);

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const tokenDataRef = useRef<VideoRoomGrant | null>(initialTokenData);

  tokenDataRef.current = tokenData;

  const fetchToken = useCallback(async () => {
    try {
      setLoadingToken(true);
      setTokenError(null);
      const res: any = await api.post(`/consultations/${appointmentId}/token`);
      setTokenData(res?.data || null);
    } catch (err: any) {
      setTokenError(err?.message || 'Unable to authorize consultation video room.');
    } finally {
      setLoadingToken(false);
    }
  }, [appointmentId]);

  useEffect(() => {
    if (!initialTokenData) {
      fetchToken();
    } else {
      setTokenData(initialTokenData);
      setLoadingToken(false);
    }
  }, [appointmentId, initialTokenData, fetchToken, reconnectSeed]);

  // Call duration timer while room token is active
  useEffect(() => {
    if (!tokenData) return;
    setCallSeconds(0);
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [tokenData?.roomName, reconnectSeed]);

  // WebRTC Mesh engine when transport === 'webrtc_mesh'
  useEffect(() => {
    if (!tokenData || tokenData.transport !== 'webrtc_mesh') return;

    let cancelled = false;
    const socket = getSocket();
    const roomName = tokenData.roomName;

    const cleanupPeers = () => {
      peerConnectionsRef.current.forEach((pc) => {
        try {
          pc.close();
        } catch {
          // ignore
        }
      });
      peerConnectionsRef.current.clear();
      pendingIceRef.current.clear();
      setRemotePeers([]);
    };

    const upsertPeerState = (
      socketId: string,
      patch: Partial<RemotePeerState> & { userId?: string; fullName?: string; role?: string }
    ) => {
      setRemotePeers((prev) => {
        const idx = prev.findIndex((p) => p.socketId === socketId);
        if (idx === -1) {
          return [
            ...prev,
            {
              socketId,
              userId: patch.userId || socketId,
              fullName: patch.fullName || 'Connected Participant',
              role: patch.role || 'PARTICIPANT',
              stream: patch.stream ?? null,
              audioEnabled: patch.audioEnabled ?? true,
              videoEnabled: patch.videoEnabled ?? true,
              screenSharing: patch.screenSharing ?? false,
              connectionState: patch.connectionState || 'connecting',
            },
          ];
        }
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...patch };
        return copy;
      });
    };

    const createPeerConnection = (
      targetSocketId: string,
      peerMeta?: { userId?: string; fullName?: string; role?: string }
    ) => {
      const existing = peerConnectionsRef.current.get(targetSocketId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnectionsRef.current.set(targetSocketId, pc);

      if (peerMeta) {
        upsertPeerState(targetSocketId, peerMeta);
      }

      // Attach local camera/mic (or active screen track)
      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('webrtc:ice_candidate', {
            targetSocketId,
            roomSessionId: roomName,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const remoteStream = event.streams[0] || new MediaStream([event.track]);
        upsertPeerState(targetSocketId, {
          stream: remoteStream,
          connectionState: 'connected',
        });
      };

      pc.onconnectionstatechange = () => {
        upsertPeerState(targetSocketId, { connectionState: pc.connectionState });
        if (pc.connectionState === 'failed') {
          // Allow ICE restart if connection drops
          try {
            pc.restartIce();
          } catch {
            // ignore
          }
        }
      };

      return pc;
    };

    const flushQueuedIce = async (socketId: string, pc: RTCPeerConnection) => {
      const queued = pendingIceRef.current.get(socketId);
      if (!queued || queued.length === 0) return;
      pendingIceRef.current.delete(socketId);
      for (const ice of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(ice));
        } catch {
          // ignore stale ICE
        }
      }
    };

    const startLocalAndSignal = async () => {
      let acquiredStream: MediaStream | null = null;
      let hasVideo = true;
      let hasAudio = true;

      if (navigator.mediaDevices?.getUserMedia) {
        try {
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
            audio: { echoCancellation: true, noiseSuppression: true },
          });
          setMediaNotice(null);
        } catch {
          try {
            acquiredStream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
            hasVideo = false;
            setMediaNotice('Camera unavailable — running in audio-only consultation mode.');
          } catch {
            hasVideo = false;
            hasAudio = false;
            setMediaNotice(
              'No microphone/camera detected or permission blocked. You can still view incoming video.'
            );
          }
        }
      } else {
        hasVideo = false;
        hasAudio = false;
        setMediaNotice('Browser media capture unavailable in this context (listen-only mode).');
      }

      if (cancelled) {
        acquiredStream?.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = acquiredStream;
      setLocalStream(acquiredStream);
      setAudioEnabled(hasAudio);
      setVideoEnabled(hasVideo);

      socket.emit('join_consultation_room', {
        roomSessionId: roomName,
        userId: tokenData.participantIdentity,
        fullName: tokenData.participantName,
        role: tokenData.role,
        audioEnabled: hasAudio,
        videoEnabled: hasVideo,
      });
    };

    const handleExistingPeers = async (data: {
      roomSessionId: string;
      peers: Array<{
        socketId: string;
        userId: string;
        fullName: string;
        role: string;
        audioEnabled: boolean;
        videoEnabled: boolean;
        screenSharing: boolean;
      }>;
    }) => {
      if (data.roomSessionId !== roomName) return;
      for (const peer of data.peers) {
        const pc = createPeerConnection(peer.socketId, peer);
        try {
          // Ensure receive transceivers exist even if local device is in listen-only mode
          if (!localStreamRef.current) {
            pc.addTransceiver('video', { direction: 'recvonly' });
            pc.addTransceiver('audio', { direction: 'recvonly' });
          }
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc:offer', {
            targetSocketId: peer.socketId,
            roomSessionId: roomName,
            sdp: offer,
          });
        } catch {
          // ignore negotiation error
        }
      }
    };

    const handlePeerJoined = (data: {
      roomSessionId: string;
      peer: {
        socketId: string;
        userId: string;
        fullName: string;
        role: string;
        audioEnabled: boolean;
        videoEnabled: boolean;
        screenSharing: boolean;
      };
    }) => {
      if (data.roomSessionId !== roomName || !data.peer) return;
      upsertPeerState(data.peer.socketId, {
        ...data.peer,
        connectionState: 'connecting',
      });
    };

    const handleOffer = async (data: {
      fromSocketId: string;
      roomSessionId: string;
      sdp: RTCSessionDescriptionInit;
      peer?: { userId: string; fullName: string; role: string };
    }) => {
      if (data.roomSessionId !== roomName) return;
      const pc = createPeerConnection(data.fromSocketId, data.peer);
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        await flushQueuedIce(data.fromSocketId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', {
          targetSocketId: data.fromSocketId,
          roomSessionId: roomName,
          sdp: answer,
        });
      } catch {
        // ignore offer handling error
      }
    };

    const handleAnswer = async (data: {
      fromSocketId: string;
      roomSessionId: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (data.roomSessionId !== roomName) return;
      const pc = peerConnectionsRef.current.get(data.fromSocketId);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        await flushQueuedIce(data.fromSocketId, pc);
      } catch {
        // ignore answer error
      }
    };

    const handleIceCandidate = async (data: {
      fromSocketId: string;
      roomSessionId: string;
      candidate: RTCIceCandidateInit;
    }) => {
      if (data.roomSessionId !== roomName || !data.candidate) return;
      const pc = peerConnectionsRef.current.get(data.fromSocketId);
      if (!pc || !pc.remoteDescription) {
        const list = pendingIceRef.current.get(data.fromSocketId) || [];
        list.push(data.candidate);
        pendingIceRef.current.set(data.fromSocketId, list);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      } catch {
        // ignore candidate error
      }
    };

    const handleMediaState = (data: {
      socketId: string;
      roomSessionId: string;
      audioEnabled?: boolean;
      videoEnabled?: boolean;
      screenSharing?: boolean;
    }) => {
      if (data.roomSessionId !== roomName) return;
      upsertPeerState(data.socketId, {
        ...(typeof data.audioEnabled === 'boolean' ? { audioEnabled: data.audioEnabled } : {}),
        ...(typeof data.videoEnabled === 'boolean' ? { videoEnabled: data.videoEnabled } : {}),
        ...(typeof data.screenSharing === 'boolean' ? { screenSharing: data.screenSharing } : {}),
      });
    };

    const handlePeerLeft = (data: { socketId: string; roomSessionId: string }) => {
      if (data.roomSessionId !== roomName) return;
      const pc = peerConnectionsRef.current.get(data.socketId);
      if (pc) {
        try {
          pc.close();
        } catch {
          // ignore
        }
        peerConnectionsRef.current.delete(data.socketId);
      }
      pendingIceRef.current.delete(data.socketId);
      setRemotePeers((prev) => prev.filter((p) => p.socketId !== data.socketId));
    };

    socket.on('webrtc:existing_peers', handleExistingPeers);
    socket.on('webrtc:peer_joined', handlePeerJoined);
    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice_candidate', handleIceCandidate);
    socket.on('webrtc:media_state', handleMediaState);
    socket.on('webrtc:peer_left', handlePeerLeft);

    startLocalAndSignal();

    return () => {
      cancelled = true;
      socket.off('webrtc:existing_peers', handleExistingPeers);
      socket.off('webrtc:peer_joined', handlePeerJoined);
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice_candidate', handleIceCandidate);
      socket.off('webrtc:media_state', handleMediaState);
      socket.off('webrtc:peer_left', handlePeerLeft);

      socket.emit('leave_consultation_room', roomName);
      cleanupPeers();

      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      setLocalStream(null);
      setScreenSharing(false);
    };
  }, [tokenData?.roomName, tokenData?.transport, reconnectSeed]);

  const toggleAudio = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !audioEnabled;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setAudioEnabled(next);
    if (tokenDataRef.current) {
      getSocket().emit('webrtc:media_state', {
        roomSessionId: tokenDataRef.current.roomName,
        audioEnabled: next,
      });
    }
  };

  const toggleVideo = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !videoEnabled;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setVideoEnabled(next);
    if (tokenDataRef.current) {
      getSocket().emit('webrtc:media_state', {
        roomSessionId: tokenDataRef.current.roomName,
        videoEnabled: next,
      });
    }
  };

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    peerConnectionsRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && camTrack) {
        sender.replaceTrack(camTrack).catch(() => {});
      }
    });
    setScreenSharing(false);
    if (tokenDataRef.current) {
      getSocket().emit('webrtc:media_state', {
        roomSessionId: tokenDataRef.current.roomName,
        screenSharing: false,
      });
    }
  }, []);

  const toggleScreenShare = async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = displayStream;
      screenTrack.onended = () => {
        stopScreenShare();
      };

      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          sender.replaceTrack(screenTrack).catch(() => {});
        }
      });

      setScreenSharing(true);
      if (tokenDataRef.current) {
        getSocket().emit('webrtc:media_state', {
          roomSessionId: tokenDataRef.current.roomName,
          screenSharing: true,
        });
      }
    } catch {
      // User cancelled screen picker
    }
  };

  const handleLeaveCall = async () => {
    try {
      await api.post(`/consultations/${appointmentId}/end-call`);
    } catch {
      // ignore signal failure on close
    }
    onCallEnded?.();
  };

  if (loadingToken) {
    return (
      <div className="bg-slate-900 rounded-2xl aspect-video flex flex-col items-center justify-center text-white p-6 border border-slate-800">
        <Loader2 className="w-8 h-8 text-teal-400 animate-spin mb-3" />
        <div className="text-sm font-bold">Securing Encrypted Video Room...</div>
        <div className="text-xs text-slate-400 mt-1">
          Generating room JWT and connecting media session
        </div>
      </div>
    );
  }

  if (tokenError || !tokenData) {
    return (
      <div className="bg-slate-900 rounded-2xl aspect-video flex flex-col items-center justify-center text-white p-6 border border-rose-500/40 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-rose-400" />
        <div className="text-sm font-bold text-rose-200">
          {tokenError || 'Unable to connect video call'}
        </div>
        <button
          type="button"
          onClick={fetchToken}
          className="inline-flex items-center space-x-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-500 rounded-xl text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Connection</span>
        </button>
      </div>
    );
  }

  // Production LiveKit SFU path when LIVEKIT_URL & API credentials are configured
  if (tokenData.transport === 'livekit') {
    return (
      <div className="bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl">
        <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs text-white">
          <div className="flex items-center space-x-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
            <span className="font-bold truncate">{roomTitle}</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30 font-semibold">
              LiveKit SFU
            </span>
          </div>
          <span className="font-mono text-slate-300 tabular-nums">{formatDuration(callSeconds)}</span>
        </div>
        <div className="h-[340px] sm:h-[420px]" data-lk-theme="default">
          <LiveKitRoom
            serverUrl={tokenData.serverUrl}
            token={tokenData.token}
            connect={true}
            video={true}
            audio={true}
            onDisconnected={handleLeaveCall}
          >
            <VideoConference />
          </LiveKitRoom>
        </div>
      </div>
    );
  }

  // Built-in Socket.IO-signaled WebRTC engine (works immediately locally across tabs & devices)
  const hasRemoteStream = remotePeers.some((p) => p.stream);

  return (
    <div
      className={`bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl flex flex-col ${
        isExpanded ? 'fixed inset-2 sm:inset-4 z-[120]' : ''
      }`}
    >
      {/* Video Room Top Telemetry Bar */}
      <div className="px-4 py-2.5 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
        <div className="flex items-center space-x-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
          <div className="min-w-0">
            <div className="font-bold truncate flex items-center space-x-2">
              <span>{roomTitle}</span>
              {appointmentNumber && (
                <span className="text-[10px] font-mono text-teal-300 bg-teal-500/15 px-1.5 py-0.5 rounded">
                  {appointmentNumber}
                </span>
              )}
            </div>
            {roomSubtitle && (
              <div className="text-[10px] text-slate-400 truncate">{roomSubtitle}</div>
            )}
          </div>
        </div>

        <div className="flex items-center space-x-2 flex-shrink-0">
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 border border-slate-700 text-[11px] font-semibold">
            <Users className="w-3 h-3 text-teal-400" />
            <span>{remotePeers.length + 1} in room</span>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-emerald-300 border border-emerald-500/30 font-mono text-[11px] font-bold tabular-nums">
            {formatDuration(callSeconds)}
          </span>
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-label={isExpanded ? 'Exit fullscreen video' : 'Expand video'}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Hardware / Audio-only Notice */}
      {mediaNotice && (
        <div className="px-3.5 py-2 bg-amber-950/70 border-b border-amber-700/40 text-amber-200 text-[11px] flex items-center space-x-2">
          <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          <span>{mediaNotice}</span>
        </div>
      )}

      {/* Main Video Stage */}
      <div
        className={`relative bg-slate-900 overflow-hidden ${
          isExpanded ? 'flex-1 min-h-0' : 'min-h-[260px] sm:min-h-0 sm:aspect-video'
        }`}
      >
        {remotePeers.length > 0 ? (
          <div
            className={`w-full h-full grid gap-1 p-1 ${
              remotePeers.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {remotePeers.map((peer) => (
              <div
                key={peer.socketId}
                className="relative w-full h-full bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center border border-slate-800"
              >
                {peer.stream && peer.videoEnabled ? (
                  <MediaStreamVideo
                    stream={peer.stream}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center p-4">
                    <div className="w-16 h-16 rounded-full bg-teal-500/20 text-teal-400 flex items-center justify-center mx-auto mb-2 ring-2 ring-teal-500/40">
                      <User className="w-8 h-8" />
                    </div>
                    <div className="text-sm font-bold text-white">{peer.fullName}</div>
                    <div className="text-[11px] text-teal-400 mt-0.5">
                      {formatRoleLabel(peer.role)} •{' '}
                      {peer.stream ? 'Camera paused (Audio live)' : `Connecting (${peer.connectionState})...`}
                    </div>
                  </div>
                )}

                {/* Remote peer audio fallback even when video is off */}
                {peer.stream && !peer.videoEnabled && (
                  <MediaStreamVideo stream={peer.stream} className="hidden" />
                )}

                <div className="absolute bottom-2.5 left-2.5 flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur-sm border border-white/10 text-white text-[11px] font-semibold">
                  <span>{peer.fullName}</span>
                  <span className="text-teal-300 text-[10px]">({formatRoleLabel(peer.role)})</span>
                  {!peer.audioEnabled && <MicOff className="w-3 h-3 text-rose-400 ml-1" />}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Waiting for peer: show local camera preview + waiting status */
          <div className="w-full h-full relative flex items-center justify-center">
            {localStream && videoEnabled ? (
              <MediaStreamVideo
                stream={localStream}
                muted
                mirrored={!screenSharing}
                className="w-full h-full object-cover opacity-80"
              />
            ) : (
              <div className="text-center p-6">
                <div className="w-16 h-16 rounded-full bg-teal-500/20 text-teal-400 flex items-center justify-center mx-auto mb-2 ring-2 ring-teal-500/40">
                  <Video className="w-7 h-7" />
                </div>
                <div className="text-sm font-bold text-white">{tokenData.participantName}</div>
              </div>
            )}

            <div className="absolute inset-x-3 bottom-3 sm:inset-auto sm:bottom-4 sm:left-4 bg-slate-950/85 backdrop-blur-md border border-white/15 rounded-xl px-3.5 py-2.5 text-white max-w-sm">
              <div className="text-xs font-bold text-teal-300 flex items-center space-x-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
                <span>Waiting for clinic booth or participant to join...</span>
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5 font-mono">
                Room: {tokenData.roomName}
              </div>
            </div>
          </div>
        )}

        {/* Picture-in-Picture Local Camera Preview when remote participant is active */}
        {remotePeers.length > 0 && (
          <div className="absolute bottom-3 right-3 w-28 sm:w-36 aspect-video bg-slate-800 rounded-xl border border-white/25 shadow-xl overflow-hidden flex items-center justify-center">
            {localStream && videoEnabled ? (
              <MediaStreamVideo
                stream={localStream}
                muted
                mirrored={!screenSharing}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center px-2">
                <VideoOff className="w-4 h-4 text-slate-400 mx-auto mb-0.5" />
                <div className="text-[10px] font-bold text-slate-300 truncate">You (Cam Off)</div>
              </div>
            )}
            <div className="absolute bottom-1 left-1.5 text-[9px] font-bold text-white bg-slate-950/70 px-1.5 py-0.5 rounded">
              You {screenSharing ? '• Sharing' : ''}
            </div>
          </div>
        )}
      </div>

      {/* Clinical Video Controls Bar */}
      <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="hidden sm:flex items-center space-x-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
          <span>{hasRemoteStream ? 'WebRTC DTLS-SRTP Connected' : 'Encrypted Signaling Active'}</span>
        </div>

        <div className="flex items-center justify-center gap-2 mx-auto sm:mx-0">
          <button
            type="button"
            onClick={toggleAudio}
            disabled={!localStream}
            className={`inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 ${
              audioEnabled
                ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                : 'bg-rose-600 hover:bg-rose-700 text-white'
            }`}
            title={audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
          >
            {audioEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{audioEnabled ? 'Mute' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={toggleVideo}
            disabled={!localStream}
            className={`inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 ${
              videoEnabled
                ? 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                : 'bg-rose-600 hover:bg-rose-700 text-white'
            }`}
            title={videoEnabled ? 'Turn off camera' : 'Turn on camera'}
          >
            {videoEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            <span className="hidden sm:inline">{videoEnabled ? 'Cam On' : 'Cam Off'}</span>
          </button>

          <button
            type="button"
            onClick={toggleScreenShare}
            className={`inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              screenSharing
                ? 'bg-teal-600 hover:bg-teal-700 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
            }`}
            title={screenSharing ? 'Stop screen share' : 'Share lab report or screen'}
          >
            {screenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
            <span className="hidden sm:inline">{screenSharing ? 'Stop Share' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={() => setReconnectSeed((s) => s + 1)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
            title="Reconnect video stream"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {showEndCallButton && (
            <button
              type="button"
              onClick={handleLeaveCall}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End Call</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
