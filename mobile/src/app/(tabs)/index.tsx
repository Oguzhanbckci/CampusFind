import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { ItemCard } from '@/components/items/ItemCard';
import { BUILDING_SHORT_NAMES } from '@/constants/campus';
import { CATEGORY_TAXONOMY } from '@/constants/taxonomy';
import {
  getAppPalette,
  getCardShadow,
  getCategoryVisual,
  KASTAMONU_UNI_LOGO,
} from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';
import { fetchItems, fetchLocations } from '@/services/api';
import type { CampusLocation, ItemRecord, ItemType } from '@/types/api.types';

type TypeFilter = 'ALL' | ItemType;
const PAGE_SIZE = 20;

export default function FeedScreen() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();
  const { profile, isAuthenticated } = useAuth();

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [locationFilter, setLocationFilter] = useState<number | null>(null);
  const [searchText, setSearchText] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');

  const [locations, setLocations] = useState<CampusLocation[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadLocations = useCallback(async () => {
    try {
      setLocations(await fetchLocations());
    } catch {
      // Filtre cubugu bos kalabilir
    }
  }, []);

  const loadItems = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      try {
        const data = await fetchItems({
          type: typeFilter === 'ALL' ? undefined : typeFilter,
          main_category: categoryFilter ?? undefined,
          location_id: locationFilter ?? undefined,
          status: 'ACTIVE',
          q: appliedQuery || undefined,
          limit: PAGE_SIZE,
          offset: 0,
        });
        // Bulunmus, teslim edilmis veya sahiplik surecine girmis ilanlar Kesfet'te gosterilmez
        const activeRows = data.filter((item) => item.status === 'ACTIVE');
        setItems(activeRows);
        setHasMore(data.length === PAGE_SIZE && activeRows.length >= 18);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'İlanlar yüklenemedi.';
        setErrorMessage(`${msg}\nSunucu bağlantısını kontrol edip tekrar dene.`);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [typeFilter, categoryFilter, locationFilter, appliedQuery]
  );

  const loadMore = useCallback(async () => {
    if (loadingMore || loading || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = await fetchItems({
        type: typeFilter === 'ALL' ? undefined : typeFilter,
        main_category: categoryFilter ?? undefined,
        location_id: locationFilter ?? undefined,
        status: 'ACTIVE',
        q: appliedQuery || undefined,
        limit: PAGE_SIZE,
        offset: items.length,
      });
      const activeNext = nextPage.filter((item) => item.status === 'ACTIVE');
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const uniqueNew = activeNext.filter((n) => !seen.has(n.id));
        return [...prev, ...uniqueNew];
      });
      setHasMore(nextPage.length === PAGE_SIZE);
    } catch {
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, loading, hasMore, typeFilter, categoryFilter, locationFilter, appliedQuery, items.length]);

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  useFocusEffect(
    useCallback(() => {
      void loadItems(false);
    }, [loadItems])
  );

  const lostCount = items.filter((i) => i.type === 'LOST').length;
  const foundCount = items.filter((i) => i.type === 'FOUND').length;
  const firstName = profile?.full_name?.trim().split(' ')[0] ?? null;

  const listHeader = (
    <View style={styles.headerBlock}>
      {/* Ust Marka Bar ve Sag Ust Kastamonu Universitesi Logosu */}
      <View style={styles.topRow}>
        <View style={styles.titleCol}>
          <View style={styles.campusLiveRow}>
            <View style={styles.livePulseDot} />
            <Text style={[styles.campusTag, { color: palette.primary }]}>
              KUZEYKENT YERLEŞKESİ
            </Text>
          </View>
          <Text style={[styles.title, { color: palette.text }]}>CampusFind</Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            {isAuthenticated && firstName
              ? `Merhaba, ${firstName} — kampüs akışı güncel`
              : 'Akıllı kayıp eşya eşleştirme platformu'}
          </Text>
        </View>

        <View style={styles.headerRightRow}>
          {!isAuthenticated && (
            <Pressable
              onPress={() => router.push('/auth')}
              style={[styles.loginButton, { backgroundColor: palette.primary }]}>
              <Text style={styles.loginButtonText}>Giriş</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => router.push(isAuthenticated ? '/(tabs)/profile' : '/auth')}
            accessibilityLabel="Kastamonu Üniversitesi Rozeti"
            style={[
              styles.uniLogoButton,
              {
                backgroundColor: '#FFFFFF',
                borderColor: profile?.is_campus_verified ? palette.emerald : palette.border,
              },
              cardShadow,
            ]}>
            <Image
              source={KASTAMONU_UNI_LOGO}
              style={styles.uniLogoImage}
              contentFit="contain"
            />
            {isAuthenticated && profile?.is_campus_verified && (
              <View style={styles.verifiedCheckBadge}>
                <Ionicons name="checkmark" size={10} color="#FFFFFF" />
              </View>
            )}
          </Pressable>
        </View>
      </View>

      {/* Modern Bento Hizli Aksiyon Vitrin Karti */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: palette.heroBg, borderColor: palette.heroBorder },
          cardShadow,
        ]}>
        <View style={styles.heroGlowCrimson} />
        <View style={styles.heroGlowBlue} />

        <View style={styles.heroTopRow}>
          <View style={styles.heroStatPill}>
            <View style={[styles.heroDot, { backgroundColor: '#EF4444' }]} />
            <Text style={styles.heroStatText}>{lostCount} Kayıp</Text>
            <Text style={styles.heroStatDivider}>·</Text>
            <View style={[styles.heroDot, { backgroundColor: '#10B981' }]} />
            <Text style={styles.heroStatText}>{foundCount} Bulundu</Text>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/campus-map')}
            style={styles.heroMapLink}>
            <Ionicons name="map-outline" size={13} color="#93C5FD" />
            <Text style={styles.heroMapLinkText}>Harita</Text>
          </Pressable>
        </View>

        <Text style={styles.heroHeadline}>
          Eşyan mı kayboldu ya da kampüste sahipsiz bir eşya mı buldun?
        </Text>

        <View style={styles.heroActionsRow}>
          <Pressable
            onPress={() => router.push('/(tabs)/create?type=LOST')}
            style={({ pressed }) => [
              styles.heroActionBtn,
              styles.heroLostBtn,
              { opacity: pressed ? 0.88 : 1 },
            ]}>
            <Ionicons name="search" size={15} color="#FFFFFF" />
            <Text style={styles.heroActionText}>Kayıp Bildir</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/(tabs)/create?type=FOUND')}
            style={({ pressed }) => [
              styles.heroActionBtn,
              styles.heroFoundBtn,
              { opacity: pressed ? 0.88 : 1 },
            ]}>
            <Ionicons name="gift" size={15} color="#FFFFFF" />
            <Text style={styles.heroActionText}>Bulundu Bildir</Text>
          </Pressable>
        </View>
      </View>

      {/* Yukseltilmis Arama Cubugu */}
      <View
        style={[
          styles.searchBar,
          { backgroundColor: palette.card, borderColor: palette.border },
          cardShadow,
        ]}>
        <Ionicons name="search" size={18} color={palette.primary} />
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={() => setAppliedQuery(searchText.trim())}
          returnKeyType="search"
          placeholder="Kulaklık, öğrenci kartı, marka veya bina ara..."
          placeholderTextColor={palette.muted}
          style={[styles.searchInput, { color: palette.text }]}
        />
        {searchText.length > 0 && (
          <Pressable
            onPress={() => {
              setSearchText('');
              setAppliedQuery('');
            }}
            hitSlop={8}>
            <Ionicons name="close-circle" size={19} color={palette.muted} />
          </Pressable>
        )}
      </View>

      {/* Kapsul Sekmeli Tip Filtresi */}
      <View style={[styles.segmentTrack, { backgroundColor: palette.trackBg }]}>
        {(
          [
            { key: 'ALL', label: 'Tüm İlanlar', dot: palette.primary },
            { key: 'LOST', label: 'Kayıp Eşyalar', dot: '#DC2626' },
            { key: 'FOUND', label: 'Sahibi Arananlar', dot: '#0D9488' },
          ] as const
        ).map((opt) => {
          const active = typeFilter === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => setTypeFilter(opt.key)}
              style={[
                styles.segmentButton,
                active && [{ backgroundColor: palette.card }, cardShadow],
              ]}>
              <View style={[styles.segmentDot, { backgroundColor: opt.dot, opacity: active ? 1 : 0.45 }]} />
              <Text
                style={[
                  styles.segmentText,
                  { color: active ? palette.text : palette.muted },
                ]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Ikonlu Kategori Filtre Hapları */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
        <Pressable
          onPress={() => setCategoryFilter(null)}
          style={[
            styles.iconChip,
            {
              backgroundColor: categoryFilter === null ? palette.primary : palette.card,
              borderColor: categoryFilter === null ? palette.primary : palette.border,
            },
          ]}>
          <Ionicons
            name="apps-outline"
            size={14}
            color={categoryFilter === null ? '#FFFFFF' : palette.muted}
          />
          <Text
            style={[
              styles.chipText,
              { color: categoryFilter === null ? '#FFFFFF' : palette.text },
            ]}>
            Tümü
          </Text>
        </Pressable>
        {Object.entries(CATEGORY_TAXONOMY).map(([code, def]) => {
          const active = categoryFilter === code;
          const vis = getCategoryVisual(code);
          return (
            <Pressable
              key={code}
              onPress={() => setCategoryFilter(active ? null : code)}
              style={[
                styles.iconChip,
                {
                  backgroundColor: active ? vis.accent : palette.card,
                  borderColor: active ? vis.accent : palette.border,
                },
              ]}>
              <Ionicons
                name={vis.icon}
                size={14}
                color={active ? '#FFFFFF' : vis.accent}
              />
              <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                {def.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Kisa ve Okunakli Kuzeykent Bina Filtreleri */}
      {locations.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
          <Pressable
            onPress={() => setLocationFilter(null)}
            style={[
              styles.buildingChip,
              {
                backgroundColor: locationFilter === null ? palette.text : palette.chipBg,
              },
            ]}>
            <Ionicons
              name="business-outline"
              size={12}
              color={locationFilter === null ? palette.bg : palette.muted}
            />
            <Text
              style={[
                styles.buildingChipText,
                { color: locationFilter === null ? palette.bg : palette.muted },
              ]}>
              Tüm Binalar
            </Text>
          </Pressable>
          {locations.map((loc) => {
            const active = locationFilter === loc.id;
            const shortName = BUILDING_SHORT_NAMES[loc.zone_code] ?? loc.name;
            return (
              <Pressable
                key={loc.id}
                onPress={() => setLocationFilter(active ? null : loc.id)}
                style={[
                  styles.buildingChip,
                  { backgroundColor: active ? palette.primary : palette.chipBg },
                ]}>
                <Text
                  style={[
                    styles.buildingChipText,
                    { color: active ? '#FFFFFF' : palette.muted },
                  ]}>
                  {shortName}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listHeader}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadItems(true)}
            tintColor={palette.primary}
          />
        }
        renderItem={({ item }) => (
          <ItemCard item={item} onPress={() => router.push(`/items/${item.id}`)} />
        )}
        ListFooterComponent={
          hasMore && items.length > 0 ? (
            <Pressable
              onPress={() => void loadMore()}
              disabled={loadingMore}
              style={[
                styles.emptyButton,
                {
                  alignSelf: 'center',
                  marginTop: 14,
                  backgroundColor: palette.card,
                  borderWidth: 1,
                  borderColor: palette.border,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                },
                cardShadow,
              ]}>
              {loadingMore ? (
                <ActivityIndicator size="small" color={palette.primary} />
              ) : (
                <>
                  <Ionicons name="add-circle-outline" size={16} color={palette.primary} />
                  <Text style={[styles.chipText, { color: palette.primary }]}>
                    Daha Fazla İlan Yükle
                  </Text>
                </>
              )}
            </Pressable>
          ) : undefined
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={palette.primary} size="large" />
              <Text style={[styles.mutedText, { color: palette.muted }]}>
                Kuzeykent ilanları yükleniyor...
              </Text>
            </View>
          ) : errorMessage ? (
            <View style={[styles.errorBox, { backgroundColor: palette.crimsonSoft }]}>
              <Text style={[styles.errorText, { color: palette.crimson }]}>{errorMessage}</Text>
              <Pressable
                onPress={() => void loadItems(false)}
                style={[styles.retryButton, { backgroundColor: palette.primary }]}>
                <Text style={styles.loginButtonText}>Tekrar Dene</Text>
              </Pressable>
            </View>
          ) : (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: palette.card, borderColor: palette.border },
                cardShadow,
              ]}>
              <View style={[styles.emptyIconCircle, { backgroundColor: palette.primarySoft }]}>
                <Ionicons name="search-outline" size={28} color={palette.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                Eşleşen aktif ilan bulunamadı
              </Text>
              <Text style={[styles.mutedText, { color: palette.muted }]}>
                Seçili filtreleri sıfırlayabilir veya Kuzeykent Yerleşkesi için hemen yeni bir ilan açabilirsin.
              </Text>
              <Pressable
                onPress={() => router.push('/(tabs)/create')}
                style={[styles.emptyButton, { backgroundColor: palette.primary }]}>
                <Text style={styles.loginButtonText}>Yeni İlan Oluştur</Text>
              </Pressable>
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
  headerBlock: { gap: 13, marginBottom: 15 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  titleCol: { flex: 1, gap: 2 },
  campusLiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  livePulseDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  campusTag: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 27,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loginButton: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  uniLogoButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  uniLogoImage: {
    width: '100%',
    height: '100%',
  },
  verifiedCheckBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#059669',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
  },
  heroGlowCrimson: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(220, 38, 38, 0.22)',
  },
  heroGlowBlue: {
    position: 'absolute',
    bottom: -70,
    left: -40,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(37, 99, 235, 0.2)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroStatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
  },
  heroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  heroStatText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '700',
  },
  heroStatDivider: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '800',
  },
  heroMapLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 999,
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
  },
  heroMapLinkText: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '700',
  },
  heroHeadline: {
    color: '#F8FAFC',
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 20,
  },
  heroActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  heroActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 13,
  },
  heroLostBtn: {
    backgroundColor: '#DC2626',
  },
  heroFoundBtn: {
    backgroundColor: '#059669',
  },
  heroActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 48,
    gap: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 11,
    paddingVertical: 9,
  },
  segmentDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  segmentText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  chipScroll: {
    gap: 8,
    paddingVertical: 1,
  },
  iconChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  buildingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 999,
  },
  buildingChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  separator: { height: 11 },
  centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 44, gap: 10 },
  errorBox: { borderRadius: 16, padding: 16, gap: 12, alignItems: 'flex-start' },
  errorText: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  retryButton: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 11 },
  emptyBox: { borderRadius: 22, borderWidth: 1, padding: 26, alignItems: 'center', gap: 9 },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  mutedText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyButton: { marginTop: 6, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
});
