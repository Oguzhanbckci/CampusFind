import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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

import { ItemCard } from '@/components/items/ItemCard';
import { getAppPalette, getCardShadow } from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';
import { fetchItems } from '@/services/api';
import type { ItemRecord } from '@/types/api.types';

type TabMode = 'lost' | 'finder' | 'archive';

export default function MyItemsScreen() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { session } = useAuth();

  const resolveInitialTab = (raw?: string): TabMode => {
    if (raw === 'found' || raw === 'archive') return 'archive';
    if (raw === 'finder') return 'finder';
    return 'lost';
  };

  const [tab, setTab] = useState<TabMode>(resolveInitialTab(params.tab));
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (params.tab) {
      setTab(resolveInitialTab(params.tab));
    }
  }, [params.tab]);

  const loadMyItems = useCallback(
    async (isRefresh = false) => {
      if (!session?.access_token) {
        setItems([]);
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await fetchItems(
          { mine: true, status: 'ALL', limit: 80 },
          session.access_token
        );
        // Arka planda dogrudan talep icin olusturulan yardimci kayitlari gizle
        const realItems = data.filter((i) => !i.title.startsWith('Sahiplik Talebi: '));
        setItems(realItems);
      } catch {
        // Hata durumunda mevcut listeyi koru
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [session?.access_token]
  );

  useFocusEffect(
    useCallback(() => {
      void loadMyItems(false);
    }, [loadMyItems])
  );

  const activeLostItems = items.filter(
    (item) => item.type === 'LOST' && item.status === 'ACTIVE'
  );
  const activeFinderItems = items.filter(
    (item) => item.type === 'FOUND' && item.status === 'ACTIVE'
  );
  const archivedResolvedItems = items.filter((item) => item.status !== 'ACTIVE');

  // Kullanici "Bulunanlar" kartindan geldiginde arsiv bos ama aktif buldugu esya varsa onu goster
  useEffect(() => {
    if (
      !loading &&
      params.tab === 'found' &&
      archivedResolvedItems.length === 0 &&
      activeFinderItems.length > 0
    ) {
      setTab('finder');
    }
  }, [loading, params.tab, archivedResolvedItems.length, activeFinderItems.length]);

  const visibleItems =
    tab === 'lost'
      ? activeLostItems
      : tab === 'finder'
        ? activeFinderItems
        : archivedResolvedItems;

  const screenTitle =
    tab === 'lost'
      ? 'Kayıp İlanında Olanlar'
      : tab === 'finder'
        ? 'Sahibini Aradıklarım'
        : 'Bulunanlar & Teslim Arşivi';

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <Stack.Screen
        options={{
          title: screenTitle,
          headerBackTitle: 'Hesabım',
        }}
      />

      <FlatList
        data={visibleItems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadMyItems(true)}
            tintColor={palette.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <View style={[styles.segmentTrack, { backgroundColor: palette.trackBg }]}>
              <Pressable
                onPress={() => setTab('lost')}
                style={[
                  styles.segmentBtn,
                  tab === 'lost' && [{ backgroundColor: palette.card }, cardShadow],
                ]}>
                <View style={[styles.dot, { backgroundColor: '#DC2626' }]} />
                <Text
                  style={[
                    styles.segmentText,
                    { color: tab === 'lost' ? palette.text : palette.muted },
                  ]}>
                  Kayıp ({activeLostItems.length})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setTab('finder')}
                style={[
                  styles.segmentBtn,
                  tab === 'finder' && [{ backgroundColor: palette.card }, cardShadow],
                ]}>
                <View style={[styles.dot, { backgroundColor: '#0D9488' }]} />
                <Text
                  style={[
                    styles.segmentText,
                    { color: tab === 'finder' ? palette.text : palette.muted },
                  ]}>
                  Bulduğum ({activeFinderItems.length})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setTab('archive')}
                style={[
                  styles.segmentBtn,
                  tab === 'archive' && [{ backgroundColor: palette.card }, cardShadow],
                ]}>
                <View style={[styles.dot, { backgroundColor: '#059669' }]} />
                <Text
                  style={[
                    styles.segmentText,
                    { color: tab === 'archive' ? palette.text : palette.muted },
                  ]}>
                  Teslim ({archivedResolvedItems.length})
                </Text>
              </Pressable>
            </View>

            <View
              style={[
                styles.infoBanner,
                {
                  backgroundColor:
                    tab === 'lost'
                      ? palette.crimsonSoft
                      : tab === 'finder'
                        ? palette.primarySoft
                        : palette.emeraldSoft,
                },
              ]}>
              <Ionicons
                name={
                  tab === 'lost'
                    ? 'search-outline'
                    : tab === 'finder'
                      ? 'gift-outline'
                      : 'checkmark-done-circle-outline'
                }
                size={18}
                color={
                  tab === 'lost'
                    ? palette.crimson
                    : tab === 'finder'
                      ? palette.primary
                      : palette.emerald
                }
              />
              <Text
                style={[
                  styles.infoBannerText,
                  {
                    color:
                      tab === 'lost'
                        ? palette.crimson
                        : tab === 'finder'
                          ? palette.primary
                          : palette.emerald,
                  },
                ]}>
                {tab === 'lost'
                  ? 'Henüz aranan ve Keşfet akışında aktif olarak taranan kayıp eşya ilanların.'
                  : tab === 'finder'
                    ? 'Kampüste bulup gerçek sahibine ulaştırmak üzere yayınladığın aktif ilanların.'
                    : 'Bulunup teslim edilen ve Keşfet akışından kaldırılan tamamlanmış kayıtların.'}
              </Text>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <ItemCard
            item={item}
            showResolutionBadge
            onPress={() => router.push(`/items/${item.id}`)}
          />
        )}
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
              <View
                style={[
                  styles.emptyIconCircle,
                  {
                    backgroundColor:
                      tab === 'lost' ? palette.crimsonSoft : palette.emeraldSoft,
                  },
                ]}>
                <Ionicons
                  name={tab === 'lost' ? 'search-outline' : 'checkmark-done-outline'}
                  size={28}
                  color={tab === 'lost' ? palette.crimson : palette.emerald}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                {tab === 'lost'
                  ? 'Aktif kayıp ilanın bulunmuyor'
                  : tab === 'finder'
                    ? 'Sahibini aradığın aktif eşya ilanı yok'
                    : 'Henüz bulunan veya teslim edilen arşiv kaydı yok'}
              </Text>
              <Text style={[styles.emptySub, { color: palette.muted }]}>
                {tab === 'lost'
                  ? 'Kuzeykent Yerleşkesi’nde kaybettiğin bir eşya varsa hemen yeni ilan açabilirsin.'
                  : tab === 'finder'
                    ? 'Kampüste sahipsiz bir eşya bulduysan buradan ilan açarak sahibine ulaştırabilirsin.'
                    : 'Bir eşleşme tamamlanıp teslim edildiğinde ilan Keşfetten kalkar ve bu arşive taşınır.'}
              </Text>
              {tab !== 'archive' && (
                <Pressable
                  onPress={() =>
                    router.push(
                      tab === 'lost' ? '/(tabs)/create?type=LOST' : '/(tabs)/create?type=FOUND'
                    )
                  }
                  style={[
                    styles.createBtn,
                    { backgroundColor: tab === 'lost' ? palette.crimson : palette.emerald },
                  ]}>
                  <Ionicons name="add" size={18} color="#FFFFFF" />
                  <Text style={styles.createBtnText}>
                    {tab === 'lost' ? 'Kayıp İlanı Aç' : 'Bulunan Eşya İlanı Aç'}
                  </Text>
                </Pressable>
              )}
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
  headerBlock: { gap: 12, marginBottom: 14 },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 11,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  segmentText: { fontSize: 11.5, fontWeight: '800' },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 14,
    padding: 12,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  separator: { height: 11 },
  centerBox: { paddingVertical: 44, alignItems: 'center' },
  emptyCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
    gap: 9,
  },
  emptyIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptySub: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 13,
  },
  createBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
});
