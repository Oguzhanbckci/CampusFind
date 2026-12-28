import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationsContext';
import {
  fetchClaimById,
  fetchClaimMessages,
  reviewClaim,
  sendClaimMessage,
  verifyClaimHandover,
} from '@/services/api';
import { supabase } from '@/services/supabase';
import type { ClaimMessageRecord, ClaimRecord } from '@/types/api.types';

export default function ClaimDetailScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const claimId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { session, profile } = useAuth();
  const { refreshNotifications } = useNotifications();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const [claim, setClaim] = useState<ClaimRecord | null>(null);
  const [messages, setMessages] = useState<ClaimMessageRecord[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [handoverInput, setHandoverInput] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const palette = isDark
    ? {
        bg: '#0B1120',
        card: '#131C31',
        border: '#24304D',
        text: '#F8FAFC',
        muted: '#94A3B8',
        primary: '#3B82F6',
        inputBg: '#0F172A',
        okBg: '#064E3B',
        okText: '#6EE7B7',
        warnBg: '#451A03',
        warnText: '#FCD34D',
        badBg: '#450A0A',
        badText: '#FCA5A5',
        bubbleOther: '#1E293B',
      }
    : {
        bg: '#F1F5F9',
        card: '#FFFFFF',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#475569',
        primary: '#2563EB',
        inputBg: '#F8FAFC',
        okBg: '#DCFCE7',
        okText: '#166534',
        warnBg: '#FEF3C7',
        warnText: '#92400E',
        badBg: '#FEE2E2',
        badText: '#991B1B',
        bubbleOther: '#E2E8F0',
      };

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
      setErrorMessage(err instanceof Error ? err.message : 'Talep yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [claimId, loadMessages, session?.access_token]);

  useEffect(() => {
    void loadClaim();
  }, [loadClaim]);

  // Onayli sohbette Supabase Realtime + 6 saniyelik yedek yoklama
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
      await refreshNotifications(true);
      Alert.alert('Teslim Tamamlandı', 'Her iki ilan çözüldü olarak kapatıldı.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Teslim kodu doğrulanamadı.');
    } finally {
      setBusy(false);
    }
  }

  async function openQrScanner() {
    if (Platform.OS === 'web') {
      Alert.alert('Bilgi', 'Web görünümünde 6 haneli kodu elle girebilirsiniz.');
      return;
    }
    if (!cameraPermission?.granted) {
      const result = await requestCameraPermission();
      if (!result.granted) {
        Alert.alert('Kamera İzni Gerekli', 'QR kodu okutmak için kamera izni vermelisiniz.');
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
        <Text style={[styles.errorText, { color: palette.badText }]}>
          {errorMessage ?? 'Sahiplik talebi bulunamadı.'}
        </Text>
      </View>
    );
  }

  const isFinder = profile?.id === claim.finder_id;
  const qrValue = claim.handover_code
    ? `KAMPUS-HANDOVER:${claim.id}:${claim.handover_code}`
    : null;

  const badgeStyle = claim.is_resolved
    ? { bg: palette.okBg, text: palette.okText, label: 'TESLİM TAMAMLANDI' }
    : claim.status === 'APPROVED'
      ? { bg: palette.okBg, text: palette.okText, label: 'ONAYLANDI · TESLİM BEKLİYOR' }
      : claim.status === 'REJECTED'
        ? { bg: palette.badBg, text: palette.badText, label: 'REDDEDİLDİ' }
        : { bg: palette.warnBg, text: palette.warnText, label: 'BULAN KİŞİ ONAYI BEKLİYOR' };

  return (
    <ScrollView style={[styles.container, { backgroundColor: palette.bg }]} contentContainerStyle={styles.scrollContent}>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={[styles.badge, { backgroundColor: badgeStyle.bg }]}>
          <Text style={[styles.badgeText, { color: badgeStyle.text }]}>{badgeStyle.label}</Text>
        </View>
        <Text style={[styles.title, { color: palette.text }]}>
          {claim.found_item?.title ?? 'Bulundu İlanı'}
        </Text>
        <Text style={[styles.meta, { color: palette.muted }]}>
          Talep Eden: {claim.claimer?.full_name ?? 'Öğrenci'} · Bulan: {claim.finder?.full_name ?? 'Öğrenci'}
        </Text>

        {isFinder && claim.claimer?.trust_warning && (
          <View
            style={[
              styles.subBox,
              {
                backgroundColor:
                  claim.claimer.flag_status === 'RESTRICTED' ? palette.badBg : palette.warnBg,
                borderWidth: 1,
                borderColor:
                  claim.claimer.flag_status === 'RESTRICTED' ? palette.badText : palette.warnText,
              },
            ]}>
            <Text
              style={[
                styles.label,
                {
                  color:
                    claim.claimer.flag_status === 'RESTRICTED' ? palette.badText : palette.warnText,
                },
              ]}>
              Şüpheli Talepçi Uyarısı (Anti-Abuse)
            </Text>
            <Text
              style={[
                styles.bodyText,
                {
                  color:
                    claim.claimer.flag_status === 'RESTRICTED' ? palette.badText : palette.warnText,
                },
              ]}>
              {claim.claimer.trust_warning}
            </Text>
          </View>
        )}

        {claim.verification_question && (
          <View style={[styles.subBox, { backgroundColor: palette.inputBg }]}>
            <Text style={[styles.label, { color: palette.muted }]}>Gizli Doğrulama Sorusu</Text>
            <Text style={[styles.bodyText, { color: palette.text }]}>{claim.verification_question}</Text>
            <Text style={[styles.label, { color: palette.muted, marginTop: 6 }]}>Verilen Yanıt</Text>
            <Text style={[styles.bodyText, { color: palette.text, fontWeight: '700' }]}>
              {claim.verification_answer ?? '—'}
            </Text>
          </View>
        )}

        {claim.found_item && (
          <Pressable onPress={() => router.push(`/items/${claim.found_item!.id}`)}>
            <Text style={[styles.linkText, { color: palette.primary }]}>İlan detayına git →</Text>
          </Pressable>
        )}
      </View>

      {isFinder && claim.status === 'PENDING' && (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Talebi Değerlendir</Text>
          <View style={styles.rowBtns}>
            <Pressable
              onPress={() => void handleReview('APPROVED')}
              disabled={busy}
              style={[styles.actionBtn, { backgroundColor: '#059669' }]}>
              <Text style={styles.actionBtnText}>Onayla (Sohbeti Aç)</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleReview('REJECTED')}
              disabled={busy}
              style={[styles.actionBtn, { backgroundColor: '#DC2626' }]}>
              <Text style={styles.actionBtnText}>Reddet</Text>
            </Pressable>
          </View>
        </View>
      )}

      {claim.status === 'APPROVED' && !claim.is_resolved && (
        <>
          {qrValue && claim.handover_code && (
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: '#059669', alignItems: 'center' }]}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Teslim QR Kodu</Text>
              <Text style={[styles.meta, { color: palette.muted, textAlign: 'center' }]}>
                Eşyayı teslim alırken bu QR kodu veya 6 haneli kodu bulan kişiye göster.
              </Text>
              <View style={styles.qrWrap}>
                <QRCode value={qrValue} size={170} backgroundColor="#FFFFFF" color="#0F172A" />
              </View>
              <Text style={[styles.codeDisplay, { color: palette.text }]}>{claim.handover_code}</Text>
            </View>
          )}

          {isFinder && (
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.primary }]}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Teslimi Doğrula & Kapat</Text>
              <Pressable
                onPress={() => void openQrScanner()}
                style={[styles.actionBtn, { backgroundColor: palette.primary }]}>
                <Ionicons name="qr-code-outline" size={18} color="#FFFFFF" />
                <Text style={styles.actionBtnText}>Kamerayla QR Okut</Text>
              </Pressable>
              <Text style={[styles.meta, { color: palette.muted }]}>
                veya 6 haneli kodu elle gir:
              </Text>
              <View style={styles.inlineRow}>
                <TextInput
                  value={handoverInput}
                  onChangeText={setHandoverInput}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="123456"
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { flex: 1, backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                />
                <Pressable
                  onPress={() => void handleVerifyHandover(handoverInput)}
                  disabled={busy}
                  style={[styles.verifyBtn, { backgroundColor: '#059669' }]}>
                  <Text style={styles.actionBtnText}>Doğrula</Text>
                </Pressable>
              </View>
            </View>
          )}
        </>
      )}

      {(claim.status === 'APPROVED' || claim.is_resolved) && (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Güvenli Sohbet</Text>
          {messages.length === 0 ? (
            <Text style={[styles.meta, { color: palette.muted }]}>
              Kuzeykent Yerleşkesi içinde teslim yeri ve saatini belirlemek için ilk mesajı yaz.
            </Text>
          ) : (
            <View style={styles.messagesList}>
              {messages.map((m) => {
                const mine = m.sender_id === profile?.id;
                return (
                  <View
                    key={m.id}
                    style={[
                      styles.bubble,
                      {
                        alignSelf: mine ? 'flex-end' : 'flex-start',
                        backgroundColor: mine ? palette.primary : palette.bubbleOther,
                      },
                    ]}>
                    {!mine && (
                      <Text style={[styles.senderName, { color: palette.muted }]}>
                        {m.sender_name ?? 'Kullanıcı'}
                      </Text>
                    )}
                    <Text style={{ color: mine ? '#FFFFFF' : palette.text, fontSize: 13 }}>
                      {m.content}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          {!claim.is_resolved && (
            <View style={styles.inlineRow}>
              <TextInput
                value={messageInput}
                onChangeText={setMessageInput}
                placeholder="Mesaj yaz..."
                placeholderTextColor={palette.muted}
                style={[styles.input, { flex: 1, backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
              />
              <Pressable
                onPress={() => void handleSendMessage()}
                disabled={sendingMsg}
                style={[styles.sendBtn, { backgroundColor: palette.primary }]}>
                <Ionicons name="send" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          )}
        </View>
      )}

      {errorMessage && (
        <View style={[styles.card, { backgroundColor: palette.badBg, borderColor: palette.badText }]}>
          <Text style={[styles.errorText, { color: palette.badText }]}>{errorMessage}</Text>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  title: { fontSize: 19, fontWeight: '800' },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  meta: { fontSize: 12, lineHeight: 17 },
  label: { fontSize: 11, fontWeight: '700' },
  bodyText: { fontSize: 14, lineHeight: 19 },
  subBox: { borderRadius: 12, padding: 12, gap: 3 },
  linkText: { fontSize: 13, fontWeight: '700' },
  rowBtns: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, paddingVertical: 13 },
  actionBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  qrWrap: { padding: 12, backgroundColor: '#FFFFFF', borderRadius: 12 },
  codeDisplay: { fontSize: 28, fontWeight: '900', letterSpacing: 6 },
  inlineRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  verifyBtn: { borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12 },
  sendBtn: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  messagesList: { gap: 8 },
  bubble: { maxWidth: '82%', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  senderName: { fontSize: 10, fontWeight: '700' },
  errorText: { fontSize: 13, fontWeight: '600' },
  scannerRoot: { flex: 1, backgroundColor: '#000000' },
  scannerOverlay: { position: 'absolute', bottom: 40, left: 20, right: 20, alignItems: 'center', gap: 14 },
  scannerText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', backgroundColor: 'rgba(15,23,42,0.8)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  scannerClose: { backgroundColor: '#DC2626', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 999 },
});
