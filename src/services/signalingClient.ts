/**
 * WebRTC 信令客户端：连接 server/ 的 WebSocket，收发 offer/answer/ice-candidate
 */

export type SignalingMessage =
  | { type: 'joined'; roomId: string; peerId: string }
  | { type: 'peer-joined'; peerId: string; role: string }
  | { type: 'peer-left'; peerId: string }
  | { type: 'offer'; fromPeerId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'answer'; fromPeerId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'ice-candidate'; fromPeerId: string; candidate: RTCIceCandidateInit }
  | { type: 'error'; message: string };

export type SignalingMessageHandler = (msg: SignalingMessage) => void;

export class SignalingClient {
  private ws: WebSocket | null = null;
  private handler: SignalingMessageHandler | null = null;
  private url: string;

  constructor(url: string) {
    this.url = url;
  }

  setMessageHandler(handler: SignalingMessageHandler | null) {
    this.handler = handler;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error('WebSocket connection failed'));
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as SignalingMessage;
          this.handler?.(msg);
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        this.ws = null;
      };
      this.ws = ws;
    });
  }

  send(data: object) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  join(roomId: string, peerId: string, role: 'broadcaster' | 'viewer') {
    this.send({ type: 'join', roomId, peerId, role });
  }

  sendOffer(toPeerId: string, sdp: RTCSessionDescriptionInit) {
    this.send({ type: 'offer', toPeerId, sdp });
  }

  sendAnswer(toPeerId: string, sdp: RTCSessionDescriptionInit) {
    this.send({ type: 'answer', toPeerId, sdp });
  }

  sendIceCandidate(toPeerId: string, candidate: RTCIceCandidateInit) {
    this.send({ type: 'ice-candidate', toPeerId, candidate });
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.handler = null;
  }

  get readyState() {
    return this.ws?.readyState ?? WebSocket.CLOSED;
  }
}
