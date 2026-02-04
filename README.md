# RoadCam - 随身记录 App

对标 GoPro 风格的手机随身视频记录应用，使用 React Native (Expo) 开发。

## 功能

1. **分段录制**
   - 按设定时长（如 5 分钟）自动分段保存视频
   - 支持 **开始** / **暂停** / **停止**
   - 暂停后可继续录制，会生成新的一段

2. **存储管理**
   - 当 **剩余空间** 低于设定值（MB）、或 **视频数量**、**总时长** 超过设定时，自动删除**最旧的、未保护**的视频
   - 在「视频列表」可**批量选中**视频，标记为「跳过删除」（已保护），这些视频不会被自动清理

3. **广角**
   - 在「设置」中可开启 **广角镜头（超广角）**
   - iOS：使用 `builtInUltraWideCamera`
   - Android：使用默认后摄（系统无超广角 API 时）

## 运行

- 推荐 Node 20+（若报引擎警告可用 `nvm use 20`）
- 安装依赖：`npm install`
- 启动：`npm start`，然后按 `i`（iOS）或 `a`（Android）
- 或直接：`npm run ios` / `npm run android`

## 项目结构

- `App.tsx` - 入口，底部 Tab 导航（录制 / 列表 / 设置）
- `src/context/AppContext.tsx` - 全局状态：视频列表、设置、录制状态、存储逻辑
- `src/services/storageService.ts` - 录制目录、metadata、清理策略
- `src/screens/RecordScreen.tsx` - 录制页：相机、广角开关、开始/暂停/停止
- `src/screens/VideoListScreen.tsx` - 视频列表、批量保护
- `src/screens/SettingsScreen.tsx` - 每段时长、最大数量、最大总时长、最低剩余空间、广角开关

## 设置说明

- **每段时长（秒）**：单段最长录制时间，到点自动存盘并开新段
- **最大视频数量**：超过后删最旧未保护视频
- **最大总时长（分钟）**：总时长超过后删最旧未保护视频
- **最低剩余空间（MB）**：低于此值先清理再录
- **广角镜头**：开启后使用超广角（仅 iOS 支持切换）

## 技术栈

- Expo SDK 54
- expo-camera（录制 + iOS 广角）
- expo-file-system（存储与 metadata）
- @react-navigation/bottom-tabs
- AsyncStorage（设置持久化）
