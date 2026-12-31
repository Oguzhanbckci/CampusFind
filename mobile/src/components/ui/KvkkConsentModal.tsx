import { Ionicons } from '@expo/vector-icons';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { getAppPalette, getCardShadow } from '@/constants/ui-theme';

interface KvkkConsentModalProps {
  visible: boolean;
  onClose: () => void;
}

export function KvkkConsentModal({ visible, onClose }: KvkkConsentModalProps) {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);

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
            <View style={[styles.iconWrap, { backgroundColor: palette.primarySoft }]}>
              <Ionicons name="shield-checkmark-outline" size={22} color={palette.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.text }]}>KVKK Aydınlatma Metni</Text>
              <Text style={[styles.sub, { color: palette.muted }]}>
                CampusFind · Kastamonu Üniversitesi Kuzeykent
              </Text>
            </View>
          </View>

          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scrollContent}>
            <Text style={[styles.sectionHead, { color: palette.text }]}>1. Veri Sorumlusu ve Amaç</Text>
            <Text style={[styles.body, { color: palette.muted }]}>
              CampusFind, Kastamonu Üniversitesi Kuzeykent Yerleşkesi içinde kayıp ve bulunan eşyaların eşleştirilmesi ve güvenli teslimi amacıyla akademik proje kapsamında geliştirilmiştir.
            </Text>

            <Text style={[styles.sectionHead, { color: palette.text }]}>2. İşlenen Kişisel Veriler</Text>
            <Text style={[styles.body, { color: palette.muted }]}>
              Ad soyad, e-posta adresi, isteğe bağlı profil fotoğrafı, oluşturduğunuz ilan detayları, eşya fotoğrafları ve onaylı sahiplik sohbet mesajları işlenir.
            </Text>

            <Text style={[styles.sectionHead, { color: palette.text }]}>3. Gizlilik ve Güvenlik</Text>
            <Text style={[styles.body, { color: palette.muted }]}>
              E-posta adresiniz herkese açık ilan ve talep yanıtlarında paylaşılmaz. Supabase Row Level Security (RLS) ve `storage.objects` kullanıcı klasörü izolasyonuyla yetkisiz erişim engellenir.
            </Text>

            <Text style={[styles.sectionHead, { color: palette.text }]}>4. Kimlik Kartı ve Hassas Veri Uyarısı</Text>
            <Text style={[styles.body, { color: palette.muted }]}>
              Öğrenci kartı, kimlik veya cüzdan fotoğrafları yüklenmeden önce T.C. Kimlik Numarası ve kart numaralarının kapatılması kullanıcının sorumluluğundadır.
            </Text>

            <Text style={[styles.sectionHead, { color: palette.text }]}>5. Unutulma Hakkı (Hesap Silme)</Text>
            <Text style={[styles.body, { color: palette.muted }]}>
              6698 sayılı KVKK’nın 11. maddesi kapsamında istediğiniz zaman Hesabım sekmesindeki “Hesabımı ve Verilerimi Kalıcı Sil” seçeneğiyle hesabınızı ve ilişkili ilan/profil verilerinizi kalıcı olarak silebilirsiniz.
            </Text>
          </ScrollView>

          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: palette.primary }]}>
            <Text style={styles.closeBtnText}>Anladım</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 12, 26, 0.58)',
    justifyContent: 'center',
    padding: 18,
  },
  sheet: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    maxHeight: '82%',
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17.5, fontWeight: '800' },
  sub: { fontSize: 12, fontWeight: '500' },
  scrollArea: { maxHeight: 340 },
  scrollContent: { gap: 8, paddingBottom: 4 },
  sectionHead: { fontSize: 13.5, fontWeight: '800', marginTop: 4 },
  body: { fontSize: 12.5, lineHeight: 18.5 },
  closeBtn: {
    borderRadius: 13,
    paddingVertical: 12.5,
    alignItems: 'center',
    marginTop: 4,
  },
  closeBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
