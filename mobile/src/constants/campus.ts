import type { CampusLocation, CustodyType } from '@/types/api.types';

export const CAMPUS_NAME = 'Kastamonu Üniversitesi — Kuzeykent Yerleşkesi';
export const CAMPUS_SHORT_NAME = 'Kastamonu Üni. · Kuzeykent';

// OSM / Mapcarta Kuzeykent Yerleskesi merkezi
export const KUZEYKENT_CENTER = {
  latitude: 41.4355,
  longitude: 33.7645,
};

// Leaflet maxBounds sinir kutusu (Egitim Fak. ve Teknokent dahil Kuzeykent siniri)
export const KUZEYKENT_BOUNDS = {
  southWest: [41.4230, 33.7550] as [number, number],
  northEast: [41.4440, 33.7750] as [number, number],
};

// database/002_seed_kastamonu_campus.sql ve backend/app/routers/locations.py ile birebir senkron
export const KASTAMONU_BUILDINGS: CampusLocation[] = [
  { id: 1, name: 'Rektörlük ve Öğrenci İşleri', zone_code: 'REKTOR', latitude: 41.4342, longitude: 33.76524 },
  { id: 2, name: 'Bilgehan Bilgili Merkez Kütüphanesi', zone_code: 'KUTUP', latitude: 41.43591, longitude: 33.76432 },
  { id: 3, name: 'Mühendislik ve Mimarlık Fakültesi', zone_code: 'MUHMIM', latitude: 41.43755, longitude: 33.7634 },
  { id: 4, name: 'Fen Fakültesi', zone_code: 'FEN', latitude: 41.4367, longitude: 33.7651 },
  { id: 5, name: 'Eğitim Fakültesi', zone_code: 'EGITIM', latitude: 41.42457, longitude: 33.77141 },
  { id: 6, name: 'İktisadi ve İdari Bilimler Fakültesi (İİBF)', zone_code: 'IIBF', latitude: 41.43505, longitude: 33.7662 },
  { id: 7, name: 'Orman Fakültesi', zone_code: 'ORMAN', latitude: 41.4384, longitude: 33.7626 },
  { id: 8, name: 'Sağlık Bilimleri Fakültesi', zone_code: 'SAGLIK', latitude: 41.4319, longitude: 33.7669 },
  { id: 9, name: 'İlahiyat Fakültesi', zone_code: 'ILAHIYAT', latitude: 41.43285, longitude: 33.7659 },
  { id: 10, name: 'Turizm Fakültesi', zone_code: 'TURIZM', latitude: 41.43095, longitude: 33.7676 },
  { id: 11, name: 'Merkezi Yemekhane ve Sosyal Tesisler', zone_code: 'YEMEK', latitude: 41.4354, longitude: 33.76495 },
  { id: 12, name: 'Ay Yıldız Spor ve Yaşam Merkezi', zone_code: 'SPOR', latitude: 41.4373, longitude: 33.76455 },
  { id: 13, name: 'Kastamonu Meslek Yüksekokulu (MYO)', zone_code: 'MYO', latitude: 41.43333, longitude: 33.766 },
  { id: 14, name: 'Kastamonu Teknokent', zone_code: 'TEKNO', latitude: 41.44077, longitude: 33.76022 },
  { id: 15, name: 'Kuzeykent Kampüs Ana Ring Durağı', zone_code: 'RING', latitude: 41.43465, longitude: 33.7647 },
];

export const CUSTODY_LABELS: Record<CustodyType, string> = {
  WITH_FINDER: 'Eşya Bende',
  BUILDING_DESK: 'Bina Danışmasına Bıraktım',
  CAMPUS_SECURITY: 'Kampüs Güvenliğine Bıraktım',
};

export const CUSTODY_BADGE_SHORT: Record<CustodyType, string> = {
  WITH_FINDER: 'Bulanda',
  BUILDING_DESK: 'Danışmada',
  CAMPUS_SECURITY: 'Güvenlikte',
};

export function isKastamonuEmail(email: string): boolean {
  const cleaned = email.trim().toLowerCase();
  return cleaned.endsWith('@kastamonu.edu.tr') || cleaned.endsWith('.kastamonu.edu.tr');
}
