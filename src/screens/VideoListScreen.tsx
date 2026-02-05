import { Video, ResizeMode } from 'expo-av';
import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Alert,
  RefreshControl,
} from 'react-native';
import { useApp } from '../context/AppContext';
import type { VideoRecord } from '../types';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
function formatDate(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
function VideoItem({
  item,
  selected,
  onToggleSelect,
  onToggleProtected,
  onExport,
  onDelete,
  isSelectionMode,
}: {
  item: VideoRecord;
  selected: boolean;
  onToggleSelect: () => void;
  onToggleProtected: () => void;
  onExport: () => void;
  onDelete: () => void;
  isSelectionMode: boolean;
}) {
  return (
    <View style={styles.item}>
      <TouchableOpacity
        style={styles.itemInner}
        onLongPress={isSelectionMode ? undefined : onToggleProtected}
        onPress={isSelectionMode ? onToggleSelect : undefined}
        activeOpacity={0.8}
      >
        <Video
          source={{ uri: item.uri }}
          style={styles.thumbnail}
          useNativeControls
          resizeMode={ResizeMode.CONTAIN}
          shouldPlay={false}
          isLooping={false}
        />
        <View style={styles.itemInfo}>
          <View style={styles.itemTimeBlock}>
            <Text style={styles.itemDate}>开始 {formatDate(item.createdAt)}</Text>
            <Text style={styles.itemDate}>结束 {formatDate(item.createdAt + item.duration * 1000)}</Text>
            <Text style={styles.itemDuration}>时长 {formatDuration(item.duration)}</Text>
          </View>
          {item.protected && (
            <View style={styles.protectedBadge}>
              <Text style={styles.protectedText}>已保护</Text>
            </View>
          )}
          {!isSelectionMode && (
            <View style={styles.itemActions}>
              <TouchableOpacity style={styles.exportBtn} onPress={onExport}>
                <Text style={styles.exportText}>存到相册</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteBtn} onPress={onDelete}>
                <Text style={styles.deleteText}>删除</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
        {isSelectionMode && (
          <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
            <Text style={styles.checkboxText}>{selected ? '✓' : ''}</Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

type SortOrder = 'asc' | 'desc';

export default function VideoListScreen() {
  const { videos, refreshVideos, setProtectedByIds, toggleProtected, exportVideoToGallery, deleteVideo } = useApp();
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  const sortedVideos = useMemo(() => {
    return [...videos].sort((a, b) =>
      sortOrder === 'asc' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt
    );
  }, [videos, sortOrder]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshVideos();
    setRefreshing(false);
  }, [refreshVideos]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const markSelectedProtected = useCallback(async () => {
    if (selectedIds.size === 0) return;
    await setProtectedByIds([...selectedIds], true);
    setSelectedIds(new Set());
    setSelectionMode(false);
  }, [selectedIds, setProtectedByIds]);

  const deleteSelected = useCallback(async () => {
    if (selectedIds.size === 0) return;
    const ids = [...selectedIds];
    for (const id of ids) {
      await deleteVideo(id);
    }
    setSelectedIds(new Set());
    setSelectionMode(false);
  }, [selectedIds, deleteVideo]);

  const exportSelected = useCallback(async () => {
    if (selectedIds.size === 0) return;
    const ids = [...selectedIds];
    for (const id of ids) {
      await exportVideoToGallery(id);
    }
    setSelectedIds(new Set());
    setSelectionMode(false);
  }, [selectedIds, exportVideoToGallery]);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const handleExport = useCallback(
    (item: VideoRecord) => {
      Alert.alert('保存到相册', '将此视频移到系统相册并从应用中删除？', [
        { text: '取消', style: 'cancel' },
        {
          text: '确定',
          style: 'destructive',
          onPress: () => {
            exportVideoToGallery(item.id);
          },
        },
      ]);
    },
    [exportVideoToGallery]
  );

  const handleDelete = useCallback(
    (item: VideoRecord) => {
      Alert.alert('删除视频', `确定要删除该视频吗？此操作不可恢复。`, [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () => deleteVideo(item.id),
        },
      ]);
    },
    [deleteVideo]
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    Alert.alert(
      '批量删除',
      `确定要删除选中的 ${selectedIds.size} 个视频吗？此操作不可恢复。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: deleteSelected,
        },
      ]
    );
  }, [selectedIds.size, deleteSelected]);

  const handleExportSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    Alert.alert(
      '保存到相册',
      `将选中的 ${selectedIds.size} 个视频保存到系统相册并从应用中删除？`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '确定',
          onPress: exportSelected,
        },
      ]
    );
  }, [selectedIds.size, exportSelected]);

  const handleToggleProtected = useCallback(
    (item: VideoRecord) => {
      if (selectionMode) {
        toggleSelect(item.id);
      } else {
        toggleProtected(item.id);
      }
    },
    [selectionMode, toggleSelect, toggleProtected]
  );

  const renderItem = useCallback(
    ({ item }: { item: VideoRecord }) => (
      <VideoItem
        item={item}
        selected={selectedIds.has(item.id)}
        onToggleSelect={() => toggleSelect(item.id)}
        onToggleProtected={() => handleToggleProtected(item)}
        onExport={() => handleExport(item)}
        onDelete={() => handleDelete(item)}
        isSelectionMode={selectionMode}
      />
    ),
    [selectedIds, selectionMode, toggleSelect, handleToggleProtected, handleExport, handleDelete]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>录制列表</Text>
        {!selectionMode ? (
          <View style={styles.headerRow}>
            <TouchableOpacity
              onPress={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
              style={styles.headerBtn}
            >
              <Text style={styles.headerBtnText}>
                {sortOrder === 'asc' ? '↑ 正序' : '↓ 倒序'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setSelectionMode(true)} style={styles.headerBtn}>
              <Text style={styles.headerBtnText}>管理</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={exitSelectionMode} style={styles.headerBtn}>
              <Text style={styles.headerBtnText}>取消</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={markSelectedProtected}
              disabled={selectedIds.size === 0}
              style={[styles.headerBtn, selectedIds.size === 0 && styles.headerBtnDisabled]}
            >
              <Text style={styles.headerBtnText}>保护</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleExportSelected}
              disabled={selectedIds.size === 0}
              style={[styles.headerBtn, selectedIds.size === 0 && styles.headerBtnDisabled]}
            >
              <Text style={styles.headerBtnText}>保存到相册</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleDeleteSelected}
              disabled={selectedIds.size === 0}
              style={[styles.headerBtn, styles.headerBtnDanger, selectedIds.size === 0 && styles.headerBtnDisabled]}
            >
              <Text style={styles.headerBtnDangerText}>删除</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
      <FlatList
        data={sortedVideos}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>暂无录制视频</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  title: { fontSize: 18, fontWeight: '600', color: '#fff' },
  headerRow: { flexDirection: 'row', gap: 8 },
  headerBtn: { paddingVertical: 8, paddingHorizontal: 12 },
  headerBtnDisabled: { opacity: 0.5 },
  headerBtnText: { color: '#64b5f6', fontSize: 14 },
  list: { padding: 8, paddingBottom: 24 },
  item: { marginBottom: 12 },
  itemInner: { position: 'relative', borderRadius: 8, overflow: 'hidden', backgroundColor: '#222' },
  thumbnail: { width: '100%', height: 200, backgroundColor: '#000' },
  itemInfo: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemTimeBlock: { flex: 1 },
  itemDate: { color: '#ccc', fontSize: 14 },
  itemDuration: { color: '#999', fontSize: 14 },
  protectedBadge: { marginLeft: 'auto', backgroundColor: '#2e7d32', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  protectedText: { color: '#fff', fontSize: 12 },
  itemActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' },
  exportBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#64b5f6',
  },
  exportText: { color: '#64b5f6', fontSize: 12 },
  deleteBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#e57373',
  },
  deleteText: { color: '#e57373', fontSize: 12 },
  headerBtnDanger: {},
  headerBtnDangerText: { color: '#e57373', fontSize: 14 },
  checkbox: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#fff',
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxSelected: { backgroundColor: '#1976d2', borderColor: '#1976d2' },
  checkboxText: { color: '#fff', fontSize: 16 },
  empty: { padding: 48, alignItems: 'center' },
  emptyText: { color: '#666', fontSize: 16 },
});
