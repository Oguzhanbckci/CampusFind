import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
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

import { KvkkConsentModal } from '@/components/ui/KvkkConsentModal';
import { isKastamonuEmail } from '@/constants/campus';
import { getAppPalette, getCardShadow, KASTAMONU_UNI_LOGO } from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export default function AuthModalScreen() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();
  const { signIn, signUp } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [kvkkOpen, setKvkkOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const heroAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(heroAnim, {
      toValue: 1,
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [heroAnim]);

  const isKuEmail = isKastamonuEmail(email);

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
    if (mode === 'register' && !kvkkAccepted) {
      setErrorMessage('Kayıt olmak için KVKK aydınlatma metnini onaylamalısın.');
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

  const translateY = heroAnim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: palette.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Animated.View
          style={[
            styles.heroBanner,
            {
              backgroundColor: palette.heroBg,
              borderColor: palette.heroBorder,
              opacity: heroAnim,
              transform: [{ translateY }],
            },
          ]}>
          <View style={styles.heroGlowRed} />
          <View style={styles.heroGlowBlue} />
          <View style={styles.logoRing}>
            <Image source={KASTAMONU_UNI_LOGO} style={styles.logoImg} contentFit="contain" />
          </View>
          <Text style={styles.heroBrand}>CampusFind</Text>
          <Text style={styles.heroCaption}>
            Kastamonu Üniversitesi · Kuzeykent Yerleşkesi{'\n'}Akıllı Kayıp Eşya Eşleştirme ve Bildirim Sistemi
          </Text>
        </Animated.View>

        <View style={[styles.segmentTrack, { backgroundColor: palette.trackBg }]}>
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
                  active && [styles.segmentBtnActive, { backgroundColor: palette.card }, cardShadow],
                ]}>
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? palette.primary : palette.muted },
                  ]}>
                  {key === 'login' ? 'Giriş Yap' : 'Yeni Hesap Oluştur'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
            cardShadow,
          ]}>
          {mode === 'register' && (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.text }]}>Ad Soyad</Text>
              <View
                style={[
                  styles.inputRow,
                  { backgroundColor: palette.inputBg, borderColor: palette.border },
                ]}>
                <Ionicons name="person-outline" size={18} color={palette.muted} />
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Örn: Oğuzhan Bıçakcı"
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { color: palette.text }]}
                />
              </View>
            </View>
          )}

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: palette.text }]}>E-posta Adresi</Text>
            <View
              style={[
                styles.inputRow,
                { backgroundColor: palette.inputBg, borderColor: palette.border },
              ]}>
              <Ionicons name="mail-outline" size={18} color={palette.muted} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="ornek@ogr.kastamonu.edu.tr"
                placeholderTextColor={palette.muted}
                style={[styles.input, { color: palette.text }]}
              />
            </View>
          </View>

          {isKuEmail && (
            <View style={[styles.kuBadgeStrip, { backgroundColor: palette.emeraldSoft }]}>
              <Image source={KASTAMONU_UNI_LOGO} style={styles.miniKuLogo} contentFit="contain" />
              <Text style={[styles.infoText, { color: palette.emerald }]}>
                Kastamonu Üniversitesi kurumsal hesabı algılandı — resmi üniversite rozeti tanımlanacak.
              </Text>
            </View>
          )}

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: palette.text }]}>Şifre</Text>
            <View
              style={[
                styles.inputRow,
                { backgroundColor: palette.inputBg, borderColor: palette.border },
              ]}>
              <Ionicons name="lock-closed-outline" size={18} color={palette.muted} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="En az 6 karakter"
                placeholderTextColor={palette.muted}
                style={[styles.input, { color: palette.text }]}
              />
              <Pressable onPress={() => setShowPassword((prev) => !prev)} hitSlop={8}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color={palette.muted}
                />
              </Pressable>
            </View>
          </View>

          {mode === 'register' && (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 9 }}>
              <Pressable
                onPress={() => setKvkkAccepted((prev) => !prev)}
                hitSlop={8}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  borderWidth: 1.5,
                  borderColor: kvkkAccepted ? palette.primary : palette.muted,
                  backgroundColor: kvkkAccepted ? palette.primary : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: 1,
                }}>
                {kvkkAccepted && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
              </Pressable>
              <Text style={{ flex: 1, fontSize: 12, lineHeight: 17, color: palette.muted }}>
                <Text
                  onPress={() => setKvkkOpen(true)}
                  style={{ color: palette.primary, fontWeight: '700', textDecorationLine: 'underline' }}>
                  KVKK Aydınlatma Metni
                </Text>
                ’ni okudum; verilerimin kayıp eşya eşleştirme kapsamında işlenmesini onaylıyorum.
              </Text>
            </View>
          )}

          {errorMessage && (
            <View style={[styles.infoBox, { backgroundColor: palette.crimsonSoft }]}>
              <Ionicons name="alert-circle-outline" size={17} color={palette.crimson} />
              <Text style={[styles.infoText, { color: palette.crimson }]}>{errorMessage}</Text>
            </View>
          )}

          <Pressable
            onPress={() => void handleSubmit()}
            disabled={submitting}
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: palette.primary,
                opacity: submitting || pressed ? 0.85 : 1,
              },
            ]}>
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.primaryButtonText}>
                  {mode === 'login' ? 'Hesabıma Giriş Yap' : 'Kayıt Ol ve Başla'}
                </Text>
                <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
              </>
            )}
          </Pressable>

          {mode === 'register' && (
            <Text style={[styles.hint, { color: palette.muted }]}>
              Sunum kolaylığı için tüm e-postalarla kayıt açıktır; `@kastamonu.edu.tr` ve `@ogr.kastamonu.edu.tr` hesaplarına üniversite logosu rozeti verilir.
            </Text>
          )}
        </View>
      </ScrollView>

      <KvkkConsentModal visible={kvkkOpen} onClose={() => setKvkkOpen(false)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 18, gap: 16, paddingBottom: 36 },
  heroBanner: {
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  heroGlowRed: {
    position: 'absolute',
    top: -60,
    right: -50,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(220, 38, 38, 0.22)',
  },
  heroGlowBlue: {
    position: 'absolute',
    bottom: -60,
    left: -50,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(37, 99, 235, 0.22)',
  },
  logoRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    padding: 3,
    marginBottom: 2,
  },
  logoImg: { width: '100%', height: '100%' },
  heroBrand: { color: '#FFFFFF', fontSize: 24, fontWeight: '900', letterSpacing: -0.4 },
  heroCaption: {
    color: '#CBD5E1',
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    fontWeight: '500',
  },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: 'center',
  },
  segmentBtnActive: {},
  segmentText: { fontSize: 13.5, fontWeight: '800' },
  card: { borderRadius: 22, borderWidth: 1, padding: 18, gap: 13 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12.5, fontWeight: '700' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 13,
    height: 48,
  },
  input: { flex: 1, fontSize: 14, height: '100%' },
  kuBadgeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 12,
    padding: 10,
  },
  miniKuLogo: { width: 24, height: 24, borderRadius: 12 },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    padding: 11,
  },
  infoText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  primaryButton: {
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  hint: { fontSize: 11.5, lineHeight: 16, textAlign: 'center', marginTop: 2 },
});
