import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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
import { BUILDING_SHORT_NAMES, CUSTODY_LABELS, KASTAMONU_BUILDINGS } from '@/constants/campus';
import { CATEGORY_TAXONOMY, COLORS } from '@/constants/taxonomy';
import { COLOR_HEX_MAP, getCategoryVisual } from '@/constants/ui-theme';
import { useAuth } from '@/context/AuthContext';
import { createItem, fetchLocations, uploadItemPhoto } from '@/services/api';
import type { CampusLocation, CustodyType, ItemType, PhotoAssetInput } from '@/types/api.types';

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
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string }>();
  const { session, isAuthenticated } = useAuth();

  const [itemType, setItemType] = useState<ItemType>('LOST');

  useEffect(() => {
    if (params.type === 'LOST' || params.type === 'FOUND') {
      setItemType(params.type);
    }
  }, [params.type]);
  const [photo, setPhoto] = useState<PhotoAssetInput | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mainCategory, setMainCategory] = useState('elektronik');
  const [subCategory, setSubCategory] = useState<string | null>('kulaklik');
  const [color, setColor] = useState<string | null>('siyah');
  const [brand, setBrand] = useState('');
  const [locations, setLocations] = useState<CampusLocation[]>(KASTAMONU_BUILDINGS);
  const [locationId, setLocationId] = useState<number | null>(KASTAMONU_BUILDINGS[1].id);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [eventDate, setEventDate] = useState(formatIsoDate(0));
  const [verificationQuestion, setVerificationQuestion] = useState('');
  const [custodyType, setCustodyType] = useState<CustodyType>('WITH_FINDER');
  const [custodyNote, setCustodyNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const palette = isDark
    ? {
        bg: '#0B1120',
        card: '#131C31',
        border: '#24304D',
        text: '#F8FAFC',
        muted: '#94A3B8',
        primary: '#3B82F6',
        chipBg: '#1E293B',
        inputBg: '#0F172A',
        lostColor: '#EF4444',
        foundColor: '#10B981',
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
        chipBg: '#E2E8F0',
        inputBg: '#F8FAFC',
        lostColor: '#DC2626',
        foundColor: '#059669',
        dangerBg: '#FEE2E2',
        dangerText: '#991B1B',
      };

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

  function resetForm() {
    setTitle('');
    setDescription('');
    setBrand('');
    setPhoto(null);
    setVerificationQuestion('');
    setCustodyType('WITH_FINDER');
    setCustodyNote('');
    setEventDate(formatIsoDate(0));
    setErrorMessage(null);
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
      setErrorMessage('Tarih formatı YYYY-AA-GG şeklinde olmalı (ör. 2026-12-28).');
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

      const created = await createItem(session.access_token, {
        type: itemType,
        title: title.trim(),
        description: description.trim() || null,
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

      resetForm();
      router.push(`/items/${created.id}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'İlan oluşturulurken bir hata oluştu.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
        <View style={styles.authGate}>
          <View
            style={[
              styles.authGateCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}>
            <Ionicons name="lock-closed-outline" size={38} color={palette.primary} />
            <Text style={[styles.authGateTitle, { color: palette.text }]}>
              İlan vermek için giriş yap
            </Text>
            <Text style={[styles.authGateText, { color: palette.muted }]}>
              Kuzeykent Yerleşkesi’nde kayıp veya bulundu ilanı oluşturmak için hesabına giriş yapmalısın.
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

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.text }]}>Yeni İlan Oluştur</Text>
            <Text style={[styles.subtitle, { color: palette.muted }]}>
              Kastamonu Üniversitesi — Kuzeykent Yerleşkesi
            </Text>
          </View>

          <View style={styles.typeRow}>
            <Pressable
              onPress={() => setItemType('LOST')}
              style={[
                styles.typeButton,
                {
                  backgroundColor: itemType === 'LOST' ? palette.lostColor : palette.card,
                  borderColor: itemType === 'LOST' ? palette.lostColor : palette.border,
                },
              ]}>
              <Ionicons name="search" size={18} color={itemType === 'LOST' ? '#FFFFFF' : palette.text} />
              <Text style={[styles.typeButtonText, { color: itemType === 'LOST' ? '#FFFFFF' : palette.text }]}>
                Eşyamı Kaybettim
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setItemType('FOUND')}
              style={[
                styles.typeButton,
                {
                  backgroundColor: itemType === 'FOUND' ? palette.foundColor : palette.card,
                  borderColor: itemType === 'FOUND' ? palette.foundColor : palette.border,
                },
              ]}>
              <Ionicons name="gift" size={18} color={itemType === 'FOUND' ? '#FFFFFF' : palette.text} />
              <Text style={[styles.typeButtonText, { color: itemType === 'FOUND' ? '#FFFFFF' : palette.text }]}>
                Eşya Buldum
              </Text>
            </Pressable>
          </View>

          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.label, { color: palette.text }]}>Fotoğraf (İsteğe Bağlı)</Text>
            {photo ? (
              <View style={styles.photoPreviewWrap}>
                <Image source={{ uri: photo.uri }} style={styles.photoPreview} contentFit="cover" />
                <Pressable
                  onPress={() => setPhoto(null)}
                  style={[styles.removePhotoBtn, { backgroundColor: palette.lostColor }]}>
                  <Ionicons name="trash-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.removePhotoText}>Fotoğrafı Kaldır</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.photoActionRow}>
                <Pressable
                  onPress={() => void takeWithCamera()}
                  style={[styles.photoBtn, { backgroundColor: palette.inputBg, borderColor: palette.border }]}>
                  <Ionicons name="camera-outline" size={20} color={palette.primary} />
                  <Text style={[styles.photoBtnText, { color: palette.text }]}>Kamerayla Çek</Text>
                </Pressable>
                <Pressable
                  onPress={() => void pickFromGallery()}
                  style={[styles.photoBtn, { backgroundColor: palette.inputBg, borderColor: palette.border }]}>
                  <Ionicons name="images-outline" size={20} color={palette.primary} />
                  <Text style={[styles.photoBtnText, { color: palette.text }]}>Galeriden Seç</Text>
                </Pressable>
              </View>
            )}
          </View>

          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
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
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
            />
            <Text style={[styles.label, { color: palette.text }]}>Açıklama</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              placeholder="Ayırt edici detaylar, kılıf, çizik, bulunduğu kat..."
              placeholderTextColor={palette.muted}
              style={[styles.input, styles.textArea, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
            />
            <Text style={[styles.label, { color: palette.text }]}>Marka (Opsiyonel)</Text>
            <TextInput
              value={brand}
              onChangeText={setBrand}
              placeholder="Örn: JBL, Apple, Stanley..."
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
            />
          </View>

          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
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
                    style={[styles.chip, { backgroundColor: active ? palette.primary : palette.chipBg }]}>
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: palette.text }]}>Renk</Text>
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
          </View>

          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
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
                    style={[styles.chip, { backgroundColor: active ? palette.primary : palette.chipBg }]}>
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                      {shortLoc}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: palette.text }]}>Tarih (YYYY-AA-GG)</Text>
            <View style={styles.chipWrap}>
              {[
                { label: 'Bugün', days: 0 },
                { label: 'Dün', days: 1 },
                { label: '2 Gün Önce', days: 2 },
              ].map((preset) => {
                const val = formatIsoDate(preset.days);
                const active = eventDate === val;
                return (
                  <Pressable
                    key={preset.label}
                    onPress={() => setEventDate(val)}
                    style={[styles.chip, { backgroundColor: active ? palette.primary : palette.chipBg }]}>
                    <Text style={[styles.chipText, { color: active ? '#FFFFFF' : palette.text }]}>
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={eventDate}
              onChangeText={setEventDate}
              placeholder="2026-12-28"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
            />
          </View>

          {itemType === 'FOUND' && (
            <>
              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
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
                        style={[styles.chip, { backgroundColor: active ? palette.foundColor : palette.chipBg }]}>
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
                    placeholder="Örn: Zemin kat danışma, Ali Bey'e teslim edildi"
                    placeholderTextColor={palette.muted}
                    style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                  />
                )}
              </View>

              <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
                <Text style={[styles.label, { color: palette.text }]}>
                  Gizli Doğrulama Sorusu (Önerilir)
                </Text>
                <TextInput
                  value={verificationQuestion}
                  onChangeText={setVerificationQuestion}
                  placeholder="Örn: Kılıfın arkasında ne sticker'ı var?"
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.border, color: palette.text }]}
                />
                <Text style={[styles.hint, { color: palette.muted }]}>
                  Gerçek sahibini doğrulamak için kullanılır; başkalarının eşyayı sahiplenmesini önler.
                </Text>
              </View>
            </>
          )}

          {errorMessage && (
            <View style={[styles.errorBox, { backgroundColor: palette.dangerBg }]}>
              <Text style={[styles.errorText, { color: palette.dangerText }]}>{errorMessage}</Text>
            </View>
          )}

          <Pressable
            onPress={() => void handleSubmit()}
            disabled={submitting}
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: itemType === 'LOST' ? palette.lostColor : palette.foundColor,
                opacity: submitting || pressed ? 0.8 : 1,
              },
            ]}>
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>
                {itemType === 'LOST' ? 'Kayıp İlanını Yayınla' : 'Bulundu İlanını Yayınla'}
              </Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 40 },
  header: { gap: 4 },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 13 },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, borderWidth: 1, paddingVertical: 13 },
  typeButtonText: { fontSize: 13, fontWeight: '700' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { fontSize: 13, fontWeight: '700' },
  mapToggleBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  mapToggleText: { fontSize: 11, fontWeight: '700' },
  hint: { fontSize: 11, lineHeight: 16 },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  textArea: { minHeight: 78, textAlignVertical: 'top' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999 },
  chipText: { fontSize: 12, fontWeight: '600' },
  photoActionRow: { flexDirection: 'row', gap: 10 },
  photoBtn: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 16, alignItems: 'center', justifyContent: 'center', gap: 6 },
  photoBtnText: { fontSize: 13, fontWeight: '600' },
  photoPreviewWrap: { gap: 8 },
  photoPreview: { width: '100%', height: 190, borderRadius: 12 },
  removePhotoBtn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  removePhotoText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  errorBox: { borderRadius: 12, padding: 12 },
  errorText: { fontSize: 13, lineHeight: 19 },
  primaryButton: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  authGate: { flex: 1, padding: 20, justifyContent: 'center' },
  authGateCard: { borderRadius: 18, borderWidth: 1, padding: 24, alignItems: 'center', gap: 12 },
  authGateTitle: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  authGateText: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 4 },
});
