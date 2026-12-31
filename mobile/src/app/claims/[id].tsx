import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { ReportModal } from '@/components/ui/ReportModal';
import {
  getAppPalette,
  getCardShadow,
  KASTAMONU_UNI_LOGO,
} from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationsContext';
import {
  cancelClaim,
  fetchClaimById,
  fetchClaimMessages,
  reviewClaim,
  sendClaimMessage,
  verifyClaimHandover,
} from '@/services/api';
import { supabase } from '@/services/supabase';
import type { ClaimMessageRecord, ClaimRecord } from '@/types/api.types';

function formatBubbleTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export default function ClaimDetailScreen() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const claimId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { session, profile } = useAuth();
  const { refreshNotifications } = useNotifications();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [claim, setClaim] = useState<ClaimRecord | null>(null);
  const [messages, setMessages] = useState<ClaimMessageRecord[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [handoverInput, setHandoverInput] = useState('');
  const [showHandoverPanel, setShowHandoverPanel] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadMessages = useCallback(async () => {
    if (!session?.access_token || !claimId) return;
    try {
      setMessages(await fetchClaimMessages(session.access_token, claimId));
    } catch {
      // Sohbet henuz kapali olabilir
    }
  }, [claimId, session?.access_token]);

  const loadClaim = useCallback(async () => {
    if (!session?.access_token || !claimId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchClaimById(session.access_token, claimId);
      setClaim(data);
      if (data.status === 'APPROVED') {
        await loadMessages();
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sohbet yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [claimId, loadMessages, session?.access_token]);

  useEffect(() => {
    void loadClaim();
  }, [loadClaim]);

  useEffect(() => {
    if (!claim || claim.status !== 'APPROVED' || !claimId) return;

    const timer = setInterval(() => {
      void loadMessages();
    }, 6000);

    const channel = supabase
      ? supabase
          .channel(`messages-claim-${claimId}`)
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'messages', filter: `claim_id=eq.${claimId}` },
            () => void loadMessages()
          )
          .subscribe()
      : null;

    return () => {
      clearInterval(timer);
      if (channel && supabase) void supabase.removeChannel(channel);
    };
  }, [claim, claimId, loadMessages]);

  async function handleReview(decision: 'APPROVED' | 'REJECTED') {
    if (!session?.access_token || !claim) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const updated = await reviewClaim(session.access_token, claim.id, decision);
      setClaim(updated);
      await refreshNotifications(true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Talep güncellenemedi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSendMessage() {
    if (!session?.access_token || !claim || !messageInput.trim()) return;
    setSendingMsg(true);
    try {
      const created = await sendClaimMessage(session.access_token, claim.id, messageInput.trim());
      setMessages((prev) => [...prev, created]);
      setMessageInput('');
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Mesaj gönderilemedi.');
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleVerifyHandover(rawCode: string) {
    if (!session?.access_token || !claim || !rawCode.trim()) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const updated = await verifyClaimHandover(session.access_token, claim.id, rawCode.trim());
      setClaim(updated);
      setHandoverInput('');
      setScannerOpen(false);
      setShowHandoverPanel(false);
      await refreshNotifications(true);
      Alert.alert('Teslim Tamamlandı', 'Eşya teslim edildi ve ilanlar Keşfet akışından kaldırıldı.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Teslim kodu doğrulanamadı.');
    } finally {
      setBusy(false);
    }
  }

  function handleConfirmCancelClaim() {
    if (!session?.access_token || !claim) return;
    Alert.alert(
      'Talebi / Teslim Sürecini İptal Et',
      'Bu talebi iptal edersen açık teslim süreci kapanır ve ilan tekrar aktif olarak Keşfet akışına döner. Onaylıyor musun?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'İptal Et',
          style: 'destructive',
          onPress: () => {
            setBusy(true);
            setErrorMessage(null);
            cancelClaim(session.access_token, claim.id)
              .then(async (updated) => {
                setClaim(updated);
                setShowHandoverPanel(false);
                await refreshNotifications(true);
              })
              .catch((err) => {
                setErrorMessage(err instanceof Error ? err.message : 'Talep iptal edilemedi.');
              })
              .finally(() => setBusy(false));
          },
        },
      ]
    );
  }

  async function openQrScanner() {
    if (Platform.OS === 'web') {
      Alert.alert('Bilgi', 'Web görünümünde 6 haneli kodu kutucuğa elle girebilirsin.');
      return;
    }
    if (!cameraPermission?.granted) {
      const result = await requestCameraPermission();
      if (!result.granted) {
        Alert.alert('Kamera İzni Gerekli', 'QR kodu okutmak için kamera izni vermelisin.');
        return;
      }
    }
    setScannerOpen(true);
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  if (!claim) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg, padding: 20 }]}>
        <Text style={[styles.errorText, { color: palette.crimson }]}>
          {errorMessage ?? 'Sohbet kaydı bulunamadı.'}
        </Text>
      </View>
    );
  }

  const isFinder = profile?.id === claim.finder_id;
  const counterpart = isFinder ? claim.claimer : claim.finder;
  const counterpartName =
    counterpart?.full_name?.replace(/\s*\(Demo\)\s*/i, '').trim() || 'Öğrenci';
  const productTitle = claim.found_item?.title || claim.lost_item?.title || 'Eşya';
  const headerTitle = `${counterpartName} — ${productTitle}`;

  const qrValue = claim.handover_code
    ? `KAMPUS-HANDOVER:${claim.id}:${claim.handover_code}`
    : null;

  const statusBadge = claim.is_resolved
    ? { bg: palette.emeraldSoft, text: palette.emerald, label: 'Teslim Tamamlandı' }
    : claim.status === 'APPROVED'
      ? { bg: palette.primarySoft, text: palette.primary, label: 'Sohbet Açık' }
      : claim.status === 'REJECTED'
        ? { bg: palette.crimsonSoft, text: palette.crimson, label: 'Reddedildi' }
        : { bg: palette.amberSoft, text: palette.amber, label: 'Onay Bekliyor' };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}>
      <Stack.Screen options={{ title: headerTitle, headerBackTitle: 'Mesajlar' }} />

      {/* Ust Urun & Teslim Durum Cubugu */}
      <View
        style={[
          styles.topContextBar,
          { backgroundColor: palette.card, borderBottomColor: palette.border },
        ]}>
        <Pressable
          onPress={() =>
            claim.found_item ? router.push(`/items/${claim.found_item.id}`) : undefined
          }
          style={styles.productRow}>
          {claim.found_item?.photo_url ? (
            <Image
              source={{ uri: claim.found_item.photo_url }}
              style={styles.productThumb}
              contentFit="cover"
            />
          ) : (
            <View style={[styles.productIconBox, { backgroundColor: palette.primarySoft }]}>
              <Ionicons name="cube-outline" size={18} color={palette.primary} />
            </View>
          )}
          <View style={styles.productInfoCol}>
            <View style={styles.nameInline}>
              <Text style={[styles.counterpartLine, { color: palette.text }]} numberOfLines={1}>
                {counterpartName}
              </Text>
              {counterpart?.is_campus_verified && (
                <Image source={KASTAMONU_UNI_LOGO} style={styles.miniLogo} contentFit="contain" />
              )}
            </View>
            <Text style={[styles.productTitleText, { color: palette.muted }]} numberOfLines={1}>
              {productTitle}
            </Text>
          </View>
        </Pressable>

        <View style={styles.topRightActions}>
          <View style={[styles.statusPill, { backgroundColor: statusBadge.bg }]}>
            <Text style={[styles.statusPillText, { color: statusBadge.text }]}>
              {statusBadge.label}
            </Text>
          </View>

          {claim.status === 'APPROVED' && !claim.is_resolved && (
            <Pressable
              onPress={() => setShowHandoverPanel((prev) => !prev)}
              style={[styles.qrToggleBtn, { backgroundColor: palette.emerald }]}>
              <Ionicons name="qr-code-outline" size={14} color="#FFFFFF" />
              <Text style={styles.qrToggleText}>
                {showHandoverPanel ? 'Gizle' : 'Teslim Kodu'}
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => setReportOpen(true)}
            hitSlop={8}
            accessibilityLabel="Sohbeti Bildir"
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: palette.crimsonSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Ionicons name="flag-outline" size={15} color={palette.crimson} />
          </Pressable>
        </View>
      </View>

      <ReportModal
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="CLAIM"
        targetId={claim.id}
        targetLabel={headerTitle}
      />

      {/* Acilir Teslim QR / Kod Dogrulama Paneli */}
      {claim.status === 'APPROVED' && !claim.is_resolved && showHandoverPanel && (
        <View
          style={[
            styles.handoverDrawer,
            { backgroundColor: palette.card, borderBottomColor: palette.border },
            cardShadow,
          ]}>
          {qrValue && claim.handover_code ? (
            <View style={styles.claimerQrBox}>
              <View style={styles.qrFrame}>
                <QRCode value={qrValue} size={130} backgroundColor="#FFFFFF" color="#0F172A" />
              </View>
              <View style={styles.qrInfoCol}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Teslim Kodun</Text>
                <Text style={[styles.codeDisplay, { color: palette.primary }]}>
                  {claim.handover_code}
                </Text>
                <Text style={[styles.meta, { color: palette.muted }]}>
                  Buluştuğunuzda bu QR kodu veya 6 haneli kodu eşyayı bulan kişiye göster.
                </Text>
              </View>
            </View>
          ) : (
            isFinder && (
              <View style={styles.finderVerifyBox}>
                <View style={styles.inlineRow}>
                  <Pressable
                    onPress={() => void openQrScanner()}
                    style={[styles.qrScanBtn, { backgroundColor: palette.primary }]}>
                    <Ionicons name="qr-code-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.actionBtnText}>QR Okut</Text>
                  </Pressable>
                  <TextInput
                    value={handoverInput}
                    onChangeText={setHandoverInput}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="6 haneli kod"
                    placeholderTextColor={palette.muted}
                    style={[
                      styles.codeInput,
                      {
                        backgroundColor: palette.inputBg,
                        borderColor: palette.border,
                        color: palette.text,
                      },
                    ]}
                  />
                  <Pressable
                    onPress={() => void handleVerifyHandover(handoverInput)}
                    disabled={busy}
                    style={[styles.verifyBtn, { backgroundColor: palette.emerald }]}>
                    <Text style={styles.actionBtnText}>Teslim Et</Text>
                  </Pressable>
                </View>
              </View>
            )
          )}
        </View>
      )}

      {/* Sohbet ve Dogrulama Akisi */}
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.chatContent}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}>
        {/* Anti-Abuse Supheli Talepci Uyarisi */}
        {isFinder && claim.claimer?.trust_warning && (
          <View
            style={[
              styles.systemCard,
              {
                backgroundColor:
                  claim.claimer.flag_status === 'RESTRICTED'
                    ? palette.crimsonSoft
                    : palette.amberSoft,
                borderColor:
                  claim.claimer.flag_status === 'RESTRICTED' ? palette.crimson : palette.amber,
              },
            ]}>
            <Text
              style={[
                styles.label,
                {
                  color:
                    claim.claimer.flag_status === 'RESTRICTED' ? palette.crimson : palette.amber,
                },
              ]}>
              Güvenlik Uyarısı
            </Text>
            <Text
              style={[
                styles.meta,
                {
                  color:
                    claim.claimer.flag_status === 'RESTRICTED' ? palette.crimson : palette.amber,
                },
              ]}>
              {claim.claimer.trust_warning}
            </Text>
          </View>
        )}

        {/* Dogrulama Sorusu & Yaniti Sistem Karti */}
        {claim.verification_question && (
          <View
            style={[
              styles.systemCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            <Text style={[styles.label, { color: palette.primary }]}>
              Sahiplik Doğrulama Sorusu
            </Text>
            <Text style={[styles.bodyText, { color: palette.text }]}>
              {claim.verification_question}
            </Text>
            <View style={[styles.answerBox, { backgroundColor: palette.inputBg }]}>
              <Text style={[styles.label, { color: palette.muted }]}>Gönderilen Yanıt:</Text>
              <Text style={[styles.answerText, { color: palette.text }]}>
                {claim.verification_answer ?? '—'}
              </Text>
            </View>
          </View>
        )}

        {/* Bulan Kisi Onay / Red Karti */}
        {isFinder && claim.status === 'PENDING' && (
          <View
            style={[
              styles.systemCard,
              { backgroundColor: palette.card, borderColor: palette.primary },
              cardShadow,
            ]}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Doğrulama yanıtı doğru mu?
            </Text>
            <Text style={[styles.meta, { color: palette.muted }]}>
              Onayladığında güvenli mesajlaşma ve teslim kodu açılır; ilan Keşfet akışından kaldırılır.
            </Text>
            <View style={styles.rowBtns}>
              <Pressable
                onPress={() => void handleReview('APPROVED')}
                disabled={busy}
                style={[styles.actionBtn, { backgroundColor: palette.emerald }]}>
                <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                <Text style={styles.actionBtnText}>Onayla & Sohbeti Aç</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleReview('REJECTED')}
                disabled={busy}
                style={[styles.actionBtn, { backgroundColor: palette.crimson }]}>
                <Ionicons name="close-circle-outline" size={17} color="#FFFFFF" />
                <Text style={styles.actionBtnText}>Reddet</Text>
              </Pressable>
            </View>
          </View>
        )}

        {!isFinder && claim.status === 'PENDING' && (
          <View
            style={[
              styles.systemCard,
              { backgroundColor: palette.amberSoft, borderColor: palette.amber },
            ]}>
            <Text style={[styles.bodyText, { color: palette.amber, fontWeight: '700' }]}>
              Doğrulama yanıtın iletildi. Karşı taraf onayladığında buradan mesajlaşabilirsin.
            </Text>
          </View>
        )}

        {/* Mesaj Baloncuklari */}
        {(claim.status === 'APPROVED' || claim.is_resolved) && (
          <>
            {messages.length === 0 ? (
              <View style={styles.emptyChatHint}>
                <Ionicons name="chatbubble-ellipses-outline" size={28} color={palette.muted} />
                <Text style={[styles.meta, { color: palette.muted, textAlign: 'center' }]}>
                  Kuzeykent Yerleşkesi içinde buluşma noktası ve saati belirlemek için ilk mesajı gönder.
                </Text>
              </View>
            ) : (
              messages.map((m) => {
                const mine = m.sender_id === profile?.id;
                return (
                  <View
                    key={m.id}
                    style={[
                      styles.bubble,
                      mine
                        ? [styles.bubbleMine, { backgroundColor: palette.primary }]
                        : [
                            styles.bubbleOther,
                            { backgroundColor: palette.card, borderColor: palette.border },
                          ],
                    ]}>
                    <Text style={[styles.bubbleText, { color: mine ? '#FFFFFF' : palette.text }]}>
                      {m.content}
                    </Text>
                    <Text
                      style={[
                        styles.bubbleTime,
                        { color: mine ? 'rgba(255,255,255,0.75)' : palette.muted },
                      ]}>
                      {formatBubbleTime(m.created_at)}
                    </Text>
                  </View>
                );
              })
            )}
          </>
        )}

        {errorMessage && (
          <View style={[styles.systemCard, { backgroundColor: palette.crimsonSoft, borderColor: palette.crimson }]}>
            <Text style={[styles.errorText, { color: palette.crimson }]}>{errorMessage}</Text>
          </View>
        )}

        {!claim.is_resolved && claim.status !== 'REJECTED' && (
          <Pressable
            onPress={handleConfirmCancelClaim}
            disabled={busy}
            style={{
              alignSelf: 'center',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: palette.crimsonSoft,
              marginTop: 6,
            }}>
            <Ionicons name="close-circle-outline" size={15} color={palette.crimson} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: palette.crimson }}>
              Talebi İptal Et (İlanı Keşfet’e Döndür)
            </Text>
          </Pressable>
        )}
      </ScrollView>

      {/* Alt Mesaj Yazma Cubugu */}
      {claim.status === 'APPROVED' && !claim.is_resolved && (
        <View
          style={[
            styles.composerBar,
            { backgroundColor: palette.card, borderTopColor: palette.border },
          ]}>
          <TextInput
            value={messageInput}
            onChangeText={setMessageInput}
            placeholder={`${counterpartName} kişisine mesaj yaz...`}
            placeholderTextColor={palette.muted}
            onSubmitEditing={() => void handleSendMessage()}
            returnKeyType="send"
            style={[
              styles.composerInput,
              {
                backgroundColor: palette.inputBg,
                borderColor: palette.border,
                color: palette.text,
              },
            ]}
          />
          <Pressable
            onPress={() => void handleSendMessage()}
            disabled={sendingMsg || !messageInput.trim()}
            style={[
              styles.sendBtn,
              {
                backgroundColor: messageInput.trim() ? palette.primary : palette.chipBg,
              },
            ]}>
            <Ionicons
              name="send"
              size={17}
              color={messageInput.trim() ? '#FFFFFF' : palette.muted}
            />
          </Pressable>
        </View>
      )}

      <Modal visible={scannerOpen} animationType="slide" onRequestClose={() => setScannerOpen(false)}>
        <View style={styles.scannerRoot}>
          <CameraView
            style={StyleSheet.absoluteFill}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={(event) => {
              if (!busy && event.data) {
                setScannerOpen(false);
                void handleVerifyHandover(event.data);
              }
            }}
          />
          <View style={styles.scannerOverlay}>
            <Text style={styles.scannerText}>Teslim QR kodunu kameraya tut</Text>
            <Pressable onPress={() => setScannerOpen(false)} style={styles.scannerClose}>
              <Text style={styles.actionBtnText}>Kapat</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topContextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  productRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  productThumb: {
    width: 38,
    height: 38,
    borderRadius: 10,
  },
  productIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfoCol: {
    flex: 1,
    gap: 1,
  },
  nameInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  counterpartLine: {
    fontSize: 13.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  miniLogo: {
    width: 15,
    height: 15,
    borderRadius: 8,
  },
  productTitleText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  qrToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  qrToggleText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  handoverDrawer: {
    padding: 14,
    borderBottomWidth: 1,
  },
  claimerQrBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  qrFrame: {
    padding: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  qrInfoCol: {
    flex: 1,
    gap: 4,
  },
  finderVerifyBox: {
    gap: 8,
  },
  qrScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 11,
  },
  codeInput: {
    flex: 1,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '700',
  },
  verifyBtn: {
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  chatContent: {
    padding: 14,
    gap: 10,
    paddingBottom: 24,
  },
  systemCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 6,
  },
  answerBox: {
    borderRadius: 11,
    padding: 10,
    gap: 2,
    marginTop: 2,
  },
  answerText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  sectionTitle: { fontSize: 14.5, fontWeight: '800' },
  meta: { fontSize: 12, lineHeight: 17 },
  label: { fontSize: 11, fontWeight: '800' },
  bodyText: { fontSize: 13.5, lineHeight: 19 },
  rowBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 11,
  },
  actionBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  codeDisplay: { fontSize: 24, fontWeight: '900', letterSpacing: 4 },
  inlineRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  emptyChatHint: {
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 13,
    paddingVertical: 9,
    gap: 3,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 5,
  },
  bubbleOther: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomLeftRadius: 5,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 19,
  },
  bubbleTime: {
    fontSize: 10,
    fontWeight: '600',
    alignSelf: 'flex-end',
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  composerInput: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 15,
    height: 44,
    fontSize: 14,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: { fontSize: 13, fontWeight: '600' },
  scannerRoot: { flex: 1, backgroundColor: '#000000' },
  scannerOverlay: { position: 'absolute', bottom: 40, left: 20, right: 20, alignItems: 'center', gap: 14 },
  scannerText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', backgroundColor: 'rgba(15,23,42,0.8)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  scannerClose: { backgroundColor: '#DC2626', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
});
