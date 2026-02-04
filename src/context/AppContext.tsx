import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AppSettings, VideoRecord, RecordingStatus } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import {
  listStoredVideos,
  readMetadata,
  writeMetadata,
  copyToRecordingsDir,
  deleteOldestUntilOk,
  shouldCleanBeforeRecord,
  deleteFile,
  saveVideoToGallery,
  type StoredVideoMeta,
} from '../services/storageService';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SETTINGS_KEY = '@roadcam/settings';

interface AppContextValue {
  videos: VideoRecord[];
  settings: AppSettings;
  recordingStatus: RecordingStatus;
  refreshVideos: () => Promise<void>;
  setSettings: (s: Partial<AppSettings>) => void;
  addVideo: (sourceUri: string, durationSeconds: number) => Promise<void>;
  toggleProtected: (id: string) => Promise<void>;
  setProtectedByIds: (ids: string[], protectedVal: boolean) => Promise<void>;
  deleteVideo: (id: string) => Promise<void>;
  exportVideoToGallery: (id: string) => Promise<void>;
  setRecordingStatus: (s: RecordingStatus) => void;
  ensureSpaceAndAddSlot: () => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [settings, setSettingsState] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');

  const loadSettings = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppSettings>;
        setSettingsState((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // keep defaults
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const saveSettings = useCallback(async (next: AppSettings) => {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  }, []);

  const setSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      setSettingsState((prev) => {
        const next = { ...prev, ...partial };
        saveSettings(next);
        return next;
      });
    },
    [saveSettings]
  );

  const refreshVideos = useCallback(async () => {
    const list = await listStoredVideos();
    setVideos(
      list.map((v) => ({
        id: v.id,
        uri: v.uri,
        duration: v.duration,
        createdAt: v.createdAt,
        protected: v.protected,
        filename: v.filename,
      }))
    );
  }, []);

  useEffect(() => {
    refreshVideos();
  }, [refreshVideos]);

  const addVideo = useCallback(
    async (sourceUri: string, durationSeconds: number) => {
      const id = `v_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const filename = `rec_${id}.mp4`;
      const newUri = await copyToRecordingsDir(sourceUri, filename);
      const meta: StoredVideoMeta = {
        id,
        uri: newUri,
        duration: durationSeconds,
        createdAt: Date.now(),
        protected: false,
        filename,
      };
      const list = await readMetadata();
      list.push(meta);
      await writeMetadata(list);
      await refreshVideos();
    },
    [refreshVideos]
  );

  const toggleProtected = useCallback(
    async (id: string) => {
      const list = await readMetadata();
      const idx = list.findIndex((v) => v.id === id);
      if (idx === -1) return;
      list[idx].protected = !list[idx].protected;
      await writeMetadata(list);
      await refreshVideos();
    },
    [refreshVideos]
  );

  const setProtectedByIds = useCallback(
    async (ids: string[], protectedVal: boolean) => {
      const list = await readMetadata();
      const set = new Set(ids);
      for (const v of list) {
        if (set.has(v.id)) v.protected = protectedVal;
      }
      await writeMetadata(list);
      await refreshVideos();
    },
    [refreshVideos]
  );

  const deleteVideo = useCallback(
    async (id: string) => {
      const list = await readMetadata();
      const one = list.find((v) => v.id === id);
      if (!one) return;
      await deleteFile(one.uri);
      const next = list.filter((v) => v.id !== id);
      await writeMetadata(next);
      await refreshVideos();
    },
    [refreshVideos]
  );

  const exportVideoToGallery = useCallback(
    async (id: string) => {
      const list = await readMetadata();
      const one = list.find((v) => v.id === id);
      if (!one) return;
      await saveVideoToGallery(one.uri);
      await deleteVideo(id);
    },
    [deleteVideo]
  );

  const ensureSpaceAndAddSlot = useCallback(async (): Promise<boolean> => {
    const list = await listStoredVideos();
    const { should } = await shouldCleanBeforeRecord(
      list,
      settings.minFreeSpaceMB,
      settings.maxVideoCount,
      settings.maxTotalDurationSeconds
    );
    if (!should) return true;
    const { remaining } = await deleteOldestUntilOk(
      list,
      settings.minFreeSpaceMB,
      settings.maxVideoCount,
      settings.maxTotalDurationSeconds
    );
    setVideos(
      remaining.map((v) => ({
        id: v.id,
        uri: v.uri,
        duration: v.duration,
        createdAt: v.createdAt,
        protected: v.protected,
        filename: v.filename,
      }))
    );
    return true;
  }, [settings.minFreeSpaceMB, settings.maxVideoCount, settings.maxTotalDurationSeconds]);

  const value = useMemo<AppContextValue>(
    () => ({
      videos,
      settings,
      recordingStatus,
      refreshVideos,
      setSettings,
      addVideo,
      toggleProtected,
      setProtectedByIds,
      deleteVideo,
      exportVideoToGallery,
      setRecordingStatus,
      ensureSpaceAndAddSlot,
    }),
    [
      videos,
      settings,
      recordingStatus,
      refreshVideos,
      setSettings,
      addVideo,
      toggleProtected,
      setProtectedByIds,
      deleteVideo,
      exportVideoToGallery,
      ensureSpaceAndAddSlot,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
