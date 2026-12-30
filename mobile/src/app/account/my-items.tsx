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

type TabMode = 'lost' | 'found';

export default function MyItemsScreen() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { session } = useAuth();

  const [tab, setTab] = useState<TabMode>(params.tab === 'found' ? 'found' : 'lost');
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (params.tab === 'lost' || params.tab === 'found') {
      setTab(params.tab);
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
        setItems(data);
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

  const lostItems = items.filter(
    (item) => item.type === 'LOST' && item.status === 'ACTIVE'
  );
  const foundAndResolvedItems = items.filter(
    (item) => item.type === 'FOUND' || item.status !== 'ACTIVE'
  );
  const visibleItems = tab === 'lost' ? lostItems : foundAndResolvedItems;

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <Stack.Screen
        options={{
          title: tab === 'lost' ? 'Kayıp İlanında Olanlar' : 'Bulunanlar',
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
                  Kayıp İlanında ({lostItems.length})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setTab('found')}
                style={[
                  styles.segmentBtn,
                  tab === 'found' && [{ backgroundColor: palette.card }, cardShadow],
                ]}>
                <View style={[styles.dot, { backgroundColor: '#059669' }]} />
                <Text
                  style={[
                    styles.segmentText,
                    { color: tab === 'found' ? palette.text : palette.muted },
                  ]}>
                  Bulunanlar ({foundAndResolvedItems.length})
                </Text>
              </Pressable>
            </View>

            <View
              style={[
                styles.infoBanner,
                {
                  backgroundColor: tab === 'lost' ? palette.crimsonSoft : palette.emeraldSoft,
                },
              ]}>
              <Ionicons
                name={tab === 'lost' ? 'search-outline' : 'checkmark-done-circle-outline'}
                size={18}
                color={tab === 'lost' ? palette.crimson : palette.emerald}
              />
              <Text
                style={[
                  styles.infoBannerText,
                  { color: tab === 'lost' ? palette.crimson : palette.emerald },
                ]}>
                {tab === 'lost'
                  ? 'Henüz aranan ve Keşfet akışında aktif olarak taranan kayıp eşya ilanların burada listelenir.'
                  : 'Bulunan, teslim edilip Keşfetten kaldırılan veya kampüste bulup sahibini aradığın eşyalar burada arşivlenir.'}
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
                  : 'Henüz bulunan veya teslim edilen kayıt yok'}
              </Text>
              <Text style={[styles.emptySub, { color: palette.muted }]}>
                {tab === 'lost'
                  ? 'Kuzeykent Yerleşkesi’nde kaybettiğin bir eşya varsa hemen yeni ilan açabilirsin.'
                  : 'Eşyan bulunduğunda veya kampüste bulduğun bir eşyayı eklediğinde burada görünür.'}
              </Text>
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
                  {tab === 'lost' ? 'Kayıp İlanı Aç' : 'Bulunan Eşya Ekle'}
                </Text>
              </Pressable>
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
    gap: 6,
    paddingVertical: 10,
    borderRadius: 11,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  segmentText: { fontSize: 12.5, fontWeight: '800' },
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
