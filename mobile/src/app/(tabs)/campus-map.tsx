import { Ionicons } from '@expo/vector-icons';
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
import { fetchCampusHotspots, fetchItems, fetchLocations } from '@/services/api';
import type {
  CampusLocation,
  CampusStatsRecord,
  ItemRecord,
} from '@/types/api.types';

export default function CampusMapScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();

  const [mode, setMode] = useState<'explore' | 'hotspot'>('explore');
  const [locations, setLocations] = useState<CampusLocation[]>(KASTAMONU_BUILDINGS);
  const [stats, setStats] = useState<CampusStatsRecord | null>(null);
  const [selectedLocationId, setSelectedLocationId] = useState<number | null>(null);
  const [locationItems, setLocationItems] = useState<ItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const palette = isDark
    ? {
        bg: '#0B1120',
        card: '#131C31',
        border: '#24304D',
        text: '#F8FAFC',
        muted: '#94A3B8',
        primary: '#3B82F6',
        chipBg: '#1E293B',
      }
    : {
        bg: '#F1F5F9',
        card: '#FFFFFF',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#475569',
        primary: '#2563EB',
        chipBg: '#E2E8F0',
      };

  const loadMapData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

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
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadLocationItems = useCallback(async (locId: number) => {
    setLoadingItems(true);
    try {
      setLocationItems(await fetchItems({ location_id: locId, status: 'ACTIVE', limit: 20 }));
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
  const topHotspots = (stats?.hotspots ?? []).slice(0, 5);
  const topCategories = stats?.top_categories ?? [];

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
        <View style={styles.header}>
          <Text style={[styles.campusTag, { color: palette.primary }]}>Kastamonu Üniversitesi</Text>
          <Text style={[styles.title, { color: palette.text }]}>Yerleşke Haritası</Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>{CAMPUS_NAME}</Text>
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
              ]}>
              <Text style={[styles.statVal, { color: s.color }]}>{s.val}</Text>
              <Text style={[styles.statLabel, { color: palette.muted }]}>{s.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.modeRow}>
          <Pressable
            onPress={() => setMode('explore')}
            style={[
              styles.modeBtn,
              {
                backgroundColor: mode === 'explore' ? palette.primary : palette.card,
                borderColor: mode === 'explore' ? palette.primary : palette.border,
              },
            ]}>
            <Ionicons
              name="location-outline"
              size={15}
              color={mode === 'explore' ? '#FFFFFF' : palette.text}
            />
            <Text style={[styles.modeText, { color: mode === 'explore' ? '#FFFFFF' : palette.text }]}>
              İlan Haritası
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setMode('hotspot')}
            style={[
              styles.modeBtn,
              {
                backgroundColor: mode === 'hotspot' ? '#DC2626' : palette.card,
                borderColor: mode === 'hotspot' ? '#DC2626' : palette.border,
              },
            ]}>
            <Ionicons
              name="flame-outline"
              size={15}
              color={mode === 'hotspot' ? '#FFFFFF' : palette.text}
            />
            <Text style={[styles.modeText, { color: mode === 'hotspot' ? '#FFFFFF' : palette.text }]}>
              Yoğunluk (Hotspot)
            </Text>
          </Pressable>
        </View>

        <KastamonuCampusMap
          locations={locations}
          selectedLocationId={selectedLocationId}
          onSelectLocation={handleSelectLocation}
          hotspots={stats?.hotspots}
          mode={mode}
          height={320}
        />

        <Text style={[styles.hint, { color: palette.muted }]}>
          Harita yalnızca Kuzeykent Yerleşkesi sınırları içinde hareket eder (0 TL OpenStreetMap). Bir bina etiketine dokunarak o binadaki ilanları görebilirsin.
        </Text>

        {selectedLocation && (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.text }]} numberOfLines={1}>
                {selectedLocation.name}
              </Text>
              <Pressable onPress={() => setSelectedLocationId(null)}>
                <Text style={[styles.clearText, { color: palette.primary }]}>Kapat</Text>
              </Pressable>
            </View>

            {loadingItems ? (
              <ActivityIndicator color={palette.primary} />
            ) : locationItems.length === 0 ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}>
                <Text style={[styles.mutedText, { color: palette.muted }]}>
                  Bu binada şu an aktif kayıp veya bulundu ilanı yok.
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

        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            En Yoğun 5 Yerleşke Noktası
          </Text>
          {loading ? (
            <ActivityIndicator color={palette.primary} />
          ) : (
            topHotspots.map((spot, index) => (
              <Pressable
                key={spot.location_id}
                onPress={() => handleSelectLocation(spot.location_id)}
                style={[styles.hotspotRow, { borderTopColor: palette.border }]}>
                <View style={[styles.rankCircle, { backgroundColor: palette.chipBg }]}>
                  <Text style={[styles.rankText, { color: palette.text }]}>{index + 1}</Text>
                </View>
                <View style={styles.hotspotInfo}>
                  <Text style={[styles.hotspotName, { color: palette.text }]} numberOfLines={1}>
                    {spot.name}
                  </Text>
                  <Text style={[styles.hotspotMeta, { color: palette.muted }]}>
                    Kayıp: {spot.lost_count} · Bulundu: {spot.found_count} · Teslim: {spot.resolved_count}
                  </Text>
                </View>
                <Text style={[styles.hotspotTotal, { color: palette.primary }]}>
                  {spot.lost_count + spot.found_count}
                </Text>
              </Pressable>
            ))
          )}
        </View>

        {topCategories.length > 0 && (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Kategori Bazlı Dağılım
            </Text>
            {topCategories.map((cat) => (
              <View key={cat.category_code} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.hotspotName, { color: palette.text }]}>{cat.label}</Text>
                  <Text style={[styles.hotspotMeta, { color: palette.muted }]}>
                    {cat.total_count} ilan · %{cat.share_percent}
                  </Text>
                </View>
                <View style={{ height: 8, borderRadius: 999, backgroundColor: palette.chipBg, overflow: 'hidden' }}>
                  <View
                    style={{
                      height: '100%',
                      borderRadius: 999,
                      backgroundColor: palette.primary,
                      width: `${Math.max(4, Math.min(100, cat.share_percent))}%`,
                    }}
                  />
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 36 },
  header: { gap: 2 },
  campusTag: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 12 },
  statsRow: { flexDirection: 'row', gap: 8 },
  statCard: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 10, alignItems: 'center', gap: 2 },
  statVal: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 10, fontWeight: '600' },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, borderWidth: 1, paddingVertical: 10 },
  modeText: { fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 11, lineHeight: 16 },
  sectionBlock: { gap: 8 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '800', flex: 1 },
  clearText: { fontSize: 12, fontWeight: '700' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  mutedText: { fontSize: 13 },
  hotspotRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingTop: 10, gap: 10 },
  rankCircle: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: 12, fontWeight: '800' },
  hotspotInfo: { flex: 1, gap: 2 },
  hotspotName: { fontSize: 13, fontWeight: '700' },
  hotspotMeta: { fontSize: 11 },
  hotspotTotal: { fontSize: 15, fontWeight: '800' },
});
