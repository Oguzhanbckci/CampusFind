import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

import { getAppPalette, getCardShadow } from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';
import { submitReport } from '@/services/api';
import type { ReportReason } from '@/types/api.types';

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  targetType: 'ITEM' | 'CLAIM';
  targetId: string;
  targetLabel?: string;
}

const REPORT_REASONS: { code: ReportReason; label: string }[] = [
  { code: 'SPAM_FAKE', label: 'Sahte / Spam İlan' },
  { code: 'INAPPROPRIATE', label: 'Uygunsuz Görsel veya İçerik' },
  { code: 'ABUSE_HARASSMENT', label: 'Taciz / Kötüye Kullanım' },
  { code: 'WRONG_INFO', label: 'Yanlış Bilgi' },
  { code: 'OTHER', label: 'Diğer' },
];

export function ReportModal({
  visible,
  onClose,
  targetType,
  targetId,
  targetLabel,
}: ReportModalProps) {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const { session } = useAuth();

  const [reason, setReason] = useState<ReportReason>('SPAM_FAKE');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit() {
    if (!session?.access_token) {
      Alert.alert('Giriş Gerekli', 'Bildirim göndermek için lütfen giriş yap.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await submitReport(session.access_token, {
        target_type: targetType,
        target_id: targetId,
        reason,
        details: details.trim() || null,
      });
      setDetails('');
      setReason('SPAM_FAKE');
      onClose();
      Alert.alert(
        'Bildiriminiz Alındı',
        'Şikâyet kaydınız kampüs moderasyon ekibine iletildi. Teşekkür ederiz.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Şikâyet gönderilemedi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: palette.card, borderColor: palette.border },
            cardShadow,
          ]}
          onPress={(e) => e.stopPropagation()}>
          <View style={styles.headerRow}>
            <View style={[styles.iconWrap, { backgroundColor: palette.crimsonSoft }]}>
              <Ionicons name="flag-outline" size={20} color={palette.crimson} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.text }]}>
                {targetType === 'ITEM' ? 'İlanı Şikâyet Et' : 'Sohbet / Talebi Bildir'}
              </Text>
              {targetLabel && (
                <Text style={[styles.sub, { color: palette.muted }]} numberOfLines={1}>
                  {targetLabel}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.reasonList}>
            {REPORT_REASONS.map((opt) => {
              const active = reason === opt.code;
              return (
                <Pressable
                  key={opt.code}
                  onPress={() => setReason(opt.code)}
                  style={[
                    styles.reasonChip,
                    {
                      backgroundColor: active ? palette.crimsonSoft : palette.inputBg,
                      borderColor: active ? palette.crimson : palette.border,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.reasonText,
                      { color: active ? palette.crimson : palette.text },
                    ]}>
                    {opt.label}
                  </Text>
                  {active && <Ionicons name="checkmark-circle" size={18} color={palette.crimson} />}
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={details}
            onChangeText={setDetails}
            multiline
            numberOfLines={3}
            placeholder="Ek açıklama (isteğe bağlı)..."
            placeholderTextColor={palette.muted}
            style={[
              styles.input,
              {
                backgroundColor: palette.inputBg,
                borderColor: palette.border,
                color: palette.text,
              },
            ]}
          />

          {errorMessage && (
            <Text style={[styles.errorText, { color: palette.crimson }]}>{errorMessage}</Text>
          )}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={onClose}
              style={[styles.cancelBtn, { borderColor: palette.border }]}>
              <Text style={[styles.cancelText, { color: palette.muted }]}>Vazgeç</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSubmit()}
              disabled={submitting}
              style={[styles.submitBtn, { backgroundColor: palette.crimson }]}>
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>Bildir</Text>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 12, 26, 0.58)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  sheet: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '800' },
  sub: { fontSize: 12, fontWeight: '500' },
  reasonList: { gap: 7 },
  reasonChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  reasonText: { fontSize: 13.5, fontWeight: '700' },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 72,
    textAlignVertical: 'top',
    fontSize: 13.5,
  },
  errorText: { fontSize: 12, fontWeight: '600' },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  cancelBtn: {
    flex: 1,
    borderRadius: 13,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: { fontSize: 13.5, fontWeight: '700' },
  submitBtn: {
    flex: 1,
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
});
