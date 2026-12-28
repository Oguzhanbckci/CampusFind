import type { CampusLocation, CustodyType } from '@/types/api.types';

export const CAMPUS_NAME = 'Kastamonu Üniversitesi — Kuzeykent Yerleşkesi';
export const CAMPUS_SHORT_NAME = 'Kastamonu Üni. · Kuzeykent';

// OSM / Mapcarta / E-Sehir Kuzeykent Yerleskesi merkezi
export const KUZEYKENT_CENTER = {
  latitude: 41.4354,
  longitude: 33.7653,
};

// Leaflet maxBounds sinir kutusu (Egitim Fak. ve Teknokent dahil Kuzeykent siniri)
export const KUZEYKENT_BOUNDS = {
  southWest: [41.4220, 33.7540] as [number, number],
  northEast: [41.4435, 33.7760] as [number, number],
};

// database/002_seed_kastamonu_campus.sql ve backend/app/routers/locations.py ile birebir senkron
export const KASTAMONU_BUILDINGS: CampusLocation[] = [
  { id: 1, name: 'Rektörlük ve Öğrenci İşleri', zone_code: 'REKTOR', latitude: 41.4342, longitude: 33.76524 },
  { id: 2, name: 'Bilgehan Bilgili Merkez Kütüphanesi', zone_code: 'KUTUP', latitude: 41.43591, longitude: 33.76432 },
  { id: 3, name: 'Mühendislik ve Mimarlık Fakültesi', zone_code: 'MUHMIM', latitude: 41.43835, longitude: 33.7636 },
  { id: 4, name: 'Fen Fakültesi', zone_code: 'FEN', latitude: 41.43685, longitude: 33.76395 },
  { id: 5, name: 'Eğitim Fakültesi', zone_code: 'EGITIM', latitude: 41.42457, longitude: 33.77141 },
  { id: 6, name: 'İktisadi ve İdari Bilimler Fakültesi (İİBF)', zone_code: 'IIBF', latitude: 41.43499, longitude: 33.76695 },
  { id: 7, name: 'Orman Fakültesi', zone_code: 'ORMAN', latitude: 41.43719, longitude: 33.76657 },
  { id: 8, name: 'Sağlık Bilimleri Fakültesi', zone_code: 'SAGLIK', latitude: 41.43298, longitude: 33.7653 },
  { id: 9, name: 'İlahiyat Fakültesi', zone_code: 'ILAHIYAT', latitude: 41.43175, longitude: 33.7664 },
  { id: 10, name: 'Turizm Fakültesi', zone_code: 'TURIZM', latitude: 41.43055, longitude: 33.76755 },
  { id: 11, name: 'Merkezi Yemekhane ve Sosyal Tesisler', zone_code: 'YEMEK', latitude: 41.43585, longitude: 33.76605 },
  { id: 12, name: 'Ay Yıldız Spor ve Yaşam Merkezi', zone_code: 'SPOR', latitude: 41.43815, longitude: 33.76545 },
  { id: 13, name: 'Kastamonu Meslek Yüksekokulu (MYO)', zone_code: 'MYO', latitude: 41.4335, longitude: 33.76715 },
  { id: 14, name: 'Kastamonu Teknokent', zone_code: 'TEKNO', latitude: 41.44077, longitude: 33.76022 },
  { id: 15, name: 'Kuzeykent Kampüs Ana Ring Durağı', zone_code: 'RING', latitude: 41.43435, longitude: 33.76355 },
];

export const BUILDING_SHORT_NAMES: Record<string, string> = {
  REKTOR: 'Rektörlük',
  KUTUP: 'Kütüphane',
  MUHMIM: 'Mühendislik',
  FEN: 'Fen Fak.',
  EGITIM: 'Eğitim Fak.',
  IIBF: 'İİBF',
  ORMAN: 'Orman Fak.',
  SAGLIK: 'Sağlık Bil.',
  ILAHIYAT: 'İlahiyat',
  TURIZM: 'Turizm Fak.',
  YEMEK: 'Yemekhane',
  SPOR: 'Ay Yıldız Spor',
  MYO: 'MYO',
  TEKNO: 'Teknokent',
  RING: 'Ring Durağı',
};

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
