import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ItemCard } from '@/components/items/ItemCard';
import { KastamonuCampusMap } from '@/components/map/KastamonuCampusMap';
import { CAMPUS_NAME, KASTAMONU_BUILDINGS } from '@/constants/campus';
import {
  getAppPalette,
  getCardShadow,
  KASTAMONU_UNI_LOGO,
} from '@/constants/ui-theme';
import { fetchCampusHotspots, fetchItems, fetchLocations } from '@/services/api';
import type {
  CampusLocation,
  CampusStatsRecord,
  ItemRecord,
} from '@/types/api.types';

export default function CampusMapScreen() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();

  const [locations, setLocations] = useState<CampusLocation[]>(KASTAMONU_BUILDINGS);
  const [stats, setStats] = useState<CampusStatsRecord | null>(null);
  const [selectedLocationId, setSelectedLocationId] = useState<number | null>(null);
  const [locationItems, setLocationItems] = useState<ItemRecord[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadMapData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);

    try {
      const [locs, hotspotStats] = await Promise.all([
        fetchLocations(),
        fetchCampusHotspots(),
      ]);
      setLocations(locs);
      setStats(hotspotStats);
    } catch {
      // Offline durumda varsayilan Kastamonu binalarini goster
    } finally {
      setRefreshing(false);
    }
  }, []);

  const loadLocationItems = useCallback(async (locId: number) => {
    setLoadingItems(true);
    try {
      const fetched = await fetchItems({ location_id: locId, status: 'ACTIVE', limit: 20 });
      setLocationItems(fetched.filter((item) => item.status === 'ACTIVE'));
    } catch {
      setLocationItems([]);
    } finally {
      setLoadingItems(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadMapData(false);
    }, [loadMapData])
  );

  function handleSelectLocation(locId: number) {
    setSelectedLocationId(locId);
    void loadLocationItems(locId);
  }

  const selectedLocation = locations.find((l) => l.id === selectedLocationId) ?? null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadMapData(true)}
            tintColor={palette.primary}
          />
        }>
        <View style={styles.headerRow}>
          <View style={styles.headerTextCol}>
            <Text style={[styles.campusTag, { color: palette.primary }]}>KASTAMONU ÜNİVERSİTESİ</Text>
            <Text style={[styles.title, { color: palette.text }]}>Yerleşke Haritası</Text>
            <Text style={[styles.subtitle, { color: palette.muted }]}>{CAMPUS_NAME}</Text>
          </View>
          <View style={[styles.logoBadge, cardShadow]}>
            <Image source={KASTAMONU_UNI_LOGO} style={styles.logoImg} contentFit="contain" />
          </View>
        </View>

        <View style={styles.statsRow}>
          {[
            { label: 'Aktif Kayıp', val: String(stats?.total_active_lost ?? 0), color: '#EF4444' },
            { label: 'Aktif Bulundu', val: String(stats?.total_active_found ?? 0), color: '#10B981' },
            { label: 'Teslim Oranı', val: `%${stats?.resolution_rate_percent ?? 0}`, color: '#3B82F6' },
            {
              label: 'Ort. Süre',
              val: stats?.avg_resolution_hours != null ? `${stats.avg_resolution_hours}sa` : '—',
              color: '#8B5CF6',
            },
          ].map((s) => (
            <View
              key={s.label}
              style={[
                styles.statCard,
                { backgroundColor: palette.card, borderColor: palette.border },
                cardShadow,
              ]}>
              <Text style={[styles.statVal, { color: s.color }]}>{s.val}</Text>
              <Text style={[styles.statLabel, { color: palette.muted }]}>{s.label}</Text>
            </View>
          ))}
        </View>

        <KastamonuCampusMap
          locations={locations}
          selectedLocationId={selectedLocationId}
          onSelectLocation={handleSelectLocation}
          hotspots={stats?.hotspots}
          mode="explore"
          height={390}
        />

        <Text style={[styles.hint, { color: palette.muted }]}>
          Harita yalnızca Kuzeykent Yerleşkesi sınırları içinde hareket eder. Numaralı bina pinine veya altındaki etikete dokunarak o binadaki aktif ilanları listeleyebilirsin.
        </Text>

        {selectedLocation && (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <View style={styles.selectedTitleRow}>
                <Ionicons name="business" size={16} color={palette.primary} />
                <Text style={[styles.sectionTitle, { color: palette.text }]} numberOfLines={1}>
                  {selectedLocation.name}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedLocationId(null)}
                style={[styles.closePill, { backgroundColor: palette.chipBg }]}>
                <Text style={[styles.clearText, { color: palette.primary }]}>Kapat</Text>
              </Pressable>
            </View>

            {loadingItems ? (
              <ActivityIndicator color={palette.primary} />
            ) : locationItems.length === 0 ? (
              <View
                style={[
                  styles.emptyLocationCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                  cardShadow,
                ]}>
                <Ionicons name="checkmark-circle-outline" size={20} color={palette.emerald} />
                <Text style={[styles.mutedText, { color: palette.muted }]}>
                  Bu binada şu an aktif kayıp veya bulundu ilanı bulunmuyor.
                </Text>
              </View>
            ) : (
              locationItems.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  onPress={() => router.push(`/items/${item.id}`)}
                />
              ))
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { padding: 16, gap: 13, paddingBottom: 38 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerTextCol: { flex: 1, gap: 2 },
  campusTag: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
  title: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  subtitle: { fontSize: 12.5, fontWeight: '500' },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    padding: 2.5,
  },
  logoImg: { width: '100%', height: '100%' },
  statsRow: { flexDirection: 'row', gap: 8 },
  statCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 11,
    alignItems: 'center',
    gap: 2,
  },
  statVal: { fontSize: 18, fontWeight: '900' },
  statLabel: { fontSize: 10, fontWeight: '700' },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 11,
    paddingVertical: 9.5,
  },
  modeText: { fontSize: 12.5, fontWeight: '800' },
  hint: { fontSize: 11.5, lineHeight: 17 },
  sectionBlock: { gap: 10, marginTop: 2 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selectedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', flex: 1 },
  closePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  clearText: { fontSize: 12, fontWeight: '800' },
  emptyLocationCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mutedText: { fontSize: 13, flex: 1, lineHeight: 18 },
});
