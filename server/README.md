# 远程直播 · 信令服务器

WebRTC 信令服务（房间制）：负责交换 SDP 与 ICE，不转发音视频。

## 本地 / 内网运行

```bash
cd server
yarn install
yarn start
```

默认监听 `4000` 端口。手机与电脑需在同一 Wi‑Fi，App 内 `src/config/live.ts` 的 `SIGNALING_URL` 改为 `ws://<本机局域网IP>:4000`（如 `ws://192.168.1.100:4000`）。

## 部署到腾讯云

1. 将 `server/` 上传到云主机（或 git clone 后 `yarn install`）。
2. 使用进程守护（如 pm2）：`pm2 start index.js --name roadcam-signaling`。
3. 若需外网访问：
   - 开放安全组端口（如 4000），或
   - 用 Nginx 反向代理 WebSocket，并配置 HTTPS，则 App 中 `SIGNALING_URL` 改为 `wss://你的域名`。

环境变量：

- `PORT`：监听端口，默认 4000。

## TURN（可选）

若两端在不同 NAT 后、P2P 打洞失败，可在腾讯云上部署 [coturn](https://github.com/coturn/coturn) 作为 TURN，并在 App 的 `src/config/live.ts` 中配置 `ICE_SERVERS` 增加 TURN 地址与凭证。
