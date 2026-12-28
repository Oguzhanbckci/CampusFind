import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

import { isKastamonuEmail } from '@/constants/campus';
import { useAuth } from '@/context/AuthContext';

export default function AuthModalScreen() {
  const isDark = useColorScheme() === 'dark';
  const router = useRouter();
  const { signIn, signUp } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isKuEmail = isKastamonuEmail(email);

  const palette = isDark
    ? {
        bg: '#0B1120',
        card: '#131C31',
        border: '#24304D',
        text: '#F8FAFC',
        muted: '#94A3B8',
        primary: '#3B82F6',
        inputBg: '#0F172A',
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
        inputBg: '#F8FAFC',
        successBg: '#DCFCE7',
        successText: '#166534',
        dangerBg: '#FEE2E2',
        dangerText: '#991B1B',
      };

  async function handleSubmit() {
    if (!email.trim() || !password) {
      setErrorMessage('E-posta ve şifre zorunludur.');
      return;
    }
    if (mode === 'register' && fullName.trim().length < 2) {
      setErrorMessage('Lütfen ad soyad gir.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Şifre en az 6 karakter olmalıdır.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      if (mode === 'login') await signIn(email, password);
      else await signUp(fullName, email, password);

      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'İşlem başarısız oldu.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.segmentRow}>
          {(['login', 'register'] as const).map((key) => {
            const active = mode === key;
            return (
              <Pressable
                key={key}
                onPress={() => {
                  setMode(key);
                  setErrorMessage(null);
                }}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? palette.primary : palette.card,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}>
                <Text style={[styles.segmentText, { color: active ? '#FFFFFF' : palette.text }]}>
                  {key === 'login' ? 'Giriş Yap' : 'Kayıt Ol'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          {mode === 'register' && (
            <>
              <Text style={[styles.label, { color: palette.text }]}>Ad Soyad</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Örn: Oğuzhan B."
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
              />
            </>
          )}

          <Text style={[styles.label, { color: palette.text }]}>E-posta</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="ornek@ogr.kastamonu.edu.tr"
            placeholderTextColor={palette.muted}
            style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
          />

          {mode === 'register' && isKuEmail && (
            <View style={[styles.infoBox, { backgroundColor: palette.successBg }]}>
              <Text style={[styles.infoText, { color: palette.successText }]}>
                Kastamonu Üniversitesi e-postası algılandı — hesabına “Kastamonu Üni. Onaylı” rozeti tanımlanacak.
              </Text>
            </View>
          )}

          <Text style={[styles.label, { color: palette.text }]}>Şifre</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="En az 6 karakter"
            placeholderTextColor={palette.muted}
            style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
          />

          {errorMessage && (
            <View style={[styles.infoBox, { backgroundColor: palette.dangerBg }]}>
              <Text style={[styles.infoText, { color: palette.dangerText }]}>{errorMessage}</Text>
            </View>
          )}

          <Pressable
            onPress={() => void handleSubmit()}
            disabled={submitting}
            style={[styles.primaryButton, { backgroundColor: palette.primary, opacity: submitting ? 0.8 : 1 }]}>
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>
                {mode === 'login' ? 'Giriş Yap' : 'Hesap Oluştur'}
              </Text>
            )}
          </Pressable>

          {mode === 'register' && (
            <Text style={[styles.hint, { color: palette.muted }]}>
              Demo kolaylığı için her e-posta kabul edilir; `@kastamonu.edu.tr` ve `@ogr.kastamonu.edu.tr` hesapları onaylı rozet alır.
            </Text>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 20, gap: 16 },
  segmentRow: { flexDirection: 'row', gap: 10 },
  segmentBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  segmentText: { fontSize: 14, fontWeight: '700' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  label: { fontSize: 13, fontWeight: '700' },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14 },
  infoBox: { borderRadius: 10, padding: 10 },
  infoText: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
  primaryButton: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  hint: { fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 4 },
});
