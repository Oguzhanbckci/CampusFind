import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { KastamonuCampusMap } from '@/components/map/KastamonuCampusMap';
import { DatePickerModal } from '@/components/ui/DatePickerModal';
import { BUILDING_SHORT_NAMES, CUSTODY_LABELS, KASTAMONU_BUILDINGS } from '@/constants/campus';
import { CATEGORY_TAXONOMY, COLORS } from '@/constants/taxonomy';
import {
  COLOR_HEX_MAP,
  getAppPalette,
  getCardShadow,
  getCategoryVisual,
} from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';
import { createItem, fetchLocations, uploadItemPhoto } from '@/services/api';
import type {
  CampusLocation,
  CustodyType,
  ItemRecord,
  ItemType,
  PhotoAssetInput,
} from '@/types/api.types';

function formatIsoDate(daysAgo = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function CreateItemScreen() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string }>();
  const { session, isAuthenticated } = useAuth();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [itemType, setItemType] = useState<ItemType>('LOST');
  const [photo, setPhoto] = useState<PhotoAssetInput | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mainCategory, setMainCategory] = useState('elektronik');
  const [subCategory, setSubCategory] = useState<string | null>('kulaklik');
  const [color, setColor] = useState<string | null>(null);
  const [brand, setBrand] = useState('');
  const [locations, setLocations] = useState<CampusLocation[]>(KASTAMONU_BUILDINGS);
  const [locationId, setLocationId] = useState<number | null>(KASTAMONU_BUILDINGS[1].id);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [floorDetail, setFloorDetail] = useState('');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [eventDate, setEventDate] = useState(formatIsoDate(0));
  const [verificationQuestion, setVerificationQuestion] = useState('');
  const [custodyType, setCustodyType] = useState<CustodyType>('WITH_FINDER');
  const [custodyNote, setCustodyNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdItem, setCreatedItem] = useState<ItemRecord | null>(null);

  const resetForm = useCallback(
    (nextType?: ItemType) => {
      if (nextType) setItemType(nextType);
      setTitle('');
      setDescription('');
      setBrand('');
      setPhoto(null);
      setMainCategory('elektronik');
      setSubCategory('kulaklik');
      setColor(null);
      setLocationId(locations[1]?.id ?? locations[0]?.id ?? KASTAMONU_BUILDINGS[1].id);
      setShowMapPicker(false);
      setFloorDetail('');
      setVerificationQuestion('');
      setCustodyType('WITH_FINDER');
      setCustodyNote('');
      setEventDate(formatIsoDate(0));
      setErrorMessage(null);
    },
    [locations]
  );

  useEffect(() => {
    fetchLocations()
      .then((data) => {
        if (data.length > 0) {
          setLocations(data);
          setLocationId(data[1]?.id ?? data[0].id);
        }
      })
      .catch(() => {
        // KASTAMONU_BUILDINGS varsayilan olarak kullanilir
      });
  }, []);

  useEffect(() => {
    if (params.type === 'LOST' || params.type === 'FOUND') {
      setCreatedItem(null);
      setItemType(params.type);
    }
  }, [params.type]);

  // Sekmeden baska bir ekrana gecildiginde basari ekrani temizlenir; geri donuldugunde form bos karsilar
  useFocusEffect(
    useCallback(() => {
      return () => {
        setCreatedItem(null);
      };
    }, [])
  );

  const currentSubcategories = CATEGORY_TAXONOMY[mainCategory]?.subcategories ?? {};

  function handleSelectMainCategory(code: string) {
    setMainCategory(code);
    setSubCategory(Object.keys(CATEGORY_TAXONOMY[code]?.subcategories ?? {})[0] ?? null);
  }

  async function pickFromGallery() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('İzin Gerekli', 'Galeriden fotoğraf seçmek için izin vermelisin.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.65,
      allowsEditing: true,
      base64: true,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPhoto({
        uri: asset.uri,
        mimeType: asset.mimeType ?? 'image/jpeg',
        fileName: asset.fileName ?? `item-${Date.now()}.jpg`,
        base64: asset.base64 ?? null,
      });
    }
  }

  async function takeWithCamera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('İzin Gerekli', 'Fotoğraf çekmek için kamera izni vermelisin.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.65,
      allowsEditing: true,
      base64: true,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPhoto({
        uri: asset.uri,
        mimeType: asset.mimeType ?? 'image/jpeg',
        fileName: asset.fileName ?? `camera-${Date.now()}.jpg`,
        base64: asset.base64 ?? null,
      });
    }
  }

  async function handleSubmit() {
    if (!session?.access_token) {
      router.push('/auth');
      return;
    }
    if (title.trim().length < 3) {
      setErrorMessage('Lütfen en az 3 karakterli bir başlık gir.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate.trim())) {
      setErrorMessage('Tarih formatı YYYY-AA-GG şeklinde olmalı (ör. 2026-12-31).');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      let uploadedPhotoUrl: string | null = null;
      if (photo) {
        const uploaded = await uploadItemPhoto(session.access_token, photo);
        uploadedPhotoUrl = uploaded.photo_url;
      }

      const cleanDesc = description.trim();
      const cleanFloor = floorDetail.trim();
      const combinedDescription = cleanFloor
        ? `[Kat/Bölüm: ${cleanFloor}]${cleanDesc ? ` ${cleanDesc}` : ''}`
        : cleanDesc || null;

      const created = await createItem(session.access_token, {
        type: itemType,
        title: title.trim(),
        description: combinedDescription,
        main_category: mainCategory,
        sub_category: subCategory,
        color,
        brand: brand.trim() || null,
        location_id: locationId,
        event_date: eventDate.trim(),
        photo_url: uploadedPhotoUrl,
        verification_question:
          itemType === 'FOUND' ? verificationQuestion.trim() || null : null,
        custody_type: itemType === 'FOUND' ? custodyType : 'WITH_FINDER',
        custody_note:
          itemType === 'FOUND' && custodyType !== 'WITH_FINDER'
            ? custodyNote.trim() || null
            : null,
      });

      resetForm('LOST');
      setCreatedItem(created);
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'İlan oluşturulurken bir hata oluştu.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleOpenCreatedDetail(targetId: string) {
    setCreatedItem(null);
    // Once ana sekmeyi Kesfet'e al ki Geri yapildiginda tekrar Ilan Ver formuna dusmesin
    router.replace('/(tabs)');
    setTimeout(() => {
      router.push(`/items/${targetId}`);
    }, 80);
  }

  function handleReturnToFeed() {
    setCreatedItem(null);
    router.replace('/(tabs)');
  }

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
        <View style={styles.authGate}>
          <View
            style={[
              styles.authGateCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              cardShadow,
            ]}>
            <View style={[styles.iconCircle, { backgroundColor: palette.primarySoft }]}>
              <Ionicons name="lock-closed-outline" size={32} color={palette.primary} />
            </View>
            <Text style={[styles.authGateTitle, { color: palette.text }]}>
              İlan vermek için giriş yap
            </Text>
            <Text style={[styles.authGateText, { color: palette.muted }]}>
              Kuzeykent Yerleşkesi’nde kayıp veya bulunan eşya ilanı oluşturmak için hesabına giriş yapmalısın.
            </Text>
            <Pressable
              onPress={() => router.push('/auth')}
              style={[styles.primaryButton, { backgroundColor: palette.primary }]}>
              <Text style={styles.primaryButtonText}>Giriş Yap / Kayıt Ol</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ---- KAYIT BASARILI ONAY EKRANI ----
  if (createdItem) {
    const isLostCreated = createdItem.type === 'LOST';
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
        <View style={styles.successWrap}>
          <View
            style={[
              styles.successCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              cardShadow,
            ]}>
            <View style={[styles.successBadgeCircle, { backgroundColor: palette.emeraldSoft }]}>
              <Ionicons name="checkmark-circle" size={46} color={palette.emerald} />
            </View>

            <Text style={[styles.successTitle, { color: palette.text }]}>
              İlanın Başarıyla Yayınlandı!
            </Text>
            <Text style={[styles.successSubtitle, { color: palette.muted }]}>
              Kaydın oluşturuldu ve Kuzeykent Yerleşkesi aktif ilanlarıyla otomatik eşleştirme taraması başlatıldı.
            </Text>

            <View
              style={[
                styles.createdPreviewBox,
                { backgroundColor: palette.inputBg, borderColor: palette.border },
              ]}>
              {createdItem.photo_url ? (
                <Image
                  source={{ uri: createdItem.photo_url }}
                  style={styles.createdThumb}
                  contentFit="cover"
                />
              ) : (
                <View
                  style={[
                    styles.createdThumbPlaceholder,
                    {
                      backgroundColor: isLostCreated ? palette.crimsonSoft : palette.emeraldSoft,
                    },
                  ]}>
                  <Ionicons
                    name={isLostCreated ? 'search' : 'gift'}
                    size={22}
                    color={isLostCreated ? palette.crimson : palette.emerald}
                  />
                </View>
              )}
              <View style={styles.createdInfoCol}>
                <Text
                  style={[
                    styles.createdTypeTag,
                    { color: isLostCreated ? palette.crimson : palette.emerald },
                  ]}>
                  {isLostCreated ? 'KAYIP İLANI' : 'SAHİBİ ARANIYOR'}
                </Text>
                <Text style={[styles.createdTitleText, { color: palette.text }]} numberOfLines={2}>
                  {createdItem.title}
                </Text>
                <Text style={[styles.createdMetaText, { color: palette.muted }]} numberOfLines={1}>
                  {createdItem.location?.name ?? 'Kuzeykent Yerleşkesi'} · {createdItem.event_date}
                </Text>
              </View>
            </View>

            <View style={styles.successActionsCol}>
              <Pressable
                onPress={() => handleOpenCreatedDetail(createdItem.id)}
                style={[styles.primaryButton, { backgroundColor: palette.primary }]}>
                <Ionicons name="sparkles-outline" size={17} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>İlanımı ve Eşleşmeleri Gör</Text>
              </Pressable>

              <Pressable
                onPress={handleReturnToFeed}
                style={[
                  styles.secondaryButton,
                  { backgroundColor: palette.chipBg, borderColor: palette.border },
                ]}>
                <Ionicons name="compass-outline" size={17} color={palette.text} />
                <Text style={[styles.secondaryButtonText, { color: palette.text }]}>
                  Keşfet Akışına Dön
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  resetForm('LOST');
                  setCreatedItem(null);
                }}
                style={styles.newFormLink}>
                <Text style={[styles.newFormLinkText, { color: palette.primary }]}>
                  + Yeni Bir İlan Daha Ver
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // ---- ILAN OLUSTURMA FORMU ----
  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.text }]}>Yeni İlan Oluştur</Text>
            <Text style={[styles.subtitle, { color: palette.muted }]}>
              Kastamonu Üniversitesi — Kuzeykent Yerleşkesi
            </Text>
          </View>

          <View style={[styles.segmentTrack, { backgroundColor: palette.trackBg }]}>
            <Pressable
              onPress={() => setItemType('LOST')}
              style={[
                styles.typeButton,
                itemType === 'LOST' && [{ backgroundColor: palette.crimson }, cardShadow],
              ]}>
              <Ionicons
                name="search"
                size={16}
                color={itemType === 'LOST' ? '#FFFFFF' : palette.muted}
              />
              <Text
                style={[
                  styles.typeButtonText,
                  { color: itemType === 'LOST' ? '#FFFFFF' : palette.muted },
                ]}>
                Eşyamı Kaybettim
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setItemType('FOUND')}
              style={[
                styles.typeButton,
                itemType === 'FOUND' && [{ backgroundColor: palette.emerald }, cardShadow],
              ]}>
              <Ionicons
                name="gift"
                size={16}
                color={itemType === 'FOUND' ? '#FFFFFF' : palette.muted}
              />
              <Text
                style={[
                  styles.typeButtonText,
                  { color: itemType === 'FOUND' ? '#FFFFFF' : palette.muted },
                ]}>
                Eşya Buldum
              </Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
              cardShadow,
            ]}>
            <Text style={[styles.label, { color: palette.text }]}>Fotoğraf (İsteğe Bağlı)</Text>
            {photo ? (
              <View style={styles.photoPreviewWrap}>
                <Image source={{ uri: photo.uri }} style={styles.photoPreview} contentFit="cover" />
                <Pressable
                  onPress={() => setPhoto(null)}
                  style={[styles.removePhotoBtn, { backgroundColor: palette.crimson }]}>
                  <Ionicons name="trash-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.removePhotoText}>Fotoğrafı Kaldır</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.photoActionRow}>
                <Pressable
                  onPress={() => void takeWithCamera()}
                  style={[
                    styles.photoBtn,
                    { backgroundColor: palette.inputBg, borderColor: palette.border },
                  ]}>
                  <Ionicons name="camera-outline" size={22} color={palette.primary} />
                  <Text style={[styles.photoBtnText, { color: palette.text }]}>Kamerayla Çek</Text>
                </Pressable>
                <Pressable
                  onPress={() => void pickFromGallery()}
                  style={[
                    styles.photoBtn,
                    { backgroundColor: palette.inputBg, borderColor: palette.border },
                  ]}>
                  <Ionicons name="images-outline" size={22} color={palette.primary} />
                  <Text style={[styles.photoBtnText, { color: palette.text }]}>Galeriden Seç</Text>
                </Pressable>
              </View>
            )}
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
              cardShadow,
            ]}>
            <Text style={[styles.label, { color: palette.text }]}>Başlık *</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder={
                itemType === 'LOST'
                  ? 'Örn: Siyah JBL kulaklık kaybettim'
                  : 'Örn: Kütüphanede siyah kablosuz kulaklık buldum'
              }
              placeholderTextColor={palette.muted}
              style={[
                styles.input,
                { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
              ]}
            />
            <Text style={[styles.label, { color: palette.text }]}>Açıklama</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              placeholder="Ayırt edici detaylar, kılıf, çizik, bulunduğu kat veya salon..."
              placeholderTextColor={palette.muted}
              style={[
                styles.input,
                styles.textArea,
                { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
              ]}
            />
            <Text style={[styles.label, { color: palette.text }]}>Marka (Opsiyonel)</Text>
            <TextInput
              value={brand}
              onChangeText={setBrand}
              placeholder="Örn: JBL, Apple, Casio, Stanley..."
              placeholderTextColor={palette.muted}
              style={[
                styles.input,
                { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
              ]}
            />
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
              cardShadow,
            ]}>
            <Text style={[styles.label, { color: palette.text }]}>Ana Kategori *</Text>
            <View style={styles.chipWrap}>
              {Object.entries(CATEGORY_TAXONOMY).map(([code, def]) => {
                const active = mainCategory === code;
                const vis = getCategoryVisual(code);
                return (
                  <Pressable
                    key={code}
                    onPress={() => handleSelectMainCategory(code)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? vis.accent : palette.chipBg,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      },
                    ]}>
                    <Ionicons name={vis.icon} size={14} color={active ? '#FFFFFF' : vis.accent} />
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                      {def.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: palette.text }]}>Alt Kategori</Text>
            <View style={styles.chipWrap}>
              {Object.entries(currentSubcategories).map(([code, label]) => {
                const active = subCategory === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setSubCategory(code)}
                    style={[
                      styles.chip,
                      { backgroundColor: active ? palette.primary : palette.chipBg },
                    ]}>
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: palette.text }]}>Renk (Opsiyonel)</Text>
            <View style={styles.chipWrap}>
              {Object.entries(COLORS).map(([code, label]) => {
                const active = color === code;
                const swatch = COLOR_HEX_MAP[code] ?? '#64748B';
                return (
                  <Pressable
                    key={code}
                    onPress={() => setColor(active ? null : code)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.primary : palette.chipBg,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      },
                    ]}>
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 5,
                        backgroundColor: swatch,
                        borderWidth: 1,
                        borderColor: code === 'beyaz' ? '#CBD5E1' : 'rgba(255,255,255,0.45)',
                      }}
                    />
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {(subCategory === 'kimlik_kart' || subCategory === 'cuzdan') && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 8,
                  borderRadius: 12,
                  padding: 11,
                  backgroundColor: palette.amberSoft,
                  borderWidth: 1,
                  borderColor: palette.amber,
                  marginTop: 4,
                }}>
                <Ionicons name="warning-outline" size={18} color={palette.amber} />
                <Text style={{ flex: 1, fontSize: 12, lineHeight: 17, color: palette.amber, fontWeight: '600' }}>
                  KVKK Uyarısı: Kimlik, öğrenci kartı veya banka kartı fotoğrafı yüklemeden önce T.C. Kimlik Numarası ve kart numaralarını kapatmanız önerilir.
                </Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
              cardShadow,
            ]}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: palette.text }]}>Kuzeykent Binası</Text>
              <Pressable
                onPress={() => setShowMapPicker((prev) => !prev)}
                style={[styles.mapToggleBtn, { borderColor: palette.primary }]}>
                <Ionicons name="map-outline" size={14} color={palette.primary} />
                <Text style={[styles.mapToggleText, { color: palette.primary }]}>
                  {showMapPicker ? 'Haritayı Gizle' : 'Haritadan Seç'}
                </Text>
              </Pressable>
            </View>

            {showMapPicker && (
              <KastamonuCampusMap
                locations={locations}
                selectedLocationId={locationId}
                onSelectLocation={(id) => setLocationId(id)}
                mode="picker"
                height={240}
              />
            )}

            <View style={styles.chipWrap}>
              {locations.map((loc) => {
                const active = locationId === loc.id;
                const shortLoc = BUILDING_SHORT_NAMES[loc.zone_code] ?? loc.name;
                return (
                  <Pressable
                    key={loc.id}
                    onPress={() => setLocationId(loc.id)}
                    style={[
                      styles.chip,
                      { backgroundColor: active ? palette.primary : palette.chipBg },
                    ]}>
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                      {shortLoc}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: palette.text }]}>Kat / Salon / Detay (Opsiyonel)</Text>
            <View style={styles.chipWrap}>
              {['Zemin Kat', '1. Kat', '2. Kat', 'Amfi / Derslik', 'Kantin', 'Giriş / Bahçe', 'Bilmiyorum'].map(
                (opt) => {
                  const active = floorDetail === opt;
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => setFloorDetail(active ? '' : opt)}
                      style={[
                        styles.chip,
                        { backgroundColor: active ? palette.primary : palette.chipBg },
                      ]}>
                      <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                        {opt}
                      </Text>
                    </Pressable>
                  );
                }
              )}
            </View>
            <TextInput
              value={floorDetail}
              onChangeText={setFloorDetail}
              placeholder="Örn: Sessiz salon, 204 nolu derslik..."
              placeholderTextColor={palette.muted}
              style={[
                styles.input,
                { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
              ]}
            />

            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: palette.text }]}>Tarih</Text>
              <Pressable
                onPress={() => setDatePickerOpen(true)}
                style={[styles.mapToggleBtn, { borderColor: palette.primary }]}>
                <Ionicons name="calendar-outline" size={14} color={palette.primary} />
                <Text style={[styles.mapToggleText, { color: palette.primary }]}>
                  Takvimden Seç
                </Text>
              </Pressable>
            </View>
            <View style={styles.chipWrap}>
              {[
                { label: 'Bugün', days: 0 },
                { label: 'Dün', days: 1 },
                { label: '2 Gün Önce', days: 2 },
                { label: '3 Gün Önce', days: 3 },
              ].map((preset) => {
                const val = formatIsoDate(preset.days);
                const active = eventDate === val;
                return (
                  <Pressable
                    key={preset.label}
                    onPress={() => setEventDate(val)}
                    style={[
                      styles.chip,
                      { backgroundColor: active ? palette.primary : palette.chipBg },
                    ]}>
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={() => setDatePickerOpen(true)}
              style={[
                styles.input,
                {
                  backgroundColor: palette.inputBg,
                  borderColor: palette.border,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                },
              ]}>
              <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>
                {eventDate}
              </Text>
              <Ionicons name="calendar" size={18} color={palette.primary} />
            </Pressable>
          </View>

          {itemType === 'FOUND' && (
            <>
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                  cardShadow,
                ]}>
                <Text style={[styles.label, { color: palette.text }]}>
                  Eşya Şu An Nerede? (Emanet Noktası)
                </Text>
                <View style={styles.chipWrap}>
                  {(['WITH_FINDER', 'BUILDING_DESK', 'CAMPUS_SECURITY'] as CustodyType[]).map((ct) => {
                    const active = custodyType === ct;
                    return (
                      <Pressable
                        key={ct}
                        onPress={() => setCustodyType(ct)}
                        style={[
                          styles.chip,
                          { backgroundColor: active ? palette.emerald : palette.chipBg },
                        ]}>
                        <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                          {CUSTODY_LABELS[ct]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {custodyType !== 'WITH_FINDER' && (
                  <TextInput
                    value={custodyNote}
                    onChangeText={setCustodyNote}
                    placeholder="Örn: Zemin kat danışma görevlisine teslim edildi"
                    placeholderTextColor={palette.muted}
                    style={[
                      styles.input,
                      { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
                    ]}
                  />
                )}
              </View>

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.card, borderColor: palette.border },
                  cardShadow,
                ]}>
                <Text style={[styles.label, { color: palette.text }]}>
                  Gizli Doğrulama Sorusu (Önerilir)
                </Text>
                <TextInput
                  value={verificationQuestion}
                  onChangeText={setVerificationQuestion}
                  placeholder="Örn: Kılıfın arkasında ne sticker'ı var?"
                  placeholderTextColor={palette.muted}
                  style={[
                    styles.input,
                    { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text },
                  ]}
                />
                <Text style={[styles.hint, { color: palette.muted }]}>
                  Gerçek sahibini doğrulamak için kullanılır; sahte talepleri önler.
                </Text>
              </View>
            </>
          )}

          {errorMessage && (
            <View style={[styles.errorBox, { backgroundColor: palette.crimsonSoft }]}>
              <Text style={[styles.errorText, { color: palette.crimson }]}>{errorMessage}</Text>
            </View>
          )}

          <Pressable
            onPress={() => void handleSubmit()}
            disabled={submitting}
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: itemType === 'LOST' ? palette.crimson : palette.emerald,
                opacity: submitting || pressed ? 0.85 : 1,
              },
            ]}>
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons
                  name={itemType === 'LOST' ? 'megaphone-outline' : 'checkmark-circle-outline'}
                  size={18}
                  color="#FFFFFF"
                />
                <Text style={styles.primaryButtonText}>
                  {itemType === 'LOST' ? 'Kayıp İlanını Yayınla' : 'Bulunan Eşya İlanını Yayınla'}
                </Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <DatePickerModal
        visible={datePickerOpen}
        selectedDate={eventDate}
        onSelectDate={setEventDate}
        onClose={() => setDatePickerOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 42 },
  header: { gap: 3 },
  title: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  subtitle: { fontSize: 12.5, fontWeight: '500' },
  segmentTrack: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  typeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 11,
    paddingVertical: 11,
  },
  typeButtonText: { fontSize: 13, fontWeight: '800' },
  card: { borderRadius: 20, borderWidth: 1, padding: 15, gap: 10 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { fontSize: 13, fontWeight: '800' },
  mapToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  mapToggleText: { fontSize: 11, fontWeight: '700' },
  hint: { fontSize: 11.5, lineHeight: 16 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7.5, borderRadius: 999 },
  chipText: { fontSize: 12, fontWeight: '700' },
  photoActionRow: { flexDirection: 'row', gap: 10 },
  photoBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  photoBtnText: { fontSize: 13, fontWeight: '700' },
  photoPreviewWrap: { gap: 9 },
  photoPreview: { width: '100%', height: 195, borderRadius: 14 },
  removePhotoBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  removePhotoText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  errorBox: { borderRadius: 14, padding: 12 },
  errorText: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  primaryButton: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' },
  secondaryButton: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryButtonText: { fontSize: 14, fontWeight: '800' },
  authGate: { flex: 1, padding: 20, justifyContent: 'center' },
  authGateCard: { borderRadius: 22, borderWidth: 1, padding: 26, alignItems: 'center', gap: 12 },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authGateTitle: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  authGateText: { fontSize: 13.5, lineHeight: 20, textAlign: 'center', marginBottom: 4 },
  successWrap: { flex: 1, padding: 18, justifyContent: 'center' },
  successCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 13,
  },
  successBadgeCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  successTitle: { fontSize: 21, fontWeight: '900', textAlign: 'center' },
  successSubtitle: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  createdPreviewBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 12,
    marginVertical: 4,
  },
  createdThumb: { width: 58, height: 58, borderRadius: 12 },
  createdThumbPlaceholder: {
    width: 58,
    height: 58,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createdInfoCol: { flex: 1, gap: 2 },
  createdTypeTag: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.4 },
  createdTitleText: { fontSize: 15, fontWeight: '800' },
  createdMetaText: { fontSize: 11.5, fontWeight: '500' },
  successActionsCol: { width: '100%', gap: 10, marginTop: 4 },
  newFormLink: { paddingVertical: 8, alignItems: 'center' },
  newFormLinkText: { fontSize: 13.5, fontWeight: '800' },
});
