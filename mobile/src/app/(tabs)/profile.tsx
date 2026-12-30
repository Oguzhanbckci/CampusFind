import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ItemCard } from '@/components/items/ItemCard';
import { useAuth } from '@/context/AuthContext';
import {
  fetchItems,
  fetchMyClaims,
  fetchMyTrust,
} from '@/services/api';
import type {
  ClaimRecord,
  ItemRecord,
  UserTrustSummary,
} from '@/types/api.types';

export default function ProfileScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { session, profile, isAuthenticated, signOut } = useAuth();

  const [myItems, setMyItems] = useState<ItemRecord[]>([]);
  const [myClaims, setMyClaims] = useState<ClaimRecord[]>([]);
  const [trust, setTrust] = useState<UserTrustSummary | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const palette = isDark
    ? {
        bg: '#0B1120',
        card: '#131C31',
        border: '#24304D',
        text: '#F8FAFC',
        muted: '#94A3B8',
        primary: '#3B82F6',
        successBg: '#064E3B',
        successText: '#6EE7B7',
        warnBg: '#451A03',
        warnText: '#FCD34D',
        dangerBg: '#450A0A',
        dangerText: '#FCA5A5',
        subCard: '#0F172A',
      }
    : {
        bg: '#F1F5F9',
        card: '#FFFFFF',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#475569',
        primary: '#2563EB',
        successBg: '#DCFCE7',
        successText: '#166534',
        warnBg: '#FEF3C7',
        warnText: '#92400E',
        dangerBg: '#FEE2E2',
        dangerText: '#991B1B',
        subCard: '#F8FAFC',
      };

  const loadAccountData = useCallback(async () => {
    if (!session?.access_token) {
      setMyItems([]);
      setMyClaims([]);
      setTrust(null);
      return;
    }
    setLoadingData(true);
    try {
      const [items, claims, trustData] = await Promise.all([
        fetchItems({ mine: true, status: 'ALL', limit: 50 }, session.access_token),
        fetchMyClaims(session.access_token),
        fetchMyTrust(session.access_token).catch(() => null),
      ]);
      setMyItems(items);
      setMyClaims(claims);
      setTrust(trustData);
    } catch {
      // Baglanti hatasini sessizce gec
    } finally {
      setLoadingData(false);
    }
  }, [session?.access_token]);

  useFocusEffect(
    useCallback(() => {
      void loadAccountData();
    }, [loadAccountData])
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.title, { color: palette.text }]}>Hesabım</Text>

        {isAuthenticated && profile ? (
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.profileHeader}>
              <Ionicons name="person-circle-outline" size={46} color={palette.primary} />
              <View style={styles.profileTextCol}>
                <Text style={[styles.profileName, { color: palette.text }]}>{profile.full_name}</Text>
                <Text style={[styles.profileEmail, { color: palette.muted }]}>{profile.email}</Text>
              </View>
            </View>
            <View style={styles.profileFooter}>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: profile.is_campus_verified ? palette.successBg : palette.subCard },
                ]}>
                <Text
                  style={[
                    styles.badgeText,
                    { color: profile.is_campus_verified ? palette.successText : palette.muted },
                  ]}>
                  {profile.is_campus_verified ? 'Kastamonu Üni. Onaylı' : 'Standart Hesap'}
                </Text>
              </View>
              <Pressable onPress={() => void signOut()} style={[styles.logoutBtn, { borderColor: palette.border }]}>
                <Text style={[styles.logoutText, { color: palette.dangerText }]}>Çıkış Yap</Text>
              </Pressable>
            </View>
            {trust && (
              <View
                style={[
                  styles.trustBox,
                  {
                    backgroundColor:
                      trust.flag_status === 'RESTRICTED'
                        ? palette.dangerBg
                        : trust.flag_status === 'WATCH'
                          ? palette.warnBg
                          : palette.subCard,
                    borderColor: palette.border,
                  },
                ]}>
                <View style={styles.statusRow}>
                  <Text style={[styles.trustTitle, { color: palette.text }]}>
                    Güvenilirlik Puanı: {trust.trust_score}/100
                  </Text>
                  <Text
                    style={[
                      styles.badgeText,
                      {
                        color:
                          trust.flag_status === 'RESTRICTED'
                            ? palette.dangerText
                            : trust.flag_status === 'WATCH'
                              ? palette.warnText
                              : palette.successText,
                      },
                    ]}>
                    {trust.flag_status === 'RESTRICTED'
                      ? 'KISITLI'
                      : trust.flag_status === 'WATCH'
                        ? 'İZLEMEDE'
                        : 'NORMAL'}
                  </Text>
                </View>
                <Text style={[styles.trustReason, { color: palette.muted }]}>
                  Günlük talep hakkı: {trust.today_claims_count}/{trust.daily_claim_limit} · Red: {trust.claims_rejected} · Başarılı teslim: {trust.claims_successful}
                </Text>
                <Text style={[styles.trustReason, { color: palette.muted }]}>{trust.reason}</Text>
              </View>
            )}
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>Giriş Yap veya Kayıt Ol</Text>
            <Text style={[styles.mutedBody, { color: palette.muted }]}>
              `@kastamonu.edu.tr` veya `@ogr.kastamonu.edu.tr` e-postanla özel onaylı rozet kazanırsın.
            </Text>
            <Pressable
              onPress={() => router.push('/auth')}
              style={[styles.button, { backgroundColor: palette.primary }]}>
              <Text style={styles.buttonText}>Giriş Yap / Kayıt Ol</Text>
            </Pressable>
          </View>
        )}

        {isAuthenticated && (
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Doğrulama Taleplerim & Sohbetler ({myClaims.length})
            </Text>
            {loadingData ? (
              <ActivityIndicator color={palette.primary} />
            ) : myClaims.length === 0 ? (
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.mutedBody, { color: palette.muted }]}>
                  Henüz açık sahiplik doğrulama talebin yok.
                </Text>
              </View>
            ) : (
              myClaims.map((claim) => {
                const statusLabel = claim.is_resolved
                  ? 'Teslim Tamamlandı'
                  : claim.status === 'APPROVED'
                    ? 'Onaylandı · Sohbet Açık'
                    : claim.status === 'REJECTED'
                      ? 'Reddedildi'
                      : 'Onay Bekliyor';
                return (
                  <Pressable
                    key={claim.id}
                    onPress={() => router.push(`/claims/${claim.id}`)}
                    style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                    <View style={styles.statusRow}>
                      <Text style={[styles.claimTitle, { color: palette.text }]} numberOfLines={1}>
                        {claim.found_item?.title ?? 'Sahiplik Talebi'}
                      </Text>
                      <Text style={[styles.claimStatus, { color: palette.primary }]}>
                        {statusLabel}
                      </Text>
                    </View>
                    <Text style={[styles.mutedBody, { color: palette.muted }]}>
                      {claim.claimer_id === profile?.id ? 'Talep Eden: Ben' : `Talep Eden: ${claim.claimer?.full_name ?? 'Öğrenci'}`}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </View>
        )}

        {isAuthenticated && (
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Benim İlanlarım ({myItems.length})
            </Text>
            {myItems.length === 0 ? (
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.mutedBody, { color: palette.muted }]}>
                  Henüz oluşturduğun bir ilan yok.
                </Text>
              </View>
            ) : (
              myItems.map((item) => (
                <ItemCard key={item.id} item={item} onPress={() => router.push(`/items/${item.id}`)} />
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
  scrollContent: { padding: 16, gap: 14, paddingBottom: 36 },
  title: { fontSize: 24, fontWeight: '800' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  mutedBody: { fontSize: 13, lineHeight: 19 },
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileTextCol: { flex: 1, gap: 2 },
  profileName: { fontSize: 18, fontWeight: '800' },
  profileEmail: { fontSize: 13 },
  profileFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  logoutBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  logoutText: { fontSize: 12, fontWeight: '700' },
  sectionBlock: { gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  claimTitle: { fontSize: 14, fontWeight: '700', flex: 1 },
  claimStatus: { fontSize: 11, fontWeight: '800' },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  button: { borderRadius: 12, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  trustBox: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 8 },
  trustTitle: { fontSize: 13, fontWeight: '600' },
  trustReason: { fontSize: 12 },
});
