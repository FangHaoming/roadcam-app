/**
 * WebRTC 远程直播：信令 + PeerConnection 管理
 * 摄像头端（broadcaster）推流，观看端（viewer）拉流
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  useMemo,
} from 'react';
import type { LiveRole, LiveConnectionState } from '../types';
import { SignalingClient } from '../services/signalingClient';
import { SIGNALING_URL, ICE_SERVERS } from '../config/live';

// react-native-webrtc 需开发构建，类型在安装后可用
// eslint-disable-next-line @typescript-eslint/no-require-imports
const {
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
  mediaDevices,
  RTCView: WebRTCView,
} = require('react-native-webrtc') as {
  RTCPeerConnection: typeof globalThis.RTCPeerConnection;
  RTCSessionDescription: typeof globalThis.RTCSessionDescription;
  RTCIceCandidate: typeof globalThis.RTCIceCandidate;
  mediaDevices: { getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream> };
  RTCView: React.ComponentType<{ stream?: MediaStream | null; style?: unknown; objectFit?: string }>;
};

export const RTCView = WebRTCView;

function genId(): string {
  return Math.random().toString(36).slice(2, 10);
}

interface LiveContextValue {
  /** 当前角色 */
  role: LiveRole;
  /** 连接状态 */
  connectionState: LiveConnectionState;
  /** 本机画面（broadcaster 有） */
  localStream: MediaStream | null;
  /** 远端画面（viewer 有） */
  remoteStream: MediaStream | null;
  /** 当前房间 ID（仅作为摄像头时有效） */
  roomId: string | null;
  /** 错误信息 */
  error: string | null;
  /** 作为摄像头：创建房间并开始推流 */
  startBroadcast: () => Promise<string>;
  /** 作为观看端：加入房间并拉流 */
  startWatch: (roomId: string) => Promise<void>;
  /** 断开并清理 */
  disconnect: () => void;
}

const LiveContext = createContext<LiveContextValue | null>(null);

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<LiveRole>(null);
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('idle');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [roomId, setRoomIdState] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signalingRef = useRef<SignalingClient | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const myPeerIdRef = useRef<string>('');
  const remotePeerIdRef = useRef<string | null>(null);

  const cleanup = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setRoomIdState(null);
    remotePeerIdRef.current = null;
    signalingRef.current?.disconnect();
    signalingRef.current = null;
    setRole(null);
    setConnectionState('idle');
    setError(null);
  }, []);

  const disconnect = useCallback(() => {
    cleanup();
  }, [cleanup]);

  const startBroadcast = useCallback(async (): Promise<string> => {
    disconnect();
    setConnectionState('connecting');
    setError(null);
    const rid = genId().slice(0, 6);
    const peerId = genId();
    myPeerIdRef.current = peerId;
    setRole('broadcaster');
    setRoomIdState(rid);

    let stream: MediaStream;
    try {
      stream = await mediaDevices.getUserMedia({ video: true, audio: true });
    } catch (e) {
      setError('无法获取摄像头/麦克风');
      setConnectionState('failed');
      return rid;
    }
    localStreamRef.current = stream;
    setLocalStream(stream);

    const signaling = new SignalingClient(SIGNALING_URL);
    signalingRef.current = signaling;
    try {
      await signaling.connect();
      signaling.join(rid, peerId, 'broadcaster');
    } catch (e) {
      setError('无法连接信令服务器');
      setConnectionState('failed');
      stream.getTracks().forEach((t) => t.stop());
      return rid;
    }

    signaling.setMessageHandler(async (msg) => {
      if (msg.type === 'peer-joined' && msg.peerId) {
        // 观看端加入后，由摄像头端创建 offer 并发送
        remotePeerIdRef.current = msg.peerId;
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        pcRef.current = pc;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        pc.onicecandidate = (e) => {
          if (e.candidate && remotePeerIdRef.current) {
            signaling.sendIceCandidate(remotePeerIdRef.current, e.candidate.toJSON());
          }
        };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (offer.sdp) signaling.sendOffer(msg.peerId, { type: 'offer', sdp: offer.sdp });
        setConnectionState('connected');
      } else if (msg.type === 'answer' && msg.fromPeerId && msg.sdp) {
        await pcRef.current?.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      } else if (msg.type === 'ice-candidate' && msg.fromPeerId && msg.candidate) {
        await pcRef.current?.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      }
    });
    setConnectionState('connected');
    return rid;
  }, [disconnect]);

  const startWatch = useCallback(
    async (rid: string) => {
      disconnect();
      setConnectionState('connecting');
      setError(null);
      const peerId = genId();
      myPeerIdRef.current = peerId;
      setRole('viewer');
      setRoomIdState(rid);

      const signaling = new SignalingClient(SIGNALING_URL);
      signalingRef.current = signaling;
      try {
        await signaling.connect();
        signaling.join(rid, peerId, 'viewer');
      } catch (e) {
        setError('无法连接信令服务器');
        setConnectionState('failed');
        return;
      }

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;
      pc.ontrack = (e) => {
        if (e.streams?.[0]) setRemoteStream(e.streams[0]);
      };
      pc.onicecandidate = (e) => {
        if (e.candidate && remotePeerIdRef.current) {
          signaling.sendIceCandidate(remotePeerIdRef.current, e.candidate.toJSON());
        }
      };

      signaling.setMessageHandler(async (msg) => {
        if (msg.type === 'joined') {
          // 等待 broadcaster 的 offer
        } else if (msg.type === 'offer' && msg.fromPeerId && msg.sdp) {
          remotePeerIdRef.current = msg.fromPeerId;
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (answer.sdp) {
            signaling.sendAnswer(msg.fromPeerId, { type: 'answer', sdp: answer.sdp });
          }
          setConnectionState('connected');
        } else if (msg.type === 'ice-candidate' && msg.fromPeerId && msg.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        } else if (msg.type === 'error') {
          setError(msg.message);
          setConnectionState('failed');
        }
      });
    },
    [disconnect]
  );

  const value = useMemo<LiveContextValue>(
    () => ({
      role,
      connectionState,
      localStream,
      remoteStream,
      roomId,
      error,
      startBroadcast,
      startWatch,
      disconnect,
    }),
    [
      role,
      connectionState,
      localStream,
      remoteStream,
      roomId,
      error,
      startBroadcast,
      startWatch,
      disconnect,
    ]
  );

  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export function useLive() {
  const ctx = useContext(LiveContext);
  if (!ctx) throw new Error('useLive must be used within LiveProvider');
  return ctx;
}
