import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

import { MatchCard } from '@/components/matching/MatchCard';
import { ReportModal } from '@/components/ui/ReportModal';
import { CUSTODY_LABELS } from '@/constants/campus';
import { COLORS, getCategoryDisplayLabel } from '@/constants/taxonomy';
import { getAppPalette, KASTAMONU_UNI_LOGO } from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationsContext';
import {
  createClaim,
  deleteItem,
  fetchItemById,
  fetchItemMatches,
  rematchItem,
  updateItem,
  updateItemStatus,
} from '@/services/api';
import type { CustodyType, ItemMatchRecord, ItemRecord } from '@/types/api.types';

export default function ItemDetailScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const itemId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { session, profile, isAuthenticated } = useAuth();
  const { refreshNotifications } = useNotifications();

  const [item, setItem] = useState<ItemRecord | null>(null);
  const [matches, setMatches] = useState<ItemMatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [rematching, setRematching] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [claimAnswer, setClaimAnswer] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editCustodyType, setEditCustodyType] = useState<CustodyType>('WITH_FINDER');
  const [editCustodyNote, setEditCustodyNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const theme = getAppPalette(isDark);
  const palette = {
    bg: theme.bg,
    card: theme.card,
    border: theme.border,
    text: theme.text,
    muted: theme.muted,
    primary: theme.primary,
    inputBg: theme.inputBg,
    lostBg: theme.crimsonSoft,
    lostText: theme.crimson,
    foundBg: theme.emeraldSoft,
    foundText: theme.emerald,
    lockBg: theme.primarySoft,
    lockText: theme.primary,
    neutralBg: theme.chipBg,
    neutralText: theme.muted,
  };

  const loadMatches = useCallback(async (id: string) => {
    setLoadingMatches(true);
    try {
      setMatches(await fetchItemMatches(id));
    } catch {
      // Sessizce gec
    } finally {
      setLoadingMatches(false);
    }
  }, []);

  const loadDetail = useCallback(async () => {
    if (!itemId) {
      setErrorMessage('Geçersiz ilan kimliği.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchItemById(itemId);
      setItem(data);
      await loadMatches(itemId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'İlan detayı yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [itemId, loadMatches]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleRematch() {
    if (!item || !session?.access_token) return;
    setRematching(true);
    setErrorMessage(null);
    try {
      setMatches(await rematchItem(session.access_token, item.id));
      await refreshNotifications(true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Yeniden eşleştirme başarısız.');
    } finally {
      setRematching(false);
    }
  }

  async function handleDirectClaim() {
    if (!item) return;
    if (!session?.access_token) {
      router.push('/auth');
      return;
    }
    if (item.has_verification_question && !claimAnswer.trim()) {
      setErrorMessage('Lütfen doğrulama sorusunu yanıtla.');
      return;
    }
    setSubmittingClaim(true);
    setErrorMessage(null);
    try {
      const claim = await createClaim(session.access_token, {
        found_item_id: item.id,
        verification_answer: claimAnswer.trim() || null,
      });
      setClaimAnswer('');
      router.push(`/claims/${claim.id}`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Talep gönderilemedi.');
    } finally {
      setSubmittingClaim(false);
    }
  }

  async function handleClaimFromMatch(match: ItemMatchRecord) {
    if (!session?.access_token) {
      router.push('/auth');
      return;
    }
    const foundCounterpart =
      item?.type === 'FOUND' ? item : match.counterpart_item;
    if (foundCounterpart?.has_verification_question && item?.type === 'LOST') {
      router.push(`/items/${foundCounterpart.id}`);
      return;
    }
    setSubmittingClaim(true);
    setErrorMessage(null);
    try {
      const claim = await createClaim(session.access_token, {
        match_id: match.id,
        verification_answer: claimAnswer.trim() || null,
      });
      router.push(`/claims/${claim.id}`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Talep oluşturulamadı.');
    } finally {
      setSubmittingClaim(false);
    }
  }

  async function handleToggleStatus() {
    if (!item || !session?.access_token) return;
    const nextStatus = item.status === 'RESOLVED' ? 'ACTIVE' : 'RESOLVED';
    setUpdating(true);
    setErrorMessage(null);
    try {
      const updated = await updateItemStatus(session.access_token, item.id, nextStatus);
      setItem(updated);
      if (nextStatus === 'ACTIVE') {
        await loadMatches(item.id);
        await refreshNotifications(true);
      } else {
        // Bulundu / cozuldu olarak kapatilan ilan Kesfet'ten kaldirilir
        router.replace('/(tabs)');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Durum güncellenemedi.');
    } finally {
      setUpdating(false);
    }
  }

  function openEditModal() {
    if (!item) return;
    setEditTitle(item.title);
    setEditDesc(item.description ?? '');
    setEditBrand(item.brand ?? '');
    setEditCustodyType(item.custody_type ?? 'WITH_FINDER');
    setEditCustodyNote(item.custody_note ?? '');
    setEditOpen(true);
  }

  async function handleSaveEdit() {
    if (!item || !session?.access_token) return;
    if (editTitle.trim().length < 3) {
      Alert.alert('Hata', 'Başlık en az 3 karakter olmalıdır.');
      return;
    }
    setSavingEdit(true);
    setErrorMessage(null);
    try {
      const updated = await updateItem(session.access_token, item.id, {
        title: editTitle.trim(),
        description: editDesc.trim() || null,
        brand: editBrand.trim() || null,
        custody_type: item.type === 'FOUND' ? editCustodyType : undefined,
        custody_note: item.type === 'FOUND' ? editCustodyNote.trim() || null : undefined,
      });
      setItem(updated);
      setEditOpen(false);
      await loadMatches(item.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'İlan güncellenemedi.');
    } finally {
      setSavingEdit(false);
    }
  }

  function handleConfirmDelete() {
    if (!item || !session?.access_token) return;
    Alert.alert(
      'İlanı Sil',
      'Bu ilanı ve bağlı eşleşme kayıtlarını kalıcı olarak silmek istediğine emin misin?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: () => {
            setDeleting(true);
            deleteItem(session.access_token, item.id)
              .then(() => {
                router.replace('/');
              })
              .catch((err) => {
                setErrorMessage(err instanceof Error ? err.message : 'İlan silinemedi.');
              })
              .finally(() => setDeleting(false));
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg, padding: 20 }]}>
        <Text style={[styles.errorText, { color: palette.lostText }]}>
          {errorMessage ?? 'İlan bulunamadı.'}
        </Text>
      </View>
    );
  }

  const isOwner = Boolean(profile?.id && profile.id === item.user_id);
  const isLost = item.type === 'LOST';
  const { mainLabel, subLabel } = getCategoryDisplayLabel(
    item.main_category,
    item.sub_category
  );
  const colorLabel = item.color ? COLORS[item.color] ?? item.color : null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.scrollContent}>
      <View style={[styles.heroImageWrap, { backgroundColor: palette.card, borderColor: palette.border }]}>
        {item.photo_url ? (
          <Image source={{ uri: item.photo_url }} style={styles.heroImage} contentFit="cover" transition={150} />
        ) : (
          <View style={styles.heroPlaceholder}>
            <Ionicons name={isLost ? 'search-outline' : 'gift-outline'} size={44} color={palette.muted} />
            <Text style={[styles.heroPlaceholderText, { color: palette.muted }]}>Fotoğraf eklenmedi</Text>
          </View>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.badgeRow}>
          <View style={[styles.badge, { backgroundColor: isLost ? palette.lostBg : palette.foundBg }]}>
            <Text style={[styles.badgeText, { color: isLost ? palette.lostText : palette.foundText }]}>
              {isLost ? 'KAYIP İLANI' : 'SAHİBİ ARANIYOR'}
            </Text>
          </View>
          <View
            style={[
              styles.badge,
              { backgroundColor: item.status === 'ACTIVE' ? palette.foundBg : palette.neutralBg },
            ]}>
            <Text
              style={[
                styles.badgeText,
                { color: item.status === 'ACTIVE' ? palette.foundText : palette.neutralText },
              ]}>
              {item.status === 'ACTIVE' ? 'AKTİF' : item.status === 'RESOLVED' ? 'ÇÖZÜLDÜ' : 'TALEP VAR'}
            </Text>
          </View>
        </View>

        <Text style={[styles.title, { color: palette.text }]}>{item.title}</Text>
        {item.description && <Text style={[styles.description, { color: palette.muted }]}>{item.description}</Text>}

        <View style={[styles.detailGrid, { borderTopColor: palette.border }]}>
          <DetailRow label="Kategori" value={subLabel ? `${mainLabel} / ${subLabel}` : mainLabel} text={palette.text} muted={palette.muted} />
          <DetailRow label="Renk" value={colorLabel ?? 'Belirtilmedi'} text={palette.text} muted={palette.muted} />
          <DetailRow label="Marka" value={item.brand ?? 'Belirtilmedi'} text={palette.text} muted={palette.muted} />
          <DetailRow label="Kuzeykent Binası" value={item.location?.name ?? 'Belirtilmedi'} text={palette.text} muted={palette.muted} />
          <DetailRow label="Olay Tarihi" value={item.event_date} text={palette.text} muted={palette.muted} />
          {!isLost && (
            <DetailRow
              label="Teslim / Emanet"
              value={
                item.custody_note
                  ? `${CUSTODY_LABELS[item.custody_type ?? 'WITH_FINDER']} (${item.custody_note})`
                  : CUSTODY_LABELS[item.custody_type ?? 'WITH_FINDER']
              }
              text={palette.text}
              muted={palette.muted}
            />
          )}
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: palette.muted }]}>İlan Sahibi</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.detailValue, { color: palette.text }]}>
                {item.owner ? item.owner.full_name : 'Kampüs Kullanıcısı'}
              </Text>
              {item.owner?.is_campus_verified && (
                <Image
                  source={KASTAMONU_UNI_LOGO}
                  style={{ width: 20, height: 20, borderRadius: 10 }}
                  contentFit="contain"
                />
              )}
            </View>
          </View>
        </View>
      </View>

      {item.type === 'FOUND' && item.status !== 'RESOLVED' && !isOwner && (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: '#059669' }]}>
          <View style={styles.phaseRow}>
            <Ionicons name="shield-checkmark-outline" size={20} color="#059669" />
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Bu Benim Eşyam (Doğrula)
            </Text>
          </View>
          {item.has_verification_question && (
            <>
              <View style={[styles.questionBox, { backgroundColor: palette.lockBg }]}>
                <Text style={[styles.lockTitle, { color: palette.lockText }]}>
                  Gizli Doğrulama Sorusu:
                </Text>
                <Text style={[styles.lockText, { color: palette.lockText }]}>
                  {item.verification_question}
                </Text>
              </View>
              <TextInput
                value={claimAnswer}
                onChangeText={setClaimAnswer}
                placeholder="Sahipliğini kanıtlayan yanıtını yaz..."
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
              />
            </>
          )}
          <Pressable
            onPress={() => void handleDirectClaim()}
            disabled={submittingClaim}
            style={[styles.claimBtn, { opacity: submittingClaim ? 0.7 : 1 }]}>
            {submittingClaim ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.ownerButtonText}>Sahiplik Talebi Gönder</Text>
            )}
          </Pressable>
        </View>
      )}

      {item.has_verification_question && isOwner && (
        <View style={[styles.lockCard, { backgroundColor: palette.lockBg }]}>
          <Ionicons name="lock-closed-outline" size={20} color={palette.lockText} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.lockTitle, { color: palette.lockText }]}>Sahiplik Doğrulama Sorun</Text>
            <Text style={[styles.lockText, { color: palette.lockText }]}>{item.verification_question}</Text>
          </View>
        </View>
      )}

      <View style={styles.matchesSection}>
        <View style={styles.matchesHeaderRow}>
          <View style={styles.phaseRow}>
            <Ionicons name="sparkles" size={18} color={palette.primary} />
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Otomatik Eşleşmeler ({matches.length})
            </Text>
          </View>
          {isAuthenticated && (
            <Pressable
              onPress={() => void handleRematch()}
              disabled={rematching}
              style={[styles.rematchBtn, { borderColor: palette.primary }]}>
              {rematching ? (
                <ActivityIndicator size="small" color={palette.primary} />
              ) : (
                <Text style={[styles.rematchText, { color: palette.primary }]}>Yeniden Tara</Text>
              )}
            </Pressable>
          )}
        </View>

        {loadingMatches ? (
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border, alignItems: 'center' }]}>
            <ActivityIndicator color={palette.primary} />
          </View>
        ) : matches.length === 0 ? (
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.description, { color: palette.muted }]}>
              Şu an %55 ve üzeri eşleşme bulunamadı. Karşı tipte yeni bir ilan açıldığında otomatik taranır.
            </Text>
          </View>
        ) : (
          matches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              onInspect={(targetId) => router.push(`/items/${targetId}`)}
              onClaim={item.status !== 'RESOLVED' ? (m) => void handleClaimFromMatch(m) : undefined}
            />
          ))
        )}
      </View>

      {errorMessage && (
        <View style={[styles.lockCard, { backgroundColor: palette.lostBg }]}>
          <Text style={[styles.errorText, { color: palette.lostText }]}>{errorMessage}</Text>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable
          onPress={() => {
            void Share.share({
              message:
                `[${item.type === 'LOST' ? 'KAYIP' : 'SAHİBİ ARANIYOR'}] ${item.title}\n` +
                `Yerleşke: ${item.location?.name ?? 'Kastamonu Üni. Kuzeykent'}\n` +
                `Tarih: ${item.event_date}\n` +
                (item.brand ? `Marka: ${item.brand}\n` : '') +
                `CampusFind uygulaması üzerinden iletişime geçebilirsiniz.`,
            });
          }}
          style={[
            styles.ownerButton,
            {
              flex: 1,
              backgroundColor: palette.card,
              borderWidth: 1,
              borderColor: palette.border,
              flexDirection: 'row',
              justifyContent: 'center',
              gap: 6,
            },
          ]}>
          <Ionicons name="share-social-outline" size={16} color={palette.primary} />
          <Text style={[styles.ownerButtonText, { color: palette.primary }]}>İlanı Paylaş</Text>
        </Pressable>

        {!isOwner && isAuthenticated && (
          <Pressable
            onPress={() => setReportOpen(true)}
            style={[
              styles.ownerButton,
              {
                flex: 1,
                backgroundColor: palette.lostBg,
                flexDirection: 'row',
                justifyContent: 'center',
                gap: 6,
              },
            ]}>
            <Ionicons name="flag-outline" size={16} color={palette.lostText} />
            <Text style={[styles.ownerButtonText, { color: palette.lostText }]}>Şikâyet Et</Text>
          </Pressable>
        )}
      </View>

      <ReportModal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="ITEM"
        targetId={item.id}
        targetLabel={item.title}
      />

      {isOwner && (
        <View style={{ gap: 10 }}>
          <Pressable
            onPress={() => void handleToggleStatus()}
            disabled={updating}
            style={[
              styles.ownerButton,
              { backgroundColor: item.status === 'RESOLVED' ? palette.primary : '#059669', opacity: updating ? 0.7 : 1 },
            ]}>
            {updating ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.ownerButtonText}>
                {item.status === 'RESOLVED'
                  ? 'İlanı Tekrar Aktif Yap (Keşfete Al)'
                  : 'Eşya Bulundu / Teslim Edildi (Keşfetten Kaldır)'}
              </Text>
            )}
          </Pressable>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={openEditModal}
              style={[styles.ownerButton, { flex: 1, backgroundColor: palette.primary }]}>
              <Text style={styles.ownerButtonText}>İlanı Düzenle</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirmDelete}
              disabled={deleting}
              style={[styles.ownerButton, { flex: 1, backgroundColor: '#DC2626', opacity: deleting ? 0.7 : 1 }]}>
              {deleting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.ownerButtonText}>İlanı Sil</Text>
              )}
            </Pressable>
          </View>
        </View>
      )}

      <Modal visible={editOpen} animationType="slide" transparent onRequestClose={() => setEditOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 16 }}>
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>İlanı Düzenle</Text>
            <TextInput
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder="Başlık"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
            />
            <TextInput
              value={editDesc}
              onChangeText={setEditDesc}
              multiline
              numberOfLines={3}
              placeholder="Açıklama"
              placeholderTextColor={palette.muted}
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top', backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
            />
            <TextInput
              value={editBrand}
              onChangeText={setEditBrand}
              placeholder="Marka"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
            />
            {item.type === 'FOUND' && (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(['WITH_FINDER', 'BUILDING_DESK', 'CAMPUS_SECURITY'] as CustodyType[]).map((ct) => {
                    const active = editCustodyType === ct;
                    return (
                      <Pressable
                        key={ct}
                        onPress={() => setEditCustodyType(ct)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 999,
                          backgroundColor: active ? palette.primary : palette.neutralBg,
                        }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#FFFFFF' : palette.text }}>
                          {CUSTODY_LABELS[ct]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {editCustodyType !== 'WITH_FINDER' && (
                  <TextInput
                    value={editCustodyNote}
                    onChangeText={setEditCustodyNote}
                    placeholder="Emanet notu (ör. Danışma görevlisi)"
                    placeholderTextColor={palette.muted}
                    style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                  />
                )}
              </>
            )}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <Pressable
                onPress={() => setEditOpen(false)}
                style={[styles.ownerButton, { flex: 1, backgroundColor: palette.neutralBg }]}>
                <Text style={[styles.ownerButtonText, { color: palette.text }]}>İptal</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleSaveEdit()}
                disabled={savingEdit}
                style={[styles.ownerButton, { flex: 1, backgroundColor: '#059669' }]}>
                {savingEdit ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.ownerButtonText}>Kaydet</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function DetailRow({ label, value, text, muted }: { label: string; value: string; text: string; muted: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailLabel, { color: muted }]}>{label}</Text>
      <Text style={[styles.detailValue, { color: text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 36 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heroImageWrap: { borderRadius: 16, borderWidth: 1, overflow: 'hidden', height: 230 },
  heroImage: { width: '100%', height: '100%' },
  heroPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  heroPlaceholderText: { fontSize: 13, fontWeight: '600' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  badgeRow: { flexDirection: 'row', gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 21, fontWeight: '800' },
  description: { fontSize: 14, lineHeight: 20 },
  detailGrid: { borderTopWidth: 1, paddingTop: 10, gap: 8 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailLabel: { fontSize: 13 },
  detailValue: { fontSize: 13, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  questionBox: { borderRadius: 10, padding: 10, gap: 2 },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  claimBtn: { backgroundColor: '#059669', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  lockCard: { borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  lockTitle: { fontSize: 13, fontWeight: '700' },
  lockText: { fontSize: 13, lineHeight: 19 },
  matchesSection: { gap: 10 },
  matchesHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  phaseRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  rematchBtn: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, minWidth: 96, alignItems: 'center' },
  rematchText: { fontSize: 12, fontWeight: '700' },
  errorText: { fontSize: 14, fontWeight: '600' },
  ownerButton: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  ownerButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
