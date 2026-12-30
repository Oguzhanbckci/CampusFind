import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';

import { BUILDING_SHORT_NAMES, CUSTODY_BADGE_SHORT } from '@/constants/campus';
import { COLORS, getCategoryDisplayLabel } from '@/constants/taxonomy';
import {
  COLOR_HEX_MAP,
  getAppPalette,
  getCardShadow,
  getCategoryVisual,
} from '@/constants/ui-theme';
import type { ItemRecord } from '@/types/api.types';

interface ItemCardProps {
  item: ItemRecord;
  onPress: () => void;
  showResolutionBadge?: boolean;
}

export function ItemCard({ item, onPress, showResolutionBadge = false }: ItemCardProps) {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);

  const { displayLabel: categoryLabel } = getCategoryDisplayLabel(
    item.main_category,
    item.sub_category
  );
  const catVisual = getCategoryVisual(item.main_category);
  const colorLabel = item.color ? COLORS[item.color] ?? item.color : null;
  const colorHex = item.color ? COLOR_HEX_MAP[item.color] ?? '#64748B' : null;
  const isLost = item.type === 'LOST';

  const shortLocation = item.location
    ? BUILDING_SHORT_NAMES[item.location.zone_code] ?? item.location.name
    : 'Kuzeykent';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: palette.card,
          borderColor: palette.border,
          transform: [{ scale: pressed ? 0.985 : 1 }],
          opacity: pressed ? 0.92 : 1,
        },
        cardShadow,
      ]}>
      {/* Sol Gorsel veya Kategori Ikon Karesi */}
      <View
        style={[
          styles.mediaTile,
          {
            backgroundColor: isDark ? catVisual.softDark : catVisual.softLight,
          },
        ]}>
        {item.photo_url ? (
          <Image
            source={{ uri: item.photo_url }}
            style={styles.mediaImage}
            contentFit="cover"
            transition={180}
          />
        ) : (
          <View style={styles.iconTileInner}>
            <View
              style={[
                styles.iconHalo,
                {
                  backgroundColor: isDark
                    ? 'rgba(255,255,255,0.08)'
                    : 'rgba(255,255,255,0.86)',
                },
              ]}>
              <Ionicons name={catVisual.icon} size={26} color={catVisual.accent} />
            </View>
          </View>
        )}

        <View
          style={[
            styles.cornerStatusPill,
            {
              backgroundColor:
                showResolutionBadge && item.status !== 'ACTIVE'
                  ? '#059669'
                  : isLost
                    ? '#DC2626'
                    : '#0D9488',
            },
          ]}>
          <Text style={styles.cornerStatusText}>
            {showResolutionBadge && item.status !== 'ACTIVE'
              ? 'TESLİM EDİLDİ'
              : isLost
                ? 'KAYIP'
                : 'SAHİBİ ARANIYOR'}
          </Text>
        </View>
      </View>

      {/* Sag Icerik Alani */}
      <View style={styles.content}>
        <View style={styles.topMetaRow}>
          <View
            style={[
              styles.categoryTag,
              { backgroundColor: isDark ? catVisual.softDark : catVisual.softLight },
            ]}>
            <Text
              style={[
                styles.categoryTagText,
                { color: isDark ? '#E2E8F0' : catVisual.accent },
              ]}
              numberOfLines={1}>
              {categoryLabel}
            </Text>
          </View>

          <View style={styles.rightBadges}>
            {showResolutionBadge && item.status !== 'ACTIVE' && (
              <View style={[styles.microBadge, { backgroundColor: palette.emeraldSoft }]}>
                <Text style={[styles.microBadgeText, { color: palette.emerald }]}>
                  {item.status === 'RESOLVED' ? 'Bulundu / Kapatıldı' : 'Teslim Sürecinde'}
                </Text>
              </View>
            )}
            {item.has_verification_question && (
              <View style={[styles.iconBadge, { backgroundColor: palette.primarySoft }]}>
                <Ionicons name="shield-checkmark" size={12} color={palette.primary} />
              </View>
            )}
            {!isLost && item.custody_type && item.custody_type !== 'WITH_FINDER' && (
              <View style={[styles.microBadge, { backgroundColor: palette.emeraldSoft }]}>
                <Text style={[styles.microBadgeText, { color: palette.emerald }]}>
                  {CUSTODY_BADGE_SHORT[item.custody_type]}
                </Text>
              </View>
            )}
          </View>
        </View>

        <Text style={[styles.title, { color: palette.text }]} numberOfLines={2}>
          {item.title}
        </Text>

        {(colorLabel || item.brand) && (
          <View style={styles.attrRow}>
            {colorLabel && (
              <View style={[styles.attrPill, { backgroundColor: palette.chipBg }]}>
                <View
                  style={[
                    styles.colorSwatch,
                    {
                      backgroundColor: colorHex ?? '#64748B',
                      borderColor: item.color === 'beyaz' ? '#CBD5E1' : 'transparent',
                    },
                  ]}
                />
                <Text style={[styles.attrText, { color: palette.muted }]}>{colorLabel}</Text>
              </View>
            )}
            {item.brand && (
              <View style={[styles.attrPill, { backgroundColor: palette.chipBg }]}>
                <Ionicons name="pricetag-outline" size={10} color={palette.muted} />
                <Text style={[styles.attrText, { color: palette.muted }]} numberOfLines={1}>
                  {item.brand}
                </Text>
              </View>
            )}
          </View>
        )}

        <View style={styles.footerRow}>
          <View style={styles.locationRow}>
            <Ionicons name="location" size={13} color={isLost ? palette.crimson : palette.primary} />
            <Text style={[styles.footerText, { color: palette.muted }]} numberOfLines={1}>
              {shortLocation}
            </Text>
          </View>
          <View style={styles.dateRow}>
            <Ionicons name="calendar-outline" size={11} color={palette.muted} />
            <Text style={[styles.footerText, { color: palette.muted }]}>{item.event_date}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    gap: 13,
  },
  mediaTile: {
    width: 94,
    height: 94,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  iconTileInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconHalo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerStatusPill: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  cornerStatusText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 5,
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  categoryTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    maxWidth: '62%',
  },
  categoryTagText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  rightBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  microBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  microBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  title: {
    fontSize: 15.5,
    fontWeight: '800',
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  attrRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  attrPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  colorSwatch: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1,
  },
  attrText: {
    fontSize: 11,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 1,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flex: 1,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  footerText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
