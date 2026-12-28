import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';

import { CUSTODY_BADGE_SHORT } from '@/constants/campus';
import { CATEGORY_TAXONOMY, COLORS } from '@/constants/taxonomy';
import type { ItemRecord } from '@/types/api.types';

interface ItemCardProps {
  item: ItemRecord;
  onPress: () => void;
}

export function ItemCard({ item, onPress }: ItemCardProps) {
  const isDark = useColorScheme() === 'dark';

  const palette = isDark
    ? {
        card: '#131C31',
        border: '#24304D',
        text: '#F8FAFC',
        muted: '#94A3B8',
        thumbBg: '#0F172A',
        lostBg: '#450A0A',
        lostText: '#FCA5A5',
        foundBg: '#064E3B',
        foundText: '#6EE7B7',
        resolvedBg: '#1E293B',
        resolvedText: '#CBD5E1',
        lockBg: '#312E81',
        lockText: '#C7D2FE',
      }
    : {
        card: '#FFFFFF',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#475569',
        thumbBg: '#F1F5F9',
        lostBg: '#FEE2E2',
        lostText: '#991B1B',
        foundBg: '#DCFCE7',
        foundText: '#166534',
        resolvedBg: '#E2E8F0',
        resolvedText: '#334155',
        lockBg: '#EEF2FF',
        lockText: '#3730A3',
      };

  const categoryDef = CATEGORY_TAXONOMY[item.main_category];
  const categoryLabel =
    (item.sub_category && categoryDef?.subcategories[item.sub_category]) ||
    categoryDef?.label ||
    item.main_category;
  const colorLabel = item.color ? COLORS[item.color] ?? item.color : null;
  const isLost = item.type === 'LOST';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: palette.card,
          borderColor: palette.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      <View style={[styles.thumb, { backgroundColor: palette.thumbBg }]}>
        {item.photo_url ? (
          <Image
            source={{ uri: item.photo_url }}
            style={styles.thumbImage}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View style={styles.thumbPlaceholder}>
            <Ionicons
              name={isLost ? 'search-outline' : 'gift-outline'}
              size={24}
              color={palette.muted}
            />
            <Text style={[styles.thumbPlaceholderText, { color: palette.muted }]} numberOfLines={1}>
              {categoryLabel}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.content}>
        <View style={styles.badgeRow}>
          <View
            style={[
              styles.badge,
              { backgroundColor: isLost ? palette.lostBg : palette.foundBg },
            ]}>
            <Text
              style={[
                styles.badgeText,
                { color: isLost ? palette.lostText : palette.foundText },
              ]}>
              {isLost ? 'KAYIP' : 'BULUNDU'}
            </Text>
          </View>

          {item.status !== 'ACTIVE' && (
            <View style={[styles.badge, { backgroundColor: palette.resolvedBg }]}>
              <Text style={[styles.badgeText, { color: palette.resolvedText }]}>
                {item.status === 'RESOLVED' ? 'ÇÖZÜLDÜ' : 'TALEP VAR'}
              </Text>
            </View>
          )}

          {item.has_verification_question && (
            <View style={[styles.badge, { backgroundColor: palette.lockBg }]}>
              <Text style={[styles.badgeText, { color: palette.lockText }]}>
                Doğrulama Sorulu
              </Text>
            </View>
          )}

          {!isLost && item.custody_type && item.custody_type !== 'WITH_FINDER' && (
            <View style={[styles.badge, { backgroundColor: isDark ? '#0C4A6E' : '#E0F2FE' }]}>
              <Text style={[styles.badgeText, { color: isDark ? '#7DD3FC' : '#0369A1' }]}>
                {CUSTODY_BADGE_SHORT[item.custody_type]}
              </Text>
            </View>
          )}
        </View>

        <Text style={[styles.title, { color: palette.text }]} numberOfLines={2}>
          {item.title}
        </Text>

        <Text style={[styles.metaLine, { color: palette.muted }]} numberOfLines={1}>
          {categoryLabel}
          {colorLabel ? ` · ${colorLabel}` : ''}
          {item.brand ? ` · ${item.brand}` : ''}
        </Text>

        <View style={styles.footerRow}>
          <View style={styles.footerItem}>
            <Ionicons name="location-outline" size={13} color={palette.muted} />
            <Text style={[styles.footerText, { color: palette.muted }]} numberOfLines={1}>
              {item.location?.name ?? 'Konum belirtilmedi'}
            </Text>
          </View>
          <Text style={[styles.footerText, { color: palette.muted }]}>{item.event_date}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', borderRadius: 16, borderWidth: 1, padding: 12, gap: 12 },
  thumb: { width: 86, height: 86, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  thumbImage: { width: '100%', height: '100%' },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center', padding: 6, gap: 4 },
  thumbPlaceholderText: { fontSize: 10, fontWeight: '600', textAlign: 'center' },
  content: { flex: 1, gap: 5, justifyContent: 'space-between' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.3 },
  title: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  metaLine: { fontSize: 12 },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 3, flex: 1 },
  footerText: { fontSize: 11 },
});
