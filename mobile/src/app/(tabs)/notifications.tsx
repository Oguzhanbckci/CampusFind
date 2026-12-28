import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationsContext';
import type { NotificationRecord } from '@/types/api.types';

function formatTimestamp(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationsScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { notifications, unreadCount, loading, refreshNotifications, markAsRead, markAllAsRead } =
    useNotifications();
  const [refreshing, setRefreshing] = useState(false);

  const palette = isDark
    ? {
        bg: '#0B1120',
        card: '#131C31',
        unreadCard: '#172554',
        border: '#24304D',
        text: '#F8FAFC',
        muted: '#94A3B8',
        primary: '#3B82F6',
        scoreBg: '#064E3B',
        scoreText: '#6EE7B7',
      }
    : {
        bg: '#F1F5F9',
        card: '#FFFFFF',
        unreadCard: '#EFF6FF',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#475569',
        primary: '#2563EB',
        scoreBg: '#DCFCE7',
        scoreText: '#166534',
      };

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) void refreshNotifications(true);
    }, [isAuthenticated, refreshNotifications])
  );

  async function handleRefresh() {
    setRefreshing(true);
    await refreshNotifications(true);
    setRefreshing(false);
  }

  async function handlePressItem(item: NotificationRecord) {
    if (!item.is_read) await markAsRead(item.id);
    if (item.target_item_id) router.push(`/items/${item.target_item_id}`);
  }

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
        <View style={styles.authGate}>
          <View style={[styles.authGateCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Ionicons name="notifications-outline" size={40} color={palette.primary} />
            <Text style={[styles.authGateTitle, { color: palette.text }]}>
              Bildirimleri görmek için giriş yap
            </Text>
            <Text style={[styles.authGateText, { color: palette.muted }]}>
              İlanlarınla eşleşen kayıtlar ve sahiplik talepleri burada anında görünür.
            </Text>
            <Pressable
              onPress={() => router.push('/auth')}
              style={[styles.primaryButton, { backgroundColor: palette.primary }]}>
              <Text style={styles.primaryButtonText}>Giriş Yap / Kayıt Ol</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} tintColor={palette.primary} />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerTextCol}>
              <Text style={[styles.title, { color: palette.text }]}>Bildirim Merkezi</Text>
              <Text style={[styles.subtitle, { color: palette.muted }]}>
                {unreadCount > 0 ? `${unreadCount} okunmamış bildirim` : 'Tüm bildirimler okundu'}
              </Text>
            </View>
            {unreadCount > 0 && (
              <Pressable
                onPress={() => void markAllAsRead()}
                style={[styles.readAllBtn, { borderColor: palette.primary }]}>
                <Text style={[styles.readAllText, { color: palette.primary }]}>Tümünü Oku</Text>
              </Pressable>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => void handlePressItem(item)}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: item.is_read ? palette.card : palette.unreadCard,
                borderColor: item.is_read ? palette.border : palette.primary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}>
            <View style={styles.cardTopRow}>
              <View style={styles.titleRow}>
                {!item.is_read && <View style={[styles.unreadDot, { backgroundColor: palette.primary }]} />}
                <Text style={[styles.cardTitle, { color: palette.text }]} numberOfLines={1}>
                  {item.title}
                </Text>
              </View>
              {item.percentage != null && (
                <View style={[styles.scoreBadge, { backgroundColor: palette.scoreBg }]}>
                  <Text style={[styles.scoreBadgeText, { color: palette.scoreText }]}>
                    %{item.percentage}
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.cardBody, { color: palette.muted }]}>{item.body}</Text>
            <View style={styles.cardFooter}>
              <Text style={[styles.timeText, { color: palette.muted }]}>
                {formatTimestamp(item.created_at)}
              </Text>
              {item.target_item_id && (
                <Text style={[styles.inspectLink, { color: palette.primary }]}>
                  Eşleşmeyi Gör →
                </Text>
              )}
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={palette.primary} />
            </View>
          ) : (
            <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Ionicons name="sparkles-outline" size={34} color={palette.muted} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>Henüz bildirim yok</Text>
              <Text style={[styles.emptyText, { color: palette.muted }]}>
                %75+ eşleşme, sahiplik talebi veya teslim güncellemesi geldiğinde burada anında görünür.
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  listContent: { padding: 16, paddingBottom: 36 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 },
  headerTextCol: { flex: 1, gap: 2 },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 13 },
  readAllBtn: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  readAllText: { fontSize: 12, fontWeight: '700' },
  separator: { height: 10 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  cardTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  scoreBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  scoreBadgeText: { fontSize: 11, fontWeight: '800' },
  cardBody: { fontSize: 13, lineHeight: 19 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timeText: { fontSize: 11 },
  inspectLink: { fontSize: 12, fontWeight: '700' },
  centerBox: { paddingVertical: 40, alignItems: 'center' },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 24, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  authGate: { flex: 1, padding: 20, justifyContent: 'center' },
  authGateCard: { borderRadius: 18, borderWidth: 1, padding: 24, alignItems: 'center', gap: 12 },
  authGateTitle: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  authGateText: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  primaryButton: { borderRadius: 12, paddingVertical: 13, paddingHorizontal: 20, marginTop: 4 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
