/**
 * 远程直播：作为摄像头推流 / 作为观看端拉流
 */
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLive, RTCView } from '../context/LiveContext';

export default function LiveScreen() {
  const {
    role,
    connectionState,
    localStream,
    remoteStream,
    roomId,
    error,
    startBroadcast,
    startWatch,
    disconnect,
  } = useLive();

  const [watchRoomId, setWatchRoomId] = useState('');

  const onStartBroadcast = async () => {
    const rid = await startBroadcast();
    if (rid) {
      // 可在此复制到剪贴板或生成二维码
      Alert.alert('房间已创建', `房间号：${rid}\n请对方在「观看远程」中输入此房间号并连接。`, [
        { text: '确定' },
      ]);
    }
  };

  const onStartWatch = () => {
    const rid = watchRoomId.trim().toLowerCase();
    if (!rid) {
      Alert.alert('提示', '请输入房间号');
      return;
    }
    startWatch(rid);
  };

  const onDisconnect = () => {
    disconnect();
    setBroadcastStarted(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>远程直播</Text>
        {connectionState !== 'idle' && (
          <Pressable onPress={onDisconnect} style={styles.disconnectBtn}>
            <Text style={styles.disconnectText}>结束</Text>
          </Pressable>
        )}
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {connectionState === 'connecting' && (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#64b5f6" />
          <Text style={styles.hint}>正在连接…</Text>
        </View>
      )}

      {connectionState === 'idle' && !role && (
        <View style={styles.modes}>
          <View style={styles.modeCard}>
            <Text style={styles.modeTitle}>作为摄像头</Text>
            <Text style={styles.modeDesc}>开启直播，让对方输入房间号观看</Text>
            <Pressable onPress={onStartBroadcast} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>开始直播</Text>
            </Pressable>
          </View>
          <View style={styles.modeCard}>
            <Text style={styles.modeTitle}>观看远程</Text>
            <Text style={styles.modeDesc}>输入对方提供的房间号</Text>
            <TextInput
              style={styles.roomInput}
              placeholder="房间号（6 位）"
              placeholderTextColor="#888"
              value={watchRoomId}
              onChangeText={setWatchRoomId}
              autoCapitalize="none"
              maxLength={8}
            />
            <Pressable onPress={onStartWatch} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>连接</Text>
            </Pressable>
          </View>
        </View>
      )}

      {role === 'broadcaster' && (
        <View style={styles.videoArea}>
          <View style={styles.roomIdBar}>
            <Text style={styles.roomIdLabel}>房间号：</Text>
            <Text style={styles.roomIdValue} selectable>{roomId ?? ''}</Text>
          </View>
          {localStream ? (
            <RTCView stream={localStream} style={styles.rtcView} objectFit="cover" />
          ) : (
            <View style={styles.placeholder}><Text style={styles.placeholderText}>等待画面</Text></View>
          )}
          <Text style={styles.hint}>对方在「观看远程」输入房间号即可观看</Text>
        </View>
      )}

      {role === 'viewer' && (
        <View style={styles.videoArea}>
          {remoteStream ? (
            <RTCView stream={remoteStream} style={styles.rtcView} objectFit="cover" />
          ) : connectionState === 'connected' ? (
            <View style={styles.placeholder}>
              <ActivityIndicator size="large" color="#64b5f6" />
              <Text style={styles.placeholderText}>等待远端画面…</Text>
            </View>
          ) : (
            <View style={styles.placeholder}><Text style={styles.placeholderText}>未连接</Text></View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a1a', paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  title: { fontSize: 18, fontWeight: '600', color: '#fff' },
  disconnectBtn: { paddingVertical: 6, paddingHorizontal: 12, backgroundColor: '#c62828', borderRadius: 8 },
  disconnectText: { color: '#fff', fontWeight: '600' },
  errorBox: { marginTop: 12, padding: 12, backgroundColor: '#4a1515', borderRadius: 8 },
  errorText: { color: '#ef9a9a' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  hint: { color: '#888', fontSize: 14, marginTop: 8 },
  modes: { flex: 1, paddingTop: 24, gap: 20 },
  modeCard: {
    backgroundColor: '#252525',
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: '#333',
  },
  modeTitle: { fontSize: 16, fontWeight: '600', color: '#fff', marginBottom: 6 },
  modeDesc: { fontSize: 14, color: '#888', marginBottom: 14 },
  roomInput: {
    borderWidth: 1,
    borderColor: '#444',
    borderRadius: 8,
    padding: 12,
    color: '#fff',
    marginBottom: 12,
    fontSize: 16,
  },
  primaryBtn: {
    backgroundColor: '#64b5f6',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#000', fontWeight: '600' },
  videoArea: { flex: 1, marginTop: 16 },
  roomIdBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    padding: 10,
    backgroundColor: '#252525',
    borderRadius: 8,
  },
  roomIdLabel: { color: '#888', marginRight: 6 },
  roomIdValue: { color: '#64b5f6', fontSize: 18, fontWeight: '600' },
  rtcView: { flex: 1, minHeight: 200, borderRadius: 12, overflow: 'hidden' },
  placeholder: {
    flex: 1,
    minHeight: 200,
    borderRadius: 12,
    backgroundColor: '#252525',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  placeholderText: { color: '#888' },
});
