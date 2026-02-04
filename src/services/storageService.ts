import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';

const RECORDINGS_DIR = `${FileSystem.documentDirectory}recordings/`;
const METADATA_FILE = `${RECORDINGS_DIR}metadata.json`;

export interface StoredVideoMeta {
  id: string;
  uri: string;
  duration: number;
  createdAt: number;
  protected: boolean;
  filename?: string;
}

/** 确保录制目录存在 */
export async function ensureRecordingsDir(): Promise<string> {
  const info = await FileSystem.getInfoAsync(RECORDINGS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(RECORDINGS_DIR, { intermediates: true });
  }
  return RECORDINGS_DIR;
}

/** 读取 metadata.json */
export async function readMetadata(): Promise<StoredVideoMeta[]> {
  try {
    const content = await FileSystem.readAsStringAsync(METADATA_FILE);
    const data = JSON.parse(content);
    return Array.isArray(data.videos) ? data.videos : [];
  } catch {
    return [];
  }
}

/** 写入 metadata.json */
export async function writeMetadata(videos: StoredVideoMeta[]): Promise<void> {
  await ensureRecordingsDir();
  await FileSystem.writeAsStringAsync(METADATA_FILE, JSON.stringify({ videos }, null, 0));
}

/** 获取单个文件大小（字节） */
export async function getFileSize(uri: string): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(uri, { size: true });
    return info.exists && 'size' in info ? info.size : 0;
  } catch {
    return 0;
  }
}

/** 获取剩余可用空间（字节） */
export async function getFreeSpaceBytes(): Promise<number> {
  try {
    const info = await FileSystem.getFreeDiskStorageAsync();
    return typeof info === 'number' ? info : 0;
  } catch {
    return 0;
  }
}

/** 将缓存/临时视频复制到录制目录并返回新 URI，复制成功后删除源文件以释放缓存空间 */
export async function copyToRecordingsDir(sourceUri: string, filename: string): Promise<string> {
  await ensureRecordingsDir();
  const destUri = `${RECORDINGS_DIR}${filename}`;
  await FileSystem.copyAsync({ from: sourceUri, to: destUri });
  await deleteFile(sourceUri);
  return destUri;
}

/** 将视频保存到系统相册，便于在「照片」App 中查看（需用户授权） */
export async function saveVideoToGallery(uri: string): Promise<void> {
  try {
    const { status } = await MediaLibrary.getPermissionsAsync(true);
    const canSave = status === 'granted';
    const shouldAsk = status === 'undetermined';
    if (shouldAsk) {
      const { status: newStatus } = await MediaLibrary.requestPermissionsAsync(true);
      if (newStatus !== 'granted') return;
    } else if (!canSave) return;
    const uriForSave = uri.startsWith('file://') ? uri : `file://${uri}`;
    await MediaLibrary.saveToLibraryAsync(uriForSave);
  } catch {
    // 权限拒绝或保存失败时静默跳过
  }
}

/** 从磁盘彻底删除文件，释放手机存储空间 */
export async function deleteFile(uri: string): Promise<void> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch {
    // ignore
  }
}

/** 获取录制目录下所有已登记视频的元数据（并过滤掉已被删的文件） */
export async function listStoredVideos(): Promise<StoredVideoMeta[]> {
  const list = await readMetadata();
  const existing: StoredVideoMeta[] = [];
  for (const v of list) {
    try {
      const info = await FileSystem.getInfoAsync(v.uri);
      if (info.exists) existing.push(v);
    } catch {
      // 文件可能已被删，跳过
    }
  }
  return existing.sort((a, b) => a.createdAt - b.createdAt);
}

/** 计算当前总时长（秒）和总数量 */
export function computeTotals(videos: StoredVideoMeta[]): { totalDuration: number; count: number } {
  const totalDuration = videos.reduce((s, v) => s + v.duration, 0);
  return { totalDuration, count: videos.length };
}

/** 根据设置判断是否需要先清理再录：空间不足 / 数量超限 / 总时长超限 */
export async function shouldCleanBeforeRecord(
  videos: StoredVideoMeta[],
  minFreeMB: number,
  maxCount: number,
  maxTotalSeconds: number
): Promise<{ should: boolean; reason?: string }> {
  const freeBytes = await getFreeSpaceBytes();
  const freeMB = freeBytes / (1024 * 1024);
  if (freeMB < minFreeMB) {
    return { should: true, reason: 'storage' };
  }
  if (videos.length >= maxCount) {
    return { should: true, reason: 'count' };
  }
  const { totalDuration } = computeTotals(videos);
  if (totalDuration >= maxTotalSeconds) {
    return { should: true, reason: 'duration' };
  }
  return { should: false };
}

/** 删除最旧的非保护视频，直到满足条件。返回被删除的 uri 列表。 */
export async function deleteOldestUntilOk(
  videos: StoredVideoMeta[],
  minFreeMB: number,
  maxCount: number,
  maxTotalSeconds: number
): Promise<{ deletedUris: string[]; remaining: StoredVideoMeta[] }> {
  const deletedUris: string[] = [];
  let list = [...videos];
  const targetFreeMB = minFreeMB;
  const freeBytes = await getFreeSpaceBytes();
  let currentFreeMB = freeBytes / (1024 * 1024);

  while (list.length > 0) {
    const { totalDuration } = computeTotals(list);
    if (currentFreeMB >= targetFreeMB && list.length < maxCount && totalDuration < maxTotalSeconds) {
      break;
    }
    const toRemove = list.find((v) => !v.protected);
    if (!toRemove) break;
    const size = await getFileSize(toRemove.uri).catch(() => 0);
    await deleteFile(toRemove.uri);
    deletedUris.push(toRemove.uri);
    list = list.filter((v) => v.uri !== toRemove.uri);
    currentFreeMB += size / (1024 * 1024);
  }

  await writeMetadata(list);
  return { deletedUris, remaining: list };
}
