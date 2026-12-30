import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

import {
  getAppPalette,
  getCardShadow,
  KASTAMONU_UNI_LOGO,
} from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';
import { fetchMyClaims } from '@/services/api';
import type { ClaimRecord } from '@/types/api.types';

type InboxFilter = 'ALL' | 'OPEN' | 'PENDING' | 'RESOLVED';

const AVATAR_TINTS = [
  { bg: '#DBEAFE', text: '#1D4ED8' },
  { bg: '#FCE7F3', text: '#BE185D' },
  { bg: '#DCFCE7', text: '#15803D' },
  { bg: '#FEF3C7', text: '#B45309' },
  { bg: '#EDE9FE', text: '#6D28D9' },
];

function getInitials(name?: string | null): string {
  if (!name) return 'KU';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarTint(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TINTS[Math.abs(hash) % AVATAR_TINTS.length];
}

function formatInboxTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);

  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
}

export default function MessagesInboxScreen() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();
  const { session, profile } = useAuth();

  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [filter, setFilter] = useState<InboxFilter>('ALL');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadInbox = useCallback(
    async (isRefresh = false) => {
      if (!session?.access_token) {
        setClaims([]);
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        setClaims(await fetchMyClaims(session.access_token));
      } catch {
        // Baglanti hatasinda mevcut sohbetleri koru
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [session?.access_token]
  );

  useFocusEffect(
    useCallback(() => {
      void loadInbox(false);
    }, [loadInbox])
  );

  const filteredClaims = claims.filter((claim) => {
    if (filter === 'OPEN' && !(claim.status === 'APPROVED' && !claim.is_resolved)) {
      return false;
    }
    if (filter === 'PENDING' && claim.status !== 'PENDING') {
      return false;
    }
    if (filter === 'RESOLVED' && !claim.is_resolved) {
      return false;
    }

    if (query.trim()) {
      const isMeClaimer = claim.claimer_id === profile?.id;
      const counterpartName =
        (isMeClaimer ? claim.finder?.full_name : claim.claimer?.full_name) ?? '';
      const productName = claim.found_item?.title ?? claim.lost_item?.title ?? '';
      const haystack = `${counterpartName} ${productName} ${claim.last_message ?? ''}`.toLowerCase();
      if (!haystack.includes(query.trim().toLowerCase())) {
        return false;
      }
    }
    return true;
  });

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <FlatList
        data={filteredClaims}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadInbox(true)}
            tintColor={palette.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            {/* Sohbet Arama Cubugu */}
            <View
              style={[
                styles.searchBar,
                { backgroundColor: palette.card, borderColor: palette.border },
                cardShadow,
              ]}>
              <Ionicons name="search" size={18} color={palette.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Kişi veya ürün ara (ör. Ali, kulaklık)..."
                placeholderTextColor={palette.muted}
                style={[styles.searchInput, { color: palette.text }]}
              />
              {query.length > 0 && (
                <Pressable onPress={() => setQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={palette.muted} />
                </Pressable>
              )}
            </View>

            {/* Durum Filtre Haplari */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}>
              {(
                [
                  { key: 'ALL', label: `Tümü (${claims.length})` },
                  {
                    key: 'OPEN',
                    label: `Aktif Sohbet (${claims.filter((c) => c.status === 'APPROVED' && !c.is_resolved).length})`,
                  },
                  {
                    key: 'PENDING',
                    label: `Onay Bekleyen (${claims.filter((c) => c.status === 'PENDING').length})`,
                  },
                  {
                    key: 'RESOLVED',
                    label: `Teslim Edilen (${claims.filter((c) => c.is_resolved).length})`,
                  },
                ] as const
              ).map((f) => {
                const active = filter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => setFilter(f.key)}
                    style={[
                      styles.filterPill,
                      {
                        backgroundColor: active ? palette.primary : palette.card,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.filterPillText,
                        { color: active ? '#FFFFFF' : palette.text },
                      ]}>
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        }
        renderItem={({ item: claim }) => {
          const isMeClaimer = claim.claimer_id === profile?.id;
          const counterpart = isMeClaimer ? claim.finder : claim.claimer;
          const counterpartFull = counterpart?.full_name?.trim() || 'Kampüs Öğrencisi';
          const counterpartShort = counterpartFull.replace(/\s*\(Demo\)\s*/i, '').trim();
          const productTitle =
            claim.found_item?.title || claim.lost_item?.title || 'Kayıp Eşya';
          const itemPhoto = claim.found_item?.photo_url || claim.lost_item?.photo_url || null;
          const tint = getAvatarTint(counterpart?.id ?? claim.id);

          // Kullanicinin istedigi baslik formati: "Ali - Mavi Casio Saat"
          const threadHeading = `${counterpartShort} — ${productTitle}`;

          let previewText = '';
          let statusDotColor = '#10B981';
          let needsFinderApproval = false;

          if (claim.last_message) {
            const prefix = claim.last_message_sender_id === profile?.id ? 'Sen: ' : '';
            previewText = `${prefix}${claim.last_message}`;
          } else if (claim.is_resolved) {
            previewText = 'Teslim kodu doğrulandı · Eşya teslim edildi';
          } else if (claim.status === 'APPROVED') {
            previewText = 'Sohbet açık · Mesaj yazmak için dokun';
          } else if (claim.status === 'PENDING') {
            needsFinderApproval = !isMeClaimer;
            previewText = needsFinderApproval
              ? `Doğrulama yanıtı: “${claim.verification_answer || 'Onay bekliyor'}”`
              : 'Doğrulama talebin karşı tarafın onayını bekliyor';
          } else {
            previewText = 'Doğrulama talebi reddedildi';
          }

          if (claim.is_resolved) statusDotColor = '#3B82F6';
          else if (claim.status === 'APPROVED') statusDotColor = '#10B981';
          else if (claim.status === 'PENDING') statusDotColor = '#F59E0B';
          else statusDotColor = '#EF4444';

          const displayTime = formatInboxTime(
            claim.last_message_at ?? claim.resolved_at ?? claim.created_at
          );

          return (
            <Pressable
              onPress={() => router.push(`/claims/${claim.id}`)}
              style={({ pressed }) => [
                styles.threadRow,
                {
                  backgroundColor: needsFinderApproval ? palette.amberSoft : palette.card,
                  borderColor: needsFinderApproval ? palette.amber : palette.border,
                  opacity: pressed ? 0.9 : 1,
                },
                cardShadow,
              ]}>
              {/* Sol Karsi Kisi Avatari + Durum Noktasi */}
              <View style={styles.avatarWrap}>
                {counterpart?.avatar_url ? (
                  <Image
                    source={{ uri: counterpart.avatar_url }}
                    style={styles.avatarImg}
                    contentFit="cover"
                  />
                ) : (
                  <View style={[styles.avatarCircle, { backgroundColor: tint.bg }]}>
                    <Text style={[styles.avatarInitials, { color: tint.text }]}>
                      {getInitials(counterpartShort)}
                    </Text>
                  </View>
                )}
                <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
              </View>

              {/* Orta Baslik ("Ali — Mavi Casio Saat") ve Son Mesaj Satiri */}
              <View style={styles.threadBody}>
                <View style={styles.topLine}>
                  <View style={styles.headingRow}>
                    <Text style={[styles.threadTitle, { color: palette.text }]} numberOfLines={1}>
                      {threadHeading}
                    </Text>
                    {counterpart?.is_campus_verified && (
                      <Image
                        source={KASTAMONU_UNI_LOGO}
                        style={styles.miniKuLogo}
                        contentFit="contain"
                      />
                    )}
                  </View>
                  <Text style={[styles.timeText, { color: palette.muted }]}>{displayTime}</Text>
                </View>

                <View style={styles.bottomLine}>
                  <Text
                    style={[
                      styles.previewText,
                      {
                        color: needsFinderApproval ? palette.amber : palette.muted,
                        fontWeight: claim.last_message || needsFinderApproval ? '600' : '500',
                      },
                    ]}
                    numberOfLines={1}>
                    {previewText}
                  </Text>

                  {needsFinderApproval ? (
                    <View style={[styles.actionChip, { backgroundColor: palette.amber }]}>
                      <Text style={styles.actionChipText}>Onayla</Text>
                    </View>
                  ) : (claim.message_count ?? 0) > 0 ? (
                    <View style={[styles.msgCountPill, { backgroundColor: palette.primarySoft }]}>
                      <Text style={[styles.msgCountText, { color: palette.primary }]}>
                        {claim.message_count}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* Sag Urun Kucuk Resmi (varsa) */}
              {itemPhoto && (
                <Image
                  source={{ uri: itemPhoto }}
                  style={styles.productThumb}
                  contentFit="cover"
                />
              )}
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
              <View style={[styles.emptyIconWrap, { backgroundColor: palette.primarySoft }]}>
                <Ionicons name="chatbubbles-outline" size={30} color={palette.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                Mesaj kutun henüz boş
              </Text>
              <Text style={[styles.emptySub, { color: palette.muted }]}>
                Bir eşleşme için sahiplik doğrulama talebi gönderdiğinde veya ilanına talep geldiğinde sohbetler “Kişi — Ürün” başlığıyla burada listelenir.
              </Text>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContent: { padding: 16, paddingBottom: 38 },
  headerBlock: { gap: 11, marginBottom: 14 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 13,
    height: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  filterRow: {
    gap: 8,
    paddingVertical: 1,
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  separator: { height: 10 },
  threadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    padding: 13,
    gap: 12,
  },
  avatarWrap: {
    width: 54,
    height: 54,
    position: 'relative',
  },
  avatarImg: {
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 17,
    fontWeight: '900',
  },
  statusDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  threadBody: {
    flex: 1,
    gap: 5,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headingRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  threadTitle: {
    flexShrink: 1,
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  miniKuLogo: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewText: {
    flex: 1,
    fontSize: 12.5,
  },
  actionChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  actionChipText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  msgCountPill: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgCountText: {
    fontSize: 11,
    fontWeight: '800',
  },
  productThumb: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  centerBox: { paddingVertical: 44, alignItems: 'center' },
  emptyCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: { fontSize: 16.5, fontWeight: '800' },
  emptySub: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
