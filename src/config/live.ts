/**
 * 远程直播 / WebRTC 配置
 * 部署信令到腾讯云后，将 SIGNALING_URL 改为你的服务器地址（wss 需配 HTTPS 反向代理）
 */
export const SIGNALING_URL =
  process.env.EXPO_PUBLIC_SIGNALING_URL ||
  'ws://192.168.1.100:4000'; // 本地/内网调试时改为本机 IP

/** 公网 STUN（打洞用），可换成你自己的 */
export const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/** 若 P2P 打洞失败，在腾讯云上部署 coturn 后在此配置 TURN */
// export const ICE_SERVERS: RTCIceServer[] = [
//   { urls: 'stun:stun.l.google.com:19302' },
//   { urls: 'turn:你的域名:3478', username: 'xxx', credential: 'xxx' },
// ];
