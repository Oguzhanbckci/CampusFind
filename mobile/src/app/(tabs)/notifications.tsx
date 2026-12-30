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

import { getAppPalette, getCardShadow } from '@/constants/ui-theme';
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
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { notifications, unreadCount, loading, refreshNotifications, markAsRead, markAllAsRead } =
    useNotifications();
  const [refreshing, setRefreshing] = useState(false);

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
          <View
            style={[
              styles.authGateCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              cardShadow,
            ]}>
            <View style={[styles.gateIconCircle, { backgroundColor: palette.primarySoft }]}>
              <Ionicons name="notifications-outline" size={32} color={palette.primary} />
            </View>
            <Text style={[styles.authGateTitle, { color: palette.text }]}>
              Akıllı Bildirimler İçin Giriş Yap
            </Text>
            <Text style={[styles.authGateText, { color: palette.muted }]}>
              İlanlarınla eşleşen kayıtlar, doğrulama talepleri ve teslim güncellemeleri burada anında görünür.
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
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={palette.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerTextCol}>
              <Text style={[styles.title, { color: palette.text }]}>Bildirimler</Text>
              <Text style={[styles.subtitle, { color: palette.muted }]}>
                {unreadCount > 0 ? `${unreadCount} yeni eşleşme / güncelleme` : 'Tüm bildirimler güncel'}
              </Text>
            </View>
            {unreadCount > 0 && (
              <Pressable
                onPress={() => void markAllAsRead()}
                style={[styles.readAllBtn, { backgroundColor: palette.primarySoft }]}>
                <Ionicons name="checkmark-done" size={14} color={palette.primary} />
                <Text style={[styles.readAllText, { color: palette.primary }]}>Tümünü Oku</Text>
              </Pressable>
            )}
          </View>
        }
        renderItem={({ item }) => {
          const isMatch = item.percentage != null;
          return (
            <Pressable
              onPress={() => void handlePressItem(item)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: item.is_read ? palette.card : palette.primarySoft,
                  borderColor: item.is_read ? palette.border : palette.primary,
                  opacity: pressed ? 0.88 : 1,
                },
                cardShadow,
              ]}>
              <View
                style={[
                  styles.leadingIcon,
                  {
                    backgroundColor: isMatch ? palette.emeraldSoft : palette.chipBg,
                  },
                ]}>
                <Ionicons
                  name={isMatch ? 'sparkles' : 'shield-checkmark-outline'}
                  size={19}
                  color={isMatch ? palette.emerald : palette.primary}
                />
              </View>

              <View style={styles.bodyCol}>
                <View style={styles.cardTopRow}>
                  <View style={styles.titleRow}>
                    {!item.is_read && (
                      <View style={[styles.unreadDot, { backgroundColor: palette.primary }]} />
                    )}
                    <Text style={[styles.cardTitle, { color: palette.text }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                  </View>
                  {item.percentage != null && (
                    <View style={[styles.scoreBadge, { backgroundColor: palette.emeraldSoft }]}>
                      <Text style={[styles.scoreBadgeText, { color: palette.emerald }]}>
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
                      Detayı Aç →
                    </Text>
                  )}
                </View>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={palette.primary} />
            </View>
          ) : (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: palette.card, borderColor: palette.border },
                cardShadow,
              ]}>
              <View style={[styles.gateIconCircle, { backgroundColor: palette.primarySoft }]}>
                <Ionicons name="sparkles-outline" size={28} color={palette.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>Henüz bildirim yok</Text>
              <Text style={[styles.emptyText, { color: palette.muted }]}>
                %75+ eşleşme yakalandığında, sahiplik talebi geldiğinde veya teslim tamamlandığında burada anında görünür.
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 15,
  },
  headerTextCol: { flex: 1, gap: 2 },
  title: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  subtitle: { fontSize: 12.5, fontWeight: '500' },
  readAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  readAllText: { fontSize: 12, fontWeight: '800' },
  separator: { height: 11 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  leadingIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  bodyCol: { flex: 1, gap: 6 },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  cardTitle: { fontSize: 14.5, fontWeight: '800', flex: 1 },
  scoreBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  scoreBadgeText: { fontSize: 11, fontWeight: '800' },
  cardBody: { fontSize: 13, lineHeight: 18 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timeText: { fontSize: 11, fontWeight: '600' },
  inspectLink: { fontSize: 12, fontWeight: '800' },
  centerBox: { paddingVertical: 40, alignItems: 'center' },
  emptyCard: { borderRadius: 22, borderWidth: 1, padding: 26, alignItems: 'center', gap: 9 },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  authGate: { flex: 1, padding: 20, justifyContent: 'center' },
  authGateCard: { borderRadius: 22, borderWidth: 1, padding: 26, alignItems: 'center', gap: 11 },
  gateIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  authGateTitle: { fontSize: 19, fontWeight: '800', textAlign: 'center' },
  authGateText: { fontSize: 13.5, lineHeight: 20, textAlign: 'center' },
  primaryButton: { borderRadius: 13, paddingVertical: 13, paddingHorizontal: 22, marginTop: 4 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
