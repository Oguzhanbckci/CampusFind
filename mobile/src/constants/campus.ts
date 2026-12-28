import type { CampusLocation } from '@/types/api.types';

export const CAMPUS_NAME = 'Kastamonu Üniversitesi — Kuzeykent Yerleşkesi';
export const CAMPUS_SHORT_NAME = 'Kastamonu Üni. · Kuzeykent';

export const KUZEYKENT_CENTER = {
  latitude: 41.4244,
  longitude: 33.7707,
};

// Leaflet maxBounds sinir kutusu (harita bu yerleske disina cikmaz)
export const KUZEYKENT_BOUNDS = {
  southWest: [41.4185, 33.7635] as [number, number],
  northEast: [41.4305, 33.7785] as [number, number],
};

// database/002_seed_kastamonu_campus.sql ve backend/app/routers/locations.py ile birebir senkron
export const KASTAMONU_BUILDINGS: CampusLocation[] = [
  { id: 1, name: 'Rektörlük ve Öğrenci İşleri', zone_code: 'REKTOR', latitude: 41.4237, longitude: 33.7709 },
  { id: 2, name: 'Bilgehan Bilgili Merkez Kütüphanesi', zone_code: 'KUTUP', latitude: 41.42465, longitude: 33.77045 },
  { id: 3, name: 'Mühendislik ve Mimarlık Fakültesi', zone_code: 'MUHMIM', latitude: 41.4258, longitude: 33.7713 },
  { id: 4, name: 'Fen Fakültesi', zone_code: 'FEN', latitude: 41.4253, longitude: 33.7696 },
  { id: 5, name: 'Eğitim Fakültesi', zone_code: 'EGITIM', latitude: 41.42285, longitude: 33.7716 },
  { id: 6, name: 'İktisadi ve İdari Bilimler Fakültesi (İİBF)', zone_code: 'IIBF', latitude: 41.42415, longitude: 33.7721 },
  { id: 7, name: 'Orman Fakültesi', zone_code: 'ORMAN', latitude: 41.4264, longitude: 33.7699 },
  { id: 8, name: 'Sağlık Bilimleri Fakültesi', zone_code: 'SAGLIK', latitude: 41.4222, longitude: 33.7698 },
  { id: 9, name: 'İlahiyat Fakültesi', zone_code: 'ILAHIYAT', latitude: 41.42335, longitude: 33.7689 },
  { id: 10, name: 'Turizm Fakültesi', zone_code: 'TURIZM', latitude: 41.42175, longitude: 33.7711 },
  { id: 11, name: 'Merkezi Yemekhane ve Sosyal Tesisler', zone_code: 'YEMEK', latitude: 41.42485, longitude: 33.77145 },
  { id: 12, name: 'Ay Yıldız Spor ve Yaşam Merkezi', zone_code: 'SPOR', latitude: 41.4272, longitude: 33.7724 },
  { id: 13, name: 'Kastamonu Meslek Yüksekokulu (MYO)', zone_code: 'MYO', latitude: 41.4209, longitude: 33.7703 },
  { id: 14, name: 'Kastamonu Teknokent', zone_code: 'TEKNO', latitude: 41.42685, longitude: 33.7708 },
  { id: 15, name: 'Kuzeykent Kampüs Ana Ring Durağı', zone_code: 'RING', latitude: 41.42395, longitude: 33.7701 },
];

export function isKastamonuEmail(email: string): boolean {
  const cleaned = email.trim().toLowerCase();
  return cleaned.endsWith('@kastamonu.edu.tr') || cleaned.endsWith('.kastamonu.edu.tr');
}
