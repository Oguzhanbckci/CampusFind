import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';

import { FIELD_LABELS } from '@/constants/taxonomy';
import type { ItemMatchRecord } from '@/types/api.types';

interface MatchCardProps {
  match: ItemMatchRecord;
  onInspect: (itemId: string) => void;
  onClaim?: (match: ItemMatchRecord) => void;
}

export function MatchCard({ match, onInspect, onClaim }: MatchCardProps) {
  const isDark = useColorScheme() === 'dark';
  const isStrong = match.decision === 'NOTIFY';
  const counterpart = match.counterpart_item;

  const palette = isDark
    ? {
        card: '#131C31',
        subCard: '#0F172A',
        border: '#24304D',
        text: '#F8FAFC',
        muted: '#94A3B8',
        primary: '#3B82F6',
        strongBg: '#064E3B',
        strongText: '#6EE7B7',
        candidateBg: '#451A03',
        candidateText: '#FCD34D',
        barTrack: '#1E293B',
      }
    : {
        card: '#FFFFFF',
        subCard: '#F8FAFC',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#475569',
        primary: '#2563EB',
        strongBg: '#DCFCE7',
        strongText: '#166534',
        candidateBg: '#FEF3C7',
        candidateText: '#92400E',
        barTrack: '#E2E8F0',
      };

  const accentColor = isStrong ? '#10B981' : '#F59E0B';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.card,
          borderColor: isStrong ? '#10B981' : palette.border,
        },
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
            { backgroundColor: isStrong ? palette.strongBg : palette.candidateBg },
          ]}>
          <Text
            style={[
              styles.badgeText,
              { color: isStrong ? palette.strongText : palette.candidateText },
            ]}>
            {isStrong ? 'Yüksek Eşleşme' : 'Olası Eşleşme'}
          </Text>
        </View>
      </View>

      {counterpart && (
        <View
          style={[
            styles.counterpartRow,
            { backgroundColor: palette.subCard, borderColor: palette.border },
          ]}>
          {counterpart.photo_url ? (
            <Image source={{ uri: counterpart.photo_url }} style={styles.thumb} contentFit="cover" />
          ) : (
            <View style={[styles.thumbPlaceholder, { backgroundColor: palette.barTrack }]}>
              <Ionicons
                name={counterpart.type === 'LOST' ? 'search-outline' : 'gift-outline'}
                size={20}
                color={palette.muted}
              />
            </View>
          )}
          <View style={styles.counterpartTextCol}>
            <Text style={[styles.counterpartType, { color: palette.primary }]}>
              {counterpart.type === 'LOST' ? 'KAYIP İLANI' : 'BULUNDU İLANI'}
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
          const barColor = pct >= 75 ? '#10B981' : pct >= 45 ? '#F59E0B' : '#94A3B8';
          return (
            <View key={key} style={styles.breakdownItem}>
              <View style={styles.breakdownLabelRow}>
                <Text style={[styles.breakdownLabel, { color: palette.text }]}>
                  {FIELD_LABELS[key] ?? key}
                </Text>
                <Text style={[styles.breakdownPct, { color: palette.text }]}>%{pct}</Text>
              </View>
              <View style={[styles.barTrack, { backgroundColor: palette.barTrack }]}>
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
              { backgroundColor: '#059669', opacity: pressed ? 0.85 : 1 },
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
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  scoreCol: { flex: 1, gap: 2 },
  scoreValue: { fontSize: 20, fontWeight: '800' },
  metaText: { fontSize: 11 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  counterpartRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, padding: 10, gap: 10 },
  thumb: { width: 56, height: 56, borderRadius: 10 },
  thumbPlaceholder: { width: 56, height: 56, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  counterpartTextCol: { flex: 1, gap: 2 },
  counterpartType: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  counterpartTitle: { fontSize: 14, fontWeight: '700' },
  breakdownList: { gap: 9 },
  breakdownItem: { gap: 3 },
  breakdownLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  breakdownLabel: { fontSize: 12, fontWeight: '700' },
  breakdownPct: { fontSize: 12, fontWeight: '700' },
  barTrack: { height: 6, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  breakdownReason: { fontSize: 11 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  actionButton: { flex: 1, borderRadius: 10, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
