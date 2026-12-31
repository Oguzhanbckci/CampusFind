import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';

import { FIELD_LABELS } from '@/constants/taxonomy';
import { getAppPalette, getCardShadow } from '@/constants/ui-theme';
import type { ItemMatchRecord } from '@/types/api.types';

interface MatchCardProps {
  match: ItemMatchRecord;
  onInspect: (itemId: string) => void;
  onClaim?: (match: ItemMatchRecord) => void;
}

export function MatchCard({ match, onInspect, onClaim }: MatchCardProps) {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const isStrong = match.decision === 'NOTIFY';
  const counterpart = match.counterpart_item;

  const accentColor = isStrong ? palette.emerald : palette.amber;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.card,
          borderColor: isStrong ? palette.emerald : palette.border,
        },
        cardShadow,
      ]}>
      <View style={styles.headerRow}>
        <View style={styles.scoreCol}>
          <Text style={[styles.scoreValue, { color: accentColor }]}>
            %{match.percentage} Eşleşme
          </Text>
          <Text style={[styles.metaText, { color: palette.muted }]}>
            Veri Güveni: %{Math.round(match.confidence_ratio * 100)} · {match.algorithm_version}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            { backgroundColor: isStrong ? palette.emeraldSoft : palette.amberSoft },
          ]}>
          <Text
            style={[
              styles.badgeText,
              { color: isStrong ? palette.emerald : palette.amber },
            ]}>
            {isStrong ? 'Yüksek Eşleşme' : 'Olası Eşleşme'}
          </Text>
        </View>
      </View>

      {counterpart && (
        <View
          style={[
            styles.counterpartRow,
            { backgroundColor: palette.inputBg, borderColor: palette.border },
          ]}>
          {counterpart.photo_url ? (
            <Image source={{ uri: counterpart.photo_url }} style={styles.thumb} contentFit="cover" />
          ) : (
            <View style={[styles.thumbPlaceholder, { backgroundColor: palette.chipBg }]}>
              <Ionicons
                name={counterpart.type === 'LOST' ? 'search-outline' : 'gift-outline'}
                size={20}
                color={palette.muted}
              />
            </View>
          )}
          <View style={styles.counterpartTextCol}>
            <Text style={[styles.counterpartType, { color: palette.primary }]}>
              {counterpart.type === 'LOST' ? 'KAYIP İLANI' : 'SAHİBİ ARANIYOR'}
            </Text>
            <Text style={[styles.counterpartTitle, { color: palette.text }]} numberOfLines={2}>
              {counterpart.title}
            </Text>
            <Text style={[styles.metaText, { color: palette.muted }]} numberOfLines={1}>
              {counterpart.location?.name ?? 'Konum belirtilmedi'} · {counterpart.event_date}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.breakdownList}>
        {Object.entries(match.score_breakdown).map(([key, detail]) => {
          const pct = Math.max(0, Math.min(100, Math.round(detail.score * 100)));
          const barColor = pct >= 75 ? palette.emerald : pct >= 45 ? palette.amber : palette.muted;
          return (
            <View key={key} style={styles.breakdownItem}>
              <View style={styles.breakdownLabelRow}>
                <Text style={[styles.breakdownLabel, { color: palette.text }]}>
                  {FIELD_LABELS[key] ?? key}
                </Text>
                <Text style={[styles.breakdownPct, { color: palette.text }]}>%{pct}</Text>
              </View>
              <View style={[styles.barTrack, { backgroundColor: palette.chipBg }]}>
                <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: barColor }]} />
              </View>
              <Text style={[styles.breakdownReason, { color: palette.muted }]}>{detail.reason}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.actionsRow}>
        {counterpart && (
          <Pressable
            onPress={() => onInspect(counterpart.id)}
            style={({ pressed }) => [
              styles.actionButton,
              { backgroundColor: palette.primary, opacity: pressed ? 0.85 : 1 },
            ]}>
            <Ionicons name="eye-outline" size={16} color="#FFFFFF" />
            <Text style={styles.actionButtonText}>Karşı İlanı İncele</Text>
          </Pressable>
        )}

        {onClaim && (
          <Pressable
            onPress={() => onClaim(match)}
            style={({ pressed }) => [
              styles.actionButton,
              { backgroundColor: palette.emerald, opacity: pressed ? 0.85 : 1 },
            ]}>
            <Ionicons name="shield-checkmark-outline" size={16} color="#FFFFFF" />
            <Text style={styles.actionButtonText}>Doğrula / Talep Et</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 15, gap: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  scoreCol: { flex: 1, gap: 2 },
  scoreValue: { fontSize: 20, fontWeight: '900' },
  metaText: { fontSize: 11.5 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  counterpartRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, padding: 10, gap: 10 },
  thumb: { width: 56, height: 56, borderRadius: 12 },
  thumbPlaceholder: { width: 56, height: 56, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  counterpartTextCol: { flex: 1, gap: 2 },
  counterpartType: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  counterpartTitle: { fontSize: 14, fontWeight: '800' },
  breakdownList: { gap: 9 },
  breakdownItem: { gap: 3 },
  breakdownLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  breakdownLabel: { fontSize: 12, fontWeight: '700' },
  breakdownPct: { fontSize: 12, fontWeight: '800' },
  barTrack: { height: 6, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  breakdownReason: { fontSize: 11 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  actionButton: { flex: 1, borderRadius: 12, paddingVertical: 11.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionButtonText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
});
