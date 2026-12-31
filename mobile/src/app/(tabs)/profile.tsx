import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KvkkConsentModal } from '@/components/ui/KvkkConsentModal';
import {
  getAppPalette,
  getCardShadow,
  KASTAMONU_UNI_LOGO,
} from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';
import {
  fetchItems,
  fetchMyClaims,
  fetchMyTrust,
  requestCampusOtp,
  verifyCampusOtp,
} from '@/services/api';
import type {
  ClaimRecord,
  ItemRecord,
  UserTrustSummary,
} from '@/types/api.types';

function getInitials(name?: string | null): string {
  if (!name) return 'KU';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProfileScreen() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();
  const {
    session,
    profile,
    isAuthenticated,
    signOut,
    updateAvatar,
    clearAvatar,
    refreshProfile,
    deleteAccount,
  } = useAuth();

  const [kvkkOpen, setKvkkOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [myItems, setMyItems] = useState<ItemRecord[]>([]);
  const [myClaims, setMyClaims] = useState<ClaimRecord[]>([]);
  const [trust, setTrust] = useState<UserTrustSummary | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const [avatarSheetOpen, setAvatarSheetOpen] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);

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
        fetchItems({ mine: true, status: 'ALL', limit: 80 }, session.access_token),
        fetchMyClaims(session.access_token),
        fetchMyTrust(session.access_token).catch(() => null),
      ]);
      setMyItems(items.filter((i) => !i.title.startsWith('Sahiplik Talebi: ')));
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

  async function pickAvatarFromSource(source: 'camera' | 'gallery') {
    setAvatarSheetOpen(false);
    setAvatarError(null);

    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Kamera İzni Gerekli', 'Profil fotoğrafı çekmek için kamera izni vermelisin.');
        return;
      }
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Galeri İzni Gerekli', 'Profil fotoğrafı seçmek için galeri izni vermelisin.');
        return;
      }
    }

    const pickerFn =
      source === 'camera'
        ? ImagePicker.launchCameraAsync
        : ImagePicker.launchImageLibraryAsync;

    const result = await pickerFn({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.55,
      base64: true,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });

    if (result.canceled || !result.assets[0]) return;
    const picked = result.assets[0];

    setUploadingAvatar(true);
    try {
      await updateAvatar({
        uri: picked.uri,
        mimeType: picked.mimeType ?? 'image/jpeg',
        fileName: picked.fileName ?? `avatar-${Date.now()}.jpg`,
        base64: picked.base64 ?? null,
      });
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : 'Profil fotoğrafı güncellenemedi.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setAvatarSheetOpen(false);
    setUploadingAvatar(true);
    setAvatarError(null);
    try {
      await clearAvatar();
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : 'Profil fotoğrafı kaldırılamadı.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSendCampusOtp() {
    if (!session?.access_token) return;
    setOtpBusy(true);
    setOtpError(null);
    try {
      const res = await requestCampusOtp(session.access_token, otpEmail.trim() || undefined);
      setOtpHint(res.demo_otp_code ? `Demo doğrulama kodu: ${res.demo_otp_code}` : res.message);
      setOtpStep('code');
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Kod gönderilemedi.');
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleConfirmCampusOtp() {
    if (!session?.access_token || otpCode.trim().length !== 6) {
      setOtpError('Lütfen 6 haneli doğrulama kodunu gir.');
      return;
    }
    setOtpBusy(true);
    setOtpError(null);
    try {
      await verifyCampusOtp(session.access_token, otpCode.trim());
      await refreshProfile();
      setOtpModalOpen(false);
      Alert.alert('Kurumsal Hesap Doğrulandı', 'Kastamonu Üniversitesi resmi rozetin tanımlandı.');
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Doğrulama başarısız.');
    } finally {
      setOtpBusy(false);
    }
  }

  const activeLostCount = myItems.filter(
    (item) => item.type === 'LOST' && item.status === 'ACTIVE'
  ).length;
  const foundAndResolvedCount = myItems.filter(
    (item) => item.type === 'FOUND' || item.status !== 'ACTIVE'
  ).length;
  const activeChatOrPendingCount = myClaims.filter(
    (c) => (c.status === 'APPROVED' && !c.is_resolved) || c.status === 'PENDING'
  ).length;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.screenHeader}>
          <Text style={[styles.title, { color: palette.text }]}>Hesabım</Text>
          {isAuthenticated && (
            <Pressable
              onPress={() => void signOut()}
              style={[styles.logoutPill, { backgroundColor: palette.crimsonSoft }]}>
              <Ionicons name="log-out-outline" size={15} color={palette.crimson} />
              <Text style={[styles.logoutText, { color: palette.crimson }]}>Çıkış Yap</Text>
            </Pressable>
          )}
        </View>

        {isAuthenticated && profile ? (
          <>
            <View
              style={[
                styles.profileCard,
                { backgroundColor: palette.card, borderColor: palette.border },
                cardShadow,
              ]}>
              <View style={styles.profileTopRow}>
                <Pressable
                  onPress={() => setAvatarSheetOpen(true)}
                  disabled={uploadingAvatar}
                  style={styles.avatarContainer}>
                  {profile.avatar_url ? (
                    <Image
                      source={{ uri: profile.avatar_url }}
                      style={styles.avatarImage}
                      contentFit="cover"
                      transition={180}
                    />
                  ) : (
                    <View style={[styles.avatarFallback, { backgroundColor: palette.primarySoft }]}>
                      <Text style={[styles.avatarInitials, { color: palette.primary }]}>
                        {getInitials(profile.full_name)}
                      </Text>
                    </View>
                  )}

                  <View style={[styles.cameraEditBadge, { backgroundColor: palette.primary }]}>
                    {uploadingAvatar ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="camera" size={13} color="#FFFFFF" />
                    )}
                  </View>
                </Pressable>

                <View style={styles.profileInfoCol}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.profileName, { color: palette.text }]} numberOfLines={1}>
                      {profile.full_name}
                    </Text>
                    {profile.is_campus_verified && (
                      <View style={styles.kuSealWrap}>
                        <Image
                          source={KASTAMONU_UNI_LOGO}
                          style={styles.kuSealImg}
                          contentFit="contain"
                        />
                      </View>
                    )}
                  </View>
                  <Text style={[styles.profileEmail, { color: palette.muted }]} numberOfLines={1}>
                    {profile.email}
                  </Text>
                  <Pressable
                    onPress={() => setAvatarSheetOpen(true)}
                    style={styles.changePhotoLink}>
                    <Ionicons name="image-outline" size={13} color={palette.primary} />
                    <Text style={[styles.changePhotoText, { color: palette.primary }]}>
                      {profile.avatar_url ? 'Fotoğrafı Değiştir' : 'Profil Fotoğrafı Ekle'}
                    </Text>
                  </Pressable>
                  {!profile.is_campus_verified && (
                    <Pressable
                      onPress={() => {
                        setOtpEmail(profile.email.includes('kastamonu.edu.tr') ? profile.email : '');
                        setOtpCode('');
                        setOtpHint(null);
                        setOtpError(null);
                        setOtpStep('email');
                        setOtpModalOpen(true);
                      }}
                      style={styles.changePhotoLink}>
                      <Ionicons name="shield-checkmark-outline" size={13} color={palette.emerald} />
                      <Text style={[styles.changePhotoText, { color: palette.emerald }]}>
                        Kurumsal E-posta Doğrula (Rozet Al)
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>

              {avatarError && (
                <View style={[styles.avatarErrorBox, { backgroundColor: palette.crimsonSoft }]}>
                  <Text style={[styles.avatarErrorText, { color: palette.crimson }]}>
                    {avatarError}
                  </Text>
                </View>
              )}

              <View style={[styles.summaryStrip, { backgroundColor: palette.inputBg, borderColor: palette.border }]}>
                <View style={styles.summaryCell}>
                  <Text style={[styles.summaryValue, { color: palette.crimson }]}>{activeLostCount}</Text>
                  <Text style={[styles.summaryLabel, { color: palette.muted }]}>Kayıp İlanı</Text>
                </View>
                <View style={[styles.summaryDivider, { backgroundColor: palette.border }]} />
                <View style={styles.summaryCell}>
                  <Text style={[styles.summaryValue, { color: palette.emerald }]}>{foundAndResolvedCount}</Text>
                  <Text style={[styles.summaryLabel, { color: palette.muted }]}>Bulunanlar</Text>
                </View>
                <View style={[styles.summaryDivider, { backgroundColor: palette.border }]} />
                <View style={styles.summaryCell}>
                  <Text style={[styles.summaryValue, { color: palette.primary }]}>{myClaims.length}</Text>
                  <Text style={[styles.summaryLabel, { color: palette.muted }]}>Sohbet</Text>
                </View>
              </View>

              {trust && (
                <View
                  style={[
                    styles.trustBox,
                    {
                      backgroundColor:
                        trust.flag_status === 'RESTRICTED'
                          ? palette.crimsonSoft
                          : trust.flag_status === 'WATCH'
                            ? palette.amberSoft
                            : palette.inputBg,
                      borderColor: palette.border,
                    },
                  ]}>
                  <View style={styles.statusRow}>
                    <View style={styles.trustLabelRow}>
                      <Ionicons
                        name="shield-checkmark"
                        size={16}
                        color={
                          trust.flag_status === 'RESTRICTED'
                            ? palette.crimson
                            : trust.flag_status === 'WATCH'
                              ? palette.amber
                              : palette.emerald
                        }
                      />
                      <Text style={[styles.trustTitle, { color: palette.text }]}>
                        Güvenilirlik Skoru: {trust.trust_score}/100
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.badgeText,
                        {
                          color:
                            trust.flag_status === 'RESTRICTED'
                              ? palette.crimson
                              : trust.flag_status === 'WATCH'
                                ? palette.amber
                                : palette.emerald,
                        },
                      ]}>
                      {trust.flag_status === 'RESTRICTED'
                        ? 'KISITLI'
                        : trust.flag_status === 'WATCH'
                          ? 'İZLEMEDE'
                          : 'GÜVENİLİR'}
                    </Text>
                  </View>

                  <View style={[styles.progressTrack, { backgroundColor: palette.chipBg }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.max(6, Math.min(100, trust.trust_score))}%`,
                          backgroundColor:
                            trust.flag_status === 'RESTRICTED'
                              ? palette.crimson
                              : trust.flag_status === 'WATCH'
                                ? palette.amber
                                : palette.emerald,
                        },
                      ]}
                    />
                  </View>

                  <Text style={[styles.trustReason, { color: palette.muted }]}>
                    Günlük talep hakkı: {trust.today_claims_count}/{trust.daily_claim_limit} · Başarılı teslim: {trust.claims_successful} · Red: {trust.claims_rejected}
                  </Text>
                </View>
              )}
            </View>

            {/* Ayri Sayfalara Acilan Modern Bolum Kartlari */}
            <View style={styles.menuSection}>
              <Text style={[styles.menuSectionTitle, { color: palette.muted }]}>
                MESAJLAR VE İLAN YÖNETİMİ
              </Text>

              {/* 1. Mesaj Kutusu */}
              <Pressable
                onPress={() => router.push('/account/messages')}
                style={({ pressed }) => [
                  styles.menuCard,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    opacity: pressed ? 0.9 : 1,
                  },
                  cardShadow,
                ]}>
                <View style={[styles.menuIconWrap, { backgroundColor: palette.primarySoft }]}>
                  <Ionicons name="chatbubbles" size={22} color={palette.primary} />
                </View>
                <View style={styles.menuTextCol}>
                  <Text style={[styles.menuTitle, { color: palette.text }]}>Mesaj Kutusu</Text>
                  <Text style={[styles.menuSub, { color: palette.muted }]} numberOfLines={1}>
                    Eşleşme sohbetlerin ve teslim doğrulamaların
                  </Text>
                </View>
                <View style={styles.menuRight}>
                  {loadingData ? (
                    <ActivityIndicator size="small" color={palette.primary} />
                  ) : (
                    <View
                      style={[
                        styles.countBadge,
                        {
                          backgroundColor:
                            activeChatOrPendingCount > 0 ? palette.primary : palette.chipBg,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.countBadgeText,
                          {
                            color:
                              activeChatOrPendingCount > 0 ? '#FFFFFF' : palette.muted,
                          },
                        ]}>
                        {myClaims.length}
                      </Text>
                    </View>
                  )}
                  <Ionicons name="chevron-forward" size={18} color={palette.muted} />
                </View>
              </Pressable>

              {/* 2. Kayip Ilaninda Olanlar */}
              <Pressable
                onPress={() => router.push('/account/my-items?tab=lost')}
                style={({ pressed }) => [
                  styles.menuCard,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    opacity: pressed ? 0.9 : 1,
                  },
                  cardShadow,
                ]}>
                <View style={[styles.menuIconWrap, { backgroundColor: palette.crimsonSoft }]}>
                  <Ionicons name="search" size={21} color={palette.crimson} />
                </View>
                <View style={styles.menuTextCol}>
                  <Text style={[styles.menuTitle, { color: palette.text }]}>
                    Kayıp İlanında Olanlar
                  </Text>
                  <Text style={[styles.menuSub, { color: palette.muted }]} numberOfLines={1}>
                    Henüz aranan aktif kayıp eşya ilanların
                  </Text>
                </View>
                <View style={styles.menuRight}>
                  <View style={[styles.countBadge, { backgroundColor: palette.crimsonSoft }]}>
                    <Text style={[styles.countBadgeText, { color: palette.crimson }]}>
                      {activeLostCount}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={palette.muted} />
                </View>
              </Pressable>

              {/* 3. Bulunanlar */}
              <Pressable
                onPress={() => router.push('/account/my-items?tab=found')}
                style={({ pressed }) => [
                  styles.menuCard,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    opacity: pressed ? 0.9 : 1,
                  },
                  cardShadow,
                ]}>
                <View style={[styles.menuIconWrap, { backgroundColor: palette.emeraldSoft }]}>
                  <Ionicons name="checkmark-done-circle" size={23} color={palette.emerald} />
                </View>
                <View style={styles.menuTextCol}>
                  <Text style={[styles.menuTitle, { color: palette.text }]}>Bulunanlar</Text>
                  <Text style={[styles.menuSub, { color: palette.muted }]} numberOfLines={1}>
                    Bulunan, teslim edilen ve bulduğun eşyalar
                  </Text>
                </View>
                <View style={styles.menuRight}>
                  <View style={[styles.countBadge, { backgroundColor: palette.emeraldSoft }]}>
                    <Text style={[styles.countBadgeText, { color: palette.emerald }]}>
                      {foundAndResolvedCount}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={palette.muted} />
                </View>
              </Pressable>
            </View>

            <View style={styles.menuSection}>
              <Text style={[styles.menuSectionTitle, { color: palette.muted }]}>
                GİZLİLİK VE KVKK
              </Text>

              <Pressable
                onPress={() => setKvkkOpen(true)}
                style={[
                  styles.menuCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                  cardShadow,
                ]}>
                <View style={[styles.menuIconWrap, { backgroundColor: palette.chipBg }]}>
                  <Ionicons name="document-text-outline" size={21} color={palette.text} />
                </View>
                <View style={styles.menuTextCol}>
                  <Text style={[styles.menuTitle, { color: palette.text }]}>
                    KVKK Aydınlatma Metni
                  </Text>
                  <Text style={[styles.menuSub, { color: palette.muted }]} numberOfLines={1}>
                    Veri güvenliği, e-posta gizliliği ve hakların
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.muted} />
              </Pressable>

              <Pressable
                disabled={deletingAccount}
                onPress={() => {
                  Alert.alert(
                    'Hesabımı Kalıcı Sil',
                    'Bu işlem geri alınamaz. Profilin, ilanların ve bildirimlerin kalıcı olarak silinecektir. Devam etmek istiyor musun?',
                    [
                      { text: 'Vazgeç', style: 'cancel' },
                      {
                        text: 'Evet, Hesabımı Sil',
                        style: 'destructive',
                        onPress: () => {
                          setDeletingAccount(true);
                          deleteAccount()
                            .then(() => {
                              Alert.alert('Hesap Silindi', 'Hesabın ve verilerin kalıcı olarak kaldırıldı.');
                            })
                            .catch((err) => {
                              Alert.alert(
                                'Hata',
                                err instanceof Error ? err.message : 'Hesap silinemedi.'
                              );
                            })
                            .finally(() => setDeletingAccount(false));
                        },
                      },
                    ]
                  );
                }}
                style={[
                  styles.menuCard,
                  { backgroundColor: palette.crimsonSoft, borderColor: palette.crimson },
                ]}>
                <View style={[styles.menuIconWrap, { backgroundColor: palette.card }]}>
                  {deletingAccount ? (
                    <ActivityIndicator size="small" color={palette.crimson} />
                  ) : (
                    <Ionicons name="trash-outline" size={20} color={palette.crimson} />
                  )}
                </View>
                <View style={styles.menuTextCol}>
                  <Text style={[styles.menuTitle, { color: palette.crimson }]}>
                    Hesabımı ve Verilerimi Kalıcı Sil
                  </Text>
                  <Text style={[styles.menuSub, { color: palette.crimson }]} numberOfLines={1}>
                    KVKK unutulma hakkı kapsamında silme
                  </Text>
                </View>
              </Pressable>
            </View>
          </>
        ) : (
          <View
            style={[
              styles.guestCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              cardShadow,
            ]}>
            <View style={styles.guestLogoCircle}>
              <Image source={KASTAMONU_UNI_LOGO} style={styles.kuSealImg} contentFit="contain" />
            </View>
            <Text style={[styles.cardTitle, { color: palette.text }]}>CampusFind Hesabına Giriş Yap</Text>
            <Text style={[styles.mutedBody, { color: palette.muted, textAlign: 'center' }]}>
              Mesaj kutunu görmek, kayıp/bulunan ilanlarını yönetmek ve profil fotoğrafı eklemek için giriş yap.
            </Text>
            <Pressable
              onPress={() => router.push('/auth')}
              style={[styles.button, { backgroundColor: palette.primary }]}>
              <Text style={styles.buttonText}>Giriş Yap / Kayıt Ol</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* Profil Fotografi Secim Modali */}
      <Modal
        visible={avatarSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAvatarSheetOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setAvatarSheetOpen(false)}>
          <Pressable
            style={[
              styles.modalSheet,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
            onPress={(e) => e.stopPropagation()}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>Profil Fotoğrafı</Text>
            <Text style={[styles.modalSub, { color: palette.muted }]}>
              Fotoğrafın otomatik kırpılıp hafif boyutta (~20 KB) kaydedilir.
            </Text>

            <Pressable
              onPress={() => void pickAvatarFromSource('camera')}
              style={[styles.sheetOption, { backgroundColor: palette.inputBg }]}>
              <Ionicons name="camera-outline" size={20} color={palette.primary} />
              <Text style={[styles.sheetOptionText, { color: palette.text }]}>Kamerayla Çek</Text>
            </Pressable>

            <Pressable
              onPress={() => void pickAvatarFromSource('gallery')}
              style={[styles.sheetOption, { backgroundColor: palette.inputBg }]}>
              <Ionicons name="images-outline" size={20} color={palette.primary} />
              <Text style={[styles.sheetOptionText, { color: palette.text }]}>Galeriden Seç</Text>
            </Pressable>

            {profile?.avatar_url && (
              <Pressable
                onPress={() => void handleRemoveAvatar()}
                style={[styles.sheetOption, { backgroundColor: palette.crimsonSoft }]}>
                <Ionicons name="trash-outline" size={20} color={palette.crimson} />
                <Text style={[styles.sheetOptionText, { color: palette.crimson }]}>
                  Mevcut Fotoğrafı Kaldır
                </Text>
              </Pressable>
            )}

            <Pressable
              onPress={() => setAvatarSheetOpen(false)}
              style={[styles.sheetCancel, { borderColor: palette.border }]}>
              <Text style={[styles.sheetCancelText, { color: palette.muted }]}>Vazgeç</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Kurumsal E-posta 6 Haneli OTP Dogrulama Modali */}
      <Modal
        visible={otpModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setOtpModalOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setOtpModalOpen(false)}>
          <Pressable
            style={[
              styles.modalSheet,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
            onPress={(e) => e.stopPropagation()}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              Kastamonu Üni. Rozet Doğrulaması
            </Text>
            <Text style={[styles.modalSub, { color: palette.muted }]}>
              `@kastamonu.edu.tr` veya `@ogr.kastamonu.edu.tr` adresine gönderilen 6 haneli kodla kurumsal rozetini etkinleştir.
            </Text>

            {otpStep === 'email' ? (
              <>
                <TextInput
                  value={otpEmail}
                  onChangeText={setOtpEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="adsoyad@ogr.kastamonu.edu.tr"
                  placeholderTextColor={palette.muted}
                  style={{
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: palette.border,
                    backgroundColor: palette.inputBg,
                    color: palette.text,
                    paddingHorizontal: 13,
                    paddingVertical: 11,
                    fontSize: 14,
                  }}
                />
                {otpError && (
                  <Text style={{ color: palette.crimson, fontSize: 12, fontWeight: '600' }}>
                    {otpError}
                  </Text>
                )}
                <Pressable
                  onPress={() => void handleSendCampusOtp()}
                  disabled={otpBusy}
                  style={[styles.button, { backgroundColor: palette.primary }]}>
                  {otpBusy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.buttonText}>6 Haneli Kod Gönder</Text>
                  )}
                </Pressable>
              </>
            ) : (
              <>
                {otpHint && (
                  <View
                    style={{
                      backgroundColor: palette.emeraldSoft,
                      borderRadius: 11,
                      padding: 10,
                    }}>
                    <Text style={{ color: palette.emerald, fontSize: 12, fontWeight: '700' }}>
                      {otpHint}
                    </Text>
                  </View>
                )}
                <TextInput
                  value={otpCode}
                  onChangeText={setOtpCode}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="123456"
                  placeholderTextColor={palette.muted}
                  style={{
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: palette.border,
                    backgroundColor: palette.inputBg,
                    color: palette.text,
                    paddingHorizontal: 13,
                    paddingVertical: 11,
                    fontSize: 18,
                    fontWeight: '800',
                    letterSpacing: 4,
                    textAlign: 'center',
                  }}
                />
                {otpError && (
                  <Text style={{ color: palette.crimson, fontSize: 12, fontWeight: '600' }}>
                    {otpError}
                  </Text>
                )}
                <Pressable
                  onPress={() => void handleConfirmCampusOtp()}
                  disabled={otpBusy}
                  style={[styles.button, { backgroundColor: palette.emerald }]}>
                  {otpBusy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.buttonText}>Kodu Doğrula ve Rozeti Etkinleştir</Text>
                  )}
                </Pressable>
              </>
            )}

            <Pressable
              onPress={() => setOtpModalOpen(false)}
              style={[styles.sheetCancel, { borderColor: palette.border }]}>
              <Text style={[styles.sheetCancelText, { color: palette.muted }]}>Kapat</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <KvkkConsentModal visible={kvkkOpen} onClose={() => setKvkkOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { padding: 16, gap: 18, paddingBottom: 38 },
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  logoutPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  logoutText: { fontSize: 12, fontWeight: '800' },
  profileCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 15,
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  avatarContainer: {
    width: 78,
    height: 78,
    borderRadius: 39,
    position: 'relative',
  },
  avatarImage: {
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  avatarFallback: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 24,
    fontWeight: '900',
  },
  cameraEditBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 27,
    height: 27,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfoCol: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  profileName: {
    fontSize: 19,
    fontWeight: '800',
    flexShrink: 1,
  },
  kuSealWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 1.5,
  },
  kuSealImg: {
    width: '100%',
    height: '100%',
  },
  profileEmail: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  changePhotoLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  changePhotoText: {
    fontSize: 12,
    fontWeight: '700',
  },
  avatarErrorBox: {
    borderRadius: 11,
    padding: 10,
  },
  avatarErrorText: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 11,
  },
  summaryCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  summaryDivider: {
    width: 1,
    height: 28,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '900',
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  trustBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 8,
  },
  trustLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  trustTitle: { fontSize: 13, fontWeight: '800' },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  trustReason: { fontSize: 11.5, fontWeight: '500' },
  menuSection: {
    gap: 10,
  },
  menuSectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginLeft: 4,
  },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    padding: 15,
    gap: 13,
  },
  menuIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextCol: {
    flex: 1,
    gap: 3,
  },
  menuTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  menuSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  countBadge: {
    minWidth: 28,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    fontSize: 12,
    fontWeight: '900',
  },
  guestCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 11,
  },
  guestLogoCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    padding: 3,
  },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  mutedBody: { fontSize: 13, lineHeight: 19 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeText: { fontSize: 11, fontWeight: '800' },
  button: {
    width: '100%',
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 12, 26, 0.58)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  modalSheet: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  modalSub: { fontSize: 12.5, lineHeight: 18, marginBottom: 4 },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  sheetOptionText: { fontSize: 14, fontWeight: '700' },
  sheetCancel: {
    marginTop: 2,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  sheetCancelText: { fontSize: 13.5, fontWeight: '700' },
});
