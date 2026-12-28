import { Ionicons } from '@expo/vector-icons';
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
import { CAMPUS_SHORT_NAME } from '@/constants/campus';
import { CATEGORY_TAXONOMY } from '@/constants/taxonomy';
import { useAuth } from '@/context/AuthContext';
import { fetchItems, fetchLocations } from '@/services/api';
import type { CampusLocation, ItemRecord, ItemType } from '@/types/api.types';

type TypeFilter = 'ALL' | ItemType;

export default function FeedScreen() {
  const isDark = useColorScheme() === 'dark';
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
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const palette = isDark
    ? {
        bg: '#0B1120',
        card: '#131C31',
        border: '#24304D',
        text: '#F8FAFC',
        muted: '#94A3B8',
        primary: '#3B82F6',
        chipBg: '#1E293B',
        successBg: '#064E3B',
        successText: '#6EE7B7',
        dangerBg: '#450A0A',
        dangerText: '#FCA5A5',
      }
    : {
        bg: '#F1F5F9',
        card: '#FFFFFF',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#475569',
        primary: '#2563EB',
        chipBg: '#E2E8F0',
        successBg: '#DCFCE7',
        successText: '#166534',
        dangerBg: '#FEE2E2',
        dangerText: '#991B1B',
      };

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
          limit: 50,
        });
        setItems(data);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'İlanlar yüklenemedi.';
        setErrorMessage(`${msg}\nFastAPI backend açık ve aynı ağda olduğundan emin ol.`);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [typeFilter, categoryFilter, locationFilter, appliedQuery]
  );

  useEffect(() => {
    void loadLocations();
  }, [loadLocations]);

  useFocusEffect(
    useCallback(() => {
      void loadItems(false);
    }, [loadItems])
  );

  const listHeader = (
    <View style={styles.headerBlock}>
      <View style={styles.topRow}>
        <View style={styles.titleCol}>
          <Text style={[styles.campusTag, { color: palette.primary }]}>{CAMPUS_SHORT_NAME}</Text>
          <Text style={[styles.title, { color: palette.text }]}>Kayıp Eşya</Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            {isAuthenticated && profile
              ? `Hoş geldin, ${profile.full_name}`
              : 'Yerleşke içi kayıp ve bulundu ilanları'}
          </Text>
        </View>

        {isAuthenticated ? (
          <View
            style={[
              styles.authChip,
              {
                backgroundColor: profile?.is_campus_verified ? palette.successBg : palette.chipBg,
              },
            ]}>
            <Text
              style={[
                styles.authChipText,
                {
                  color: profile?.is_campus_verified ? palette.successText : palette.text,
                },
              ]}>
              {profile?.is_campus_verified ? 'Kastamonu Üni. Onaylı' : 'Üye'}
            </Text>
          </View>
        ) : (
          <Pressable
            onPress={() => router.push('/auth')}
            style={[styles.loginButton, { backgroundColor: palette.primary }]}>
            <Text style={styles.loginButtonText}>Giriş Yap</Text>
          </Pressable>
        )}
      </View>

      <View
        style={[
          styles.searchBar,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}>
        <Ionicons name="search-outline" size={18} color={palette.muted} />
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={() => setAppliedQuery(searchText.trim())}
          returnKeyType="search"
          placeholder="Başlık, marka, açıklama ara..."
          placeholderTextColor={palette.muted}
          style={[styles.searchInput, { color: palette.text }]}
        />
        {searchText.length > 0 && (
          <Pressable
            onPress={() => {
              setSearchText('');
              setAppliedQuery('');
            }}>
            <Ionicons name="close-circle" size={18} color={palette.muted} />
          </Pressable>
        )}
      </View>

      <View style={styles.segmentRow}>
        {(
          [
            { key: 'ALL', label: 'Tümü' },
            { key: 'LOST', label: 'Kayıp' },
            { key: 'FOUND', label: 'Bulundu' },
          ] as const
        ).map((opt) => {
          const active = typeFilter === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => setTypeFilter(opt.key)}
              style={[
                styles.segmentButton,
                {
                  backgroundColor: active ? palette.primary : palette.card,
                  borderColor: active ? palette.primary : palette.border,
                },
              ]}>
              <Text style={[styles.segmentText, { color: active ? '#FFFFFF' : palette.text }]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
        <Pressable
          onPress={() => setCategoryFilter(null)}
          style={[
            styles.chip,
            { backgroundColor: categoryFilter === null ? palette.primary : palette.chipBg },
          ]}>
          <Text style={[styles.chipText, { color: categoryFilter === null ? '#FFFFFF' : palette.text }]}>
            Tüm Kategoriler
          </Text>
        </Pressable>
        {Object.entries(CATEGORY_TAXONOMY).map(([code, def]) => {
          const active = categoryFilter === code;
          return (
            <Pressable
              key={code}
              onPress={() => setCategoryFilter(active ? null : code)}
              style={[styles.chip, { backgroundColor: active ? palette.primary : palette.chipBg }]}>
              <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                {def.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {locations.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
          <Pressable
            onPress={() => setLocationFilter(null)}
            style={[
              styles.chip,
              { backgroundColor: locationFilter === null ? palette.primary : palette.chipBg },
            ]}>
            <Text style={[styles.chipText, { color: locationFilter === null ? '#FFFFFF' : palette.text }]}>
              Tüm Binalar
            </Text>
          </Pressable>
          {locations.map((loc) => {
            const active = locationFilter === loc.id;
            return (
              <Pressable
                key={loc.id}
                onPress={() => setLocationFilter(active ? null : loc.id)}
                style={[styles.chip, { backgroundColor: active ? palette.primary : palette.chipBg }]}>
                <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                  {loc.name}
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
          <RefreshControl refreshing={refreshing} onRefresh={() => void loadItems(true)} tintColor={palette.primary} />
        }
        renderItem={({ item }) => (
          <ItemCard item={item} onPress={() => router.push(`/items/${item.id}`)} />
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={palette.primary} size="large" />
              <Text style={[styles.mutedText, { color: palette.muted }]}>İlanlar yükleniyor...</Text>
            </View>
          ) : errorMessage ? (
            <View style={[styles.errorBox, { backgroundColor: palette.dangerBg }]}>
              <Text style={[styles.errorText, { color: palette.dangerText }]}>{errorMessage}</Text>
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
              ]}>
              <Ionicons name="albums-outline" size={34} color={palette.muted} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>Henüz ilan bulunamadı</Text>
              <Text style={[styles.mutedText, { color: palette.muted }]}>
                Filtreleri temizleyebilir veya Kuzeykent Yerleşkesi’ndeki ilk ilanı sen oluşturabilirsin.
              </Text>
              <Pressable
                onPress={() => router.push('/(tabs)/create')}
                style={[styles.emptyButton, { backgroundColor: palette.primary }]}>
                <Text style={styles.loginButtonText}>İlk İlanı Oluştur</Text>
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
  listContent: { padding: 16, paddingBottom: 32 },
  headerBlock: { gap: 11, marginBottom: 14 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  titleCol: { flex: 1, gap: 1 },
  campusTag: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 13 },
  loginButton: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999 },
  loginButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  authChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  authChipText: { fontSize: 11, fontWeight: '700' },
  searchBar: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, height: 44, gap: 8 },
  searchInput: { flex: 1, fontSize: 14 },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentButton: { flex: 1, borderRadius: 10, borderWidth: 1, paddingVertical: 9, alignItems: 'center' },
  segmentText: { fontSize: 13, fontWeight: '700' },
  chipScroll: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  chipText: { fontSize: 12, fontWeight: '600' },
  separator: { height: 10 },
  centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 10 },
  errorBox: { borderRadius: 14, padding: 16, gap: 12, alignItems: 'flex-start' },
  errorText: { fontSize: 13, lineHeight: 19 },
  retryButton: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
  emptyBox: { borderRadius: 16, borderWidth: 1, padding: 24, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  mutedText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyButton: { marginTop: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
});
