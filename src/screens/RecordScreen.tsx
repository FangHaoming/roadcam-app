import { useIsFocused } from '@react-navigation/native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Brightness from 'expo-brightness';
import React, { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useApp } from '../context/AppContext';
import { startBackgroundRecording, stopBackgroundRecording, type BackgroundRecordingHandle } from '../native/backgroundRecorder';

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export default function RecordScreen() {
  const isFocused = useIsFocused();
  const cameraRef = useRef<CameraView>(null);
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [micPerm, requestMicPerm] = useMicrophonePermissions();
  const { settings, recordingStatus, setRecordingStatus, addVideo, ensureSpaceAndAddSlot } = useApp();

  const [segmentElapsed, setSegmentElapsed] = useState(0);
  const segmentTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const segmentElapsedRef = useRef(0);
  const recordPromiseRef = useRef<Promise<{ uri: string } | undefined> | null>(null);
  const recordingStatusRef = useRef(recordingStatus);
  const segmentDurationSecRef = useRef(settings.segmentDurationSeconds);
  const originalBrightnessRef = useRef<number | null>(null);
  recordingStatusRef.current = recordingStatus;
  segmentDurationSecRef.current = settings.segmentDurationSeconds;
  segmentElapsedRef.current = segmentElapsed;

  const segmentDurationSec = settings.segmentDurationSeconds;
  const useWideAngle = settings.useWideAngle;

  const [zoom, setZoom] = useState(0);
  const zoomRef = useRef(0);
  zoomRef.current = zoom;

  // Android 后台锁屏录制
  const [bgHandle, setBgHandle] = useState<BackgroundRecordingHandle | null>(null);

  /** 防误触：长按停止录制的进度 0–1 */
  const [stopHoldProgress, setStopHoldProgress] = useState(0);
  const stopHoldTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .onChange((e: { scale: number; scaleChange?: number }) => {
          const scaleChange = e.scaleChange ?? e.scale;
          setZoom((prev) => {
            const base = prev > 0 ? prev : 0.01;
            const next = base * scaleChange;
            return Math.max(0, Math.min(1, next));
          });
        }),
    []
  );

  const stopSegmentTimer = useCallback(() => {
    if (segmentTimerRef.current) {
      clearInterval(segmentTimerRef.current);
      segmentTimerRef.current = null;
    }
    setSegmentElapsed(0);
  }, []);

  const startNextSegment = useCallback(async () => {
    if (!cameraRef.current || recordingStatusRef.current !== 'recording') return;
    const ok = await ensureSpaceAndAddSlot();
    if (!ok) {
      Alert.alert('存储不足', '无法继续录制，请清理空间或调整设置');
      setRecordingStatus('idle');
      return;
    }
    const maxDuration = Math.max(1, segmentDurationSecRef.current);
    setSegmentElapsed(0);
    try {
      recordPromiseRef.current = cameraRef.current.recordAsync({
        maxDuration,
      });
      const result = await recordPromiseRef.current;
      recordPromiseRef.current = null;
      if (result?.uri && recordingStatusRef.current === 'recording') {
        await addVideo(result.uri, maxDuration);
      }
      if (recordingStatusRef.current === 'recording') {
        startNextSegment();
      }
    } catch (e) {
      console.warn('recordAsync error', e);
    }
  }, [addVideo, ensureSpaceAndAddSlot, setRecordingStatus]);

  const STOP_HOLD_DURATION_MS = 1500;
  const STOP_HOLD_INTERVAL_MS = 50;

  const clearStopHoldTimer = useCallback(() => {
    if (stopHoldTimerRef.current) {
      clearInterval(stopHoldTimerRef.current);
      stopHoldTimerRef.current = null;
    }
    setStopHoldProgress(0);
  }, []);

  useEffect(() => {
    if (recordingStatus !== 'recording') {
      stopSegmentTimer();
      clearStopHoldTimer();
      return;
    }
    segmentTimerRef.current = setInterval(() => {
      setSegmentElapsed((s) => {
        const next = s + 1;
        segmentElapsedRef.current = next;
        return next;
      });
    }, 1000);
    return () => stopSegmentTimer();
  }, [recordingStatus, stopSegmentTimer, clearStopHoldTimer]);

  // 前台分段录制时保持屏幕常亮，并将亮度调到极低，模拟“熄屏录制”
  useEffect(() => {
    let cancelled = false;
    const tag = 'roadcam-recording';

    const manageKeepAwakeAndBrightness = async () => {
      try {
        if (recordingStatus === 'recording') {
          await activateKeepAwakeAsync(tag);
          try {
            if ((Brightness as any).requestPermissionsAsync) {
              const { status } = await Brightness.requestPermissionsAsync();
              if (status !== 'granted') return;
            }
            if (originalBrightnessRef.current == null) {
              const current = await Brightness.getSystemBrightnessAsync();
              if (cancelled) return;
              originalBrightnessRef.current = current;
            }
            // 将亮度调到接近最暗，避免刺眼并节省电量
            await Brightness.setSystemBrightnessAsync(0.02);
          } catch (e) {
            console.warn('brightness control error', e);
          }
        } else {
          await deactivateKeepAwake(tag);
          if (originalBrightnessRef.current != null) {
            try {
              await Brightness.setSystemBrightnessAsync(originalBrightnessRef.current);
            } catch (e) {
              console.warn('restore brightness error', e);
            }
          }
        }
      } catch (e) {
        console.warn('keep-awake error', e);
      }
    };

    manageKeepAwakeAndBrightness();

    return () => {
      cancelled = true;
    };
  }, [recordingStatus]);

  // 组件卸载时兜底恢复亮度与常亮状态
  useEffect(() => {
    const tag = 'roadcam-recording';
    return () => {
      (async () => {
        try {
          await deactivateKeepAwake(tag);
        } catch {
          // ignore
        }
        if (originalBrightnessRef.current != null) {
          try {
            await Brightness.setSystemBrightnessAsync(originalBrightnessRef.current);
          } catch {
            // ignore
          }
        }
      })();
    };
  }, []);

  const handleStart = useCallback(async () => {
    try {
      const ok = await ensureSpaceAndAddSlot();
      if (!ok) {
        Alert.alert('存储不足', '请清理空间或调整设置中的存储阈值');
        return;
      }
      setRecordingStatus('recording');
      setSegmentElapsed(0);
      // 给相机更多时间准备好（expo-camera 在 iOS 上可能需要较长时间）
      setTimeout(() => startNextSegment(), 800);
    } catch (e) {
      console.error('开始录制失败', e);
      Alert.alert('录制失败', `无法开始录制：${e instanceof Error ? e.message : String(e)}`);
    }
  }, [ensureSpaceAndAddSlot, setRecordingStatus, startNextSegment]);

  const handleStop = useCallback(async () => {
    clearStopHoldTimer();
    if (cameraRef.current && recordPromiseRef.current) {
      try {
        cameraRef.current.stopRecording();
        const result = await recordPromiseRef.current;
        recordPromiseRef.current = null;
        const duration = Math.max(1, segmentElapsedRef.current);
        if (result?.uri) {
          await addVideo(result.uri, duration);
        }
      } catch (e) {
        console.warn('stopRecording error', e);
      }
    }
    stopSegmentTimer();
    setRecordingStatus('idle');
    setSegmentElapsed(0);
  }, [addVideo, stopSegmentTimer, setRecordingStatus, clearStopHoldTimer]);

  const handleStopPressIn = useCallback(() => {
    clearStopHoldTimer();
    let elapsed = 0;
    stopHoldTimerRef.current = setInterval(() => {
      elapsed += STOP_HOLD_INTERVAL_MS;
      const p = Math.min(1, elapsed / STOP_HOLD_DURATION_MS);
      setStopHoldProgress(p);
      if (p >= 1) {
        clearStopHoldTimer();
        handleStop();
      }
    }, STOP_HOLD_INTERVAL_MS);
  }, [clearStopHoldTimer, handleStop]);

  const handleStopPressOut = useCallback(() => {
    clearStopHoldTimer();
  }, [clearStopHoldTimer]);

  // Android 后台录制控制（锁屏后继续录制）
  const handleStartBackground = useCallback(async () => {
    if (Platform.OS !== 'android') return;
    if (bgHandle) {
      Alert.alert('提示', '后台录制已在进行中');
      return;
    }
    try {
      const handle = await startBackgroundRecording();
      if (!handle) {
        Alert.alert('后台录制不可用', '当前设备或构建不支持后台录制模块');
        return;
      }
      setBgHandle(handle);
      Alert.alert('后台录制已开始', '你可以按电源键锁屏，录制会在后台继续进行。');
    } catch (e) {
      console.error('start background recording failed', e);
      Alert.alert('后台录制失败', e instanceof Error ? e.message : String(e));
    }
  }, [bgHandle]);

  const handleStopBackground = useCallback(async () => {
    if (!bgHandle) return;
    try {
      await stopBackgroundRecording();
      const durationSec = Math.max(1, Math.floor((Date.now() - bgHandle.startedAt) / 1000));
      // 将后台录制的视频纳入现有存储体系
      await addVideo(bgHandle.filePath, durationSec);
      setBgHandle(null);
      Alert.alert('后台录制已停止', '视频已保存到应用内列表。');
    } catch (e) {
      console.error('stop background recording failed', e);
      Alert.alert('停止失败', e instanceof Error ? e.message : String(e));
    }
  }, [addVideo, bgHandle]);

  if (!camPerm) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }
  if (!camPerm.granted) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>需要相机权限以录制视频</Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestCamPerm}>
          <Text style={styles.permBtnText}>授权相机</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (!micPerm?.granted) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>需要麦克风权限以录制声音</Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestMicPerm}>
          <Text style={styles.permBtnText}>授权麦克风</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <GestureDetector gesture={pinchGesture}>
        <View style={styles.gestureWrap}>
          <View style={styles.cameraWrap}>
            <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing="back"
          mode="video"
          zoom={zoom}
          active={isFocused || recordingStatus === 'recording'}
          mute={false}
          {...(Platform.OS === 'ios' && useWideAngle
            ? { selectedLens: 'builtInUltraWideCamera' as const }
            : {})}
        />
          </View>
          <View style={styles.overlay}>
            {recordingStatus === 'recording' && (
              <View style={styles.timerBar} pointerEvents="none">
                <Text style={styles.timerText}>
                  {formatTime(segmentElapsed)} / {formatTime(segmentDurationSec)}
                </Text>
              </View>
            )}
            <View style={styles.controlsBottom}>
              {/* 前台分段录制按钮（仅在未进行后台录制时可用） */}
              {!bgHandle && recordingStatus === 'idle' && (
                <TouchableOpacity style={styles.recordBtn} onPress={handleStart}>
                  <Text style={styles.recordBtnText}>开始</Text>
                </TouchableOpacity>
              )}
              {!bgHandle && recordingStatus === 'recording' && (
                <Pressable
                  style={({ pressed }: { pressed: boolean }) => [
                    styles.stopBtn,
                    pressed && styles.stopBtnPressed,
                  ]}
                  onPressIn={handleStopPressIn}
                  onPressOut={handleStopPressOut}
                >
                  <View style={styles.stopBtnInner}>
                    <View
                      style={[
                        styles.stopBtnProgress,
                        { width: `${Math.round(stopHoldProgress * 100)}%` },
                      ]}
                    />
                    <Text style={styles.controlBtnText}>
                      {stopHoldProgress > 0
                        ? `松开取消 ${Math.round(
                            ((1 - stopHoldProgress) * STOP_HOLD_DURATION_MS) / 1000
                          )}s`
                        : '长按 1.5 秒停止'}
                    </Text>
                  </View>
                </Pressable>
              )}

              {/* Android 专用：后台锁屏录制按钮 */}
              {Platform.OS === 'android' && (
                <TouchableOpacity
                  style={[styles.bgRecordBtn, bgHandle && styles.bgRecordBtnActive]}
                  onPress={bgHandle ? handleStopBackground : handleStartBackground}
                >
                  <Text style={styles.bgRecordBtnText}>
                    {bgHandle ? '停止后台录制' : '后台锁屏录制'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  gestureWrap: { flex: 1 },
  cameraWrap: { flex: 1 },
  camera: { flex: 1, width: '100%' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    paddingBottom: 48,
  },
  timerBar: {
    position: 'absolute',
    top: 48,
    left: 0,
    right: 0,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    alignSelf: 'center',
    borderRadius: 8,
  },
  timerText: { color: '#fff', fontSize: 14 },
  controlsBottom: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
  },
  recordBtn: {
    backgroundColor: '#e53935',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 32,
  },
  recordBtnText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  pauseBtn: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 24,
  },
  stopBtn: {
    backgroundColor: '#1a1a1a',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 24,
    minWidth: 160,
    alignItems: 'center',
    overflow: 'hidden',
  },
  stopBtnPressed: {
    backgroundColor: '#333',
  },
  stopBtnInner: {
    alignSelf: 'stretch',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 24,
  },
  stopBtnProgress: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(229, 57, 53, 0.5)',
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
  },
  controlBtnText: { color: '#fff', fontSize: 16, zIndex: 1 },
  bgRecordBtn: {
    marginLeft: 16,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#64b5f6',
    backgroundColor: 'rgba(100, 181, 246, 0.1)',
  },
  bgRecordBtnActive: {
    borderColor: '#ffb300',
    backgroundColor: 'rgba(255, 179, 0, 0.15)',
  },
  bgRecordBtnText: {
    color: '#64b5f6',
    fontSize: 14,
  },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  message: { textAlign: 'center', marginBottom: 16, fontSize: 16 },
  permBtn: { backgroundColor: '#1976d2', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 8 },
  permBtnText: { color: '#fff', fontSize: 16 },
});
