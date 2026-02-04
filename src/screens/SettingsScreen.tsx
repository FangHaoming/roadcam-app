import { useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { getFreeSpaceBytes } from '../services/storageService';

const VIDEO_QUALITY_OPTIONS = ['2160p', '1080p', '720p', '480p', '4:3'] as const;
type VideoQualityOption = (typeof VIDEO_QUALITY_OPTIONS)[number];

export default function SettingsScreen() {
  const navigation = useNavigation();
  const { settings, setSettings, videos } = useApp();
  const [freeMB, setFreeMB] = useState<number | null>(null);
  const [segInput, setSegInput] = useState(String(settings.segmentDurationSeconds));
  const [countInput, setCountInput] = useState(String(settings.maxVideoCount));
  const [durationInput, setDurationInput] = useState(
    String(Math.floor(settings.maxTotalDurationSeconds / 60))
  );
  const [spaceInput, setSpaceInput] = useState(String(settings.minFreeSpaceMB));
  const [wideAngleInput, setWideAngleInput] = useState(settings.useWideAngle);
  const [videoQualityInput, setVideoQualityInput] =
    useState<VideoQualityOption>(settings.videoQuality);

  useEffect(() => {
    setSegInput(String(settings.segmentDurationSeconds));
    setCountInput(String(settings.maxVideoCount));
    setDurationInput(String(Math.floor(settings.maxTotalDurationSeconds / 60)));
    setSpaceInput(String(settings.minFreeSpaceMB));
    setWideAngleInput(settings.useWideAngle);
    setVideoQualityInput(settings.videoQuality);
  }, [
    settings.segmentDurationSeconds,
    settings.maxVideoCount,
    settings.maxTotalDurationSeconds,
    settings.minFreeSpaceMB,
    settings.useWideAngle,
    settings.videoQuality,
  ]);

  const handleSave = useCallback(() => {
    const seg = parseInt(segInput, 10);
    const count = parseInt(countInput, 10);
    const duration = parseInt(durationInput, 10);
    const space = parseInt(spaceInput, 10);
    if (isNaN(seg) || seg < 10 || seg > 3600) {
      Alert.alert('无效输入', '每段时长需在 10–3600 秒之间');
      return;
    }
    if (isNaN(count) || count < 10 || count > 500) {
      Alert.alert('无效输入', '最大视频数量需在 10–500 之间');
      return;
    }
    if (isNaN(duration) || duration < 60 || duration > 60 * 24 * 7) {
      Alert.alert('无效输入', '最大总时长需在 60–10080 分钟之间');
      return;
    }
    if (isNaN(space) || space < 100 || space > 10000) {
      Alert.alert('无效输入', '最低剩余空间需在 100–10000 MB 之间');
      return;
    }
    setSettings({
      segmentDurationSeconds: seg,
      maxVideoCount: count,
      maxTotalDurationSeconds: duration * 60,
      minFreeSpaceMB: space,
      useWideAngle: wideAngleInput,
      videoQuality: videoQualityInput,
    });
    Alert.alert('已保存', '设置已生效');
  }, [segInput, countInput, durationInput, spaceInput, wideAngleInput, videoQualityInput, setSettings]);

  const handleSaveRef = useRef(handleSave);
  handleSaveRef.current = handleSave;
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => handleSaveRef.current()}
          style={styles.headerSaveBtn}
        >
          <Text style={styles.headerSaveBtnText}>保存</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  const refreshFreeSpace = useCallback(async () => {
    try {
      const bytes = await getFreeSpaceBytes();
      setFreeMB(bytes / (1024 * 1024));
    } catch {
      setFreeMB(null);
    }
  }, []);

  useEffect(() => {
    refreshFreeSpace();
  }, [refreshFreeSpace]);

  const totalDuration = videos.reduce((s, v) => s + v.duration, 0);
  const totalMinutes = Math.floor(totalDuration / 60);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>存储状态</Text>
        <View style={styles.row}>
          <Text style={styles.label}>剩余空间</Text>
          <Text style={styles.value}>
            {freeMB != null ? `${freeMB.toFixed(0)} MB` : '—'}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>当前视频数</Text>
          <Text style={styles.value}>{videos.length} 个</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>当前总时长</Text>
          <Text style={styles.value}>{totalMinutes} 分钟</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>录制设置</Text>
        <View style={styles.row}>
          <Text style={styles.label}>每段时长（秒）</Text>
          <TextInput
            style={styles.input}
            value={segInput}
            keyboardType="number-pad"
            onChangeText={setSegInput}
            placeholder="300"
          />
        </View>
        <Text style={styles.hint}>10–3600 秒，建议 60 秒以上</Text>
        <View style={[styles.row, { alignItems: 'flex-start' }]}>
          <Text style={styles.label}>视频分辨率</Text>
          <View style={styles.qualityOptions}>
            {VIDEO_QUALITY_OPTIONS.map((q) => (
              <TouchableOpacity
                key={q}
                style={[
                  styles.qualityChip,
                  videoQualityInput === q && styles.qualityChipActive,
                ]}
                onPress={() => setVideoQualityInput(q)}
              >
                <Text
                  style={[
                    styles.qualityChipText,
                    videoQualityInput === q && styles.qualityChipTextActive,
                  ]}
                >
                  {q === '2160p' ? '4K' : q}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <Text style={styles.hint}>
          分辨率越高，画质越好但占用空间越大；若设备不支持，会自动选择最高可用档位
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>自动清理阈值</Text>
        <View style={styles.row}>
          <Text style={styles.label}>最大视频数量</Text>
          <TextInput
            style={styles.input}
            value={countInput}
            keyboardType="number-pad"
            onChangeText={setCountInput}
            placeholder="100"
          />
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>最大总时长（分钟）</Text>
          <TextInput
            style={styles.input}
            value={durationInput}
            keyboardType="number-pad"
            onChangeText={setDurationInput}
            placeholder="1440"
          />
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>最低剩余空间（MB）</Text>
          <TextInput
            style={styles.input}
            value={spaceInput}
            keyboardType="number-pad"
            onChangeText={setSpaceInput}
            placeholder="500"
          />
        </View>
        <Text style={styles.hint}>
          当剩余空间低于此值、或视频数/总时长超限时，将自动删除最旧的未保护视频
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>镜头</Text>
        <View style={styles.row}>
          <Text style={styles.label}>广角镜头（超广角）</Text>
          <Switch
            value={wideAngleInput}
            onValueChange={setWideAngleInput}
          />
        </View>
        <Text style={styles.hint}>仅 iOS 支持切换超广角，Android 使用默认后摄</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a1a' },
  content: { padding: 16, paddingBottom: 48 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: '#fff', marginBottom: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  label: { color: '#ccc', fontSize: 15, flex: 1 },
  value: { color: '#fff', fontSize: 15 },
  input: {
    borderWidth: 1,
    borderColor: '#444',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#fff',
    minWidth: 80,
    textAlign: 'right',
  },
  hint: { color: '#666', fontSize: 12, marginTop: 4 },
  headerSaveBtn: { marginRight: 16, paddingVertical: 8, paddingHorizontal: 4 },
  headerSaveBtnText: { color: '#64b5f6', fontSize: 16, fontWeight: '600' },
  qualityOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
    maxWidth: 220,
  },
  qualityChip: {
    borderWidth: 1,
    borderColor: '#555',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 4,
    backgroundColor: '#222',
  },
  qualityChipActive: {
    borderColor: '#64b5f6',
    backgroundColor: '#1e3a5f',
  },
  qualityChipText: {
    color: '#ccc',
    fontSize: 13,
  },
  qualityChipTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
});
