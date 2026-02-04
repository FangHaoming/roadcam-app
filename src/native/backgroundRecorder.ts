import { NativeModules, Platform } from 'react-native';
import { ensureRecordingsDir } from '../services/storageService';

const { RoadcamBackgroundRecorder } = NativeModules as {
  RoadcamBackgroundRecorder?: {
    start: (outputPath: string) => Promise<void>;
    stop: () => Promise<void>;
  };
};

export interface BackgroundRecordingHandle {
  id: string;
  filePath: string;
  startedAt: number;
}

export async function startBackgroundRecording(): Promise<BackgroundRecordingHandle | null> {
  if (Platform.OS !== 'android' || !RoadcamBackgroundRecorder) return null;

  const dir = await ensureRecordingsDir();
  const id = `bg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const filename = `rec_${id}.mp4`;
  const filePath = `${dir}${filename}`;

  await RoadcamBackgroundRecorder.start(filePath);

  return {
    id,
    filePath,
    startedAt: Date.now(),
  };
}

export async function stopBackgroundRecording(): Promise<void> {
  if (Platform.OS !== 'android' || !RoadcamBackgroundRecorder) return;
  await RoadcamBackgroundRecorder.stop();
}

