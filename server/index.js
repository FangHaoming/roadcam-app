/**
 * WebRTC 信令服务器（房间制）
 * 部署到腾讯云后，将 SIGNALING_URL 配置为 wss://你的域名 或 ws://IP:端口
 */
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 4000;
const wss = new WebSocketServer({ port: PORT });

/** roomId -> Set<{ ws, peerId, role }> */
const rooms = new Map();

function broadcastInRoom(roomId, payload, excludePeerId = null) {
  const set = rooms.get(roomId);
  if (!set) return;
  const data = JSON.stringify(payload);
  for (const { ws, peerId } of set) {
    if (ws.readyState === 1 && peerId !== excludePeerId) {
      ws.send(data);
    }
  }
}

function leaveRoom(ws) {
  for (const [roomId, set] of rooms.entries()) {
    const entry = [...set].find((e) => e.ws === ws);
    if (entry) {
      set.delete(entry);
      if (set.size === 0) rooms.delete(roomId);
      broadcastInRoom(roomId, { type: 'peer-left', peerId: entry.peerId });
      break;
    }
  }
}

wss.on('connection', (ws, req) => {
  let currentRoomId = null;
  let peerId = null;
  let role = null;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      switch (msg.type) {
        case 'join': {
          const { roomId, peerId: id, role: r } = msg;
          if (!roomId || !id) {
            ws.send(JSON.stringify({ type: 'error', message: 'missing roomId or peerId' }));
            return;
          }
          peerId = id;
          role = r || 'viewer';
          currentRoomId = roomId;
          if (!rooms.has(roomId)) rooms.set(roomId, new Set());
          rooms.get(roomId).add({ ws, peerId, role });
          ws.send(JSON.stringify({ type: 'joined', roomId, peerId }));
          broadcastInRoom(roomId, { type: 'peer-joined', peerId, role }, peerId);
          break;
        }
        case 'offer':
        case 'answer':
        case 'ice-candidate': {
          if (!currentRoomId) return;
          broadcastInRoom(currentRoomId, { ...msg, fromPeerId: peerId }, peerId);
          break;
        }
        default:
          break;
      }
    } catch (e) {
      ws.send(JSON.stringify({ type: 'error', message: String(e.message) }));
    }
  });

  ws.on('close', () => {
    leaveRoom(ws);
  });

  ws.on('error', () => {
    leaveRoom(ws);
  });
});

console.log(`Signaling server listening on port ${PORT}`);
console.log(`Use ws://<server-ip>:${PORT} or wss://<domain> (with reverse proxy)`);
