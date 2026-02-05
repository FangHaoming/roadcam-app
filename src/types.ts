/** 单条视频记录 */
export interface VideoRecord {
  id: string;
  uri: string;
  /** 时长（秒） */
  duration: number;
  /** 创建时间戳 */
  createdAt: number;
  /** 是否跳过自动删除（用户标记保护） */
  protected: boolean;
  /** 文件名，用于展示 */
  filename?: string;
}

/** 应用设置（存储阈值等） */
export interface AppSettings {
  /** 每段录制最大时长（秒），如 300 = 5 分钟 */
  segmentDurationSeconds: number;
  /** 最大保留视频数量，超过则删最旧的（非保护） */
  maxVideoCount: number;
  /** 最大保留总时长（秒），超过则删最旧的 */
  maxTotalDurationSeconds: number;
  /** 剩余空间低于此值（MB）时先清理再录 */
  minFreeSpaceMB: number;
  /** 是否使用广角镜头（iOS: ultra-wide） */
  useWideAngle: boolean;
  /** 视频分辨率（画质），参考 expo-camera 的 VideoQuality */
  videoQuality: '2160p' | '1080p' | '720p' | '480p' | '4:3';
}

export const DEFAULT_SETTINGS: AppSettings = {
  segmentDurationSeconds: 300, // 5 分钟
  maxVideoCount: 100,
  maxTotalDurationSeconds: 3600 * 24, // 24 小时
  minFreeSpaceMB: 500,
  useWideAngle: true,
  videoQuality: '1080p',
};

export type RecordingStatus = 'idle' | 'recording' | 'paused';

/** 远程直播角色 */
export type LiveRole = 'broadcaster' | 'viewer' | null;

/** 远程直播连接状态 */
export type LiveConnectionState = 'idle' | 'connecting' | 'connected' | 'failed' | 'disconnected';
