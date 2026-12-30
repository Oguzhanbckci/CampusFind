// backend/app/core/taxonomy.py ile birebir senkron tutulmalidir.
export interface CategoryDefinition {
  label: string;
  subcategories: Record<string, string>;
}

export const CATEGORY_TAXONOMY: Record<string, CategoryDefinition> = {
  elektronik: {
    label: 'Elektronik',
    subcategories: {
      kulaklik: 'Kulaklık',
      telefon: 'Telefon',
      sarj_aleti: 'Şarj Aleti / Kablo',
      laptop: 'Dizüstü Bilgisayar',
      powerbank: 'Powerbank',
      akilli_saat: 'Akıllı Saat / Bileklik',
    },
  },
  kisisel: {
    label: 'Kişisel Eşya',
    subcategories: {
      cuzdan: 'Cüzdan / Kartlık',
      anahtar: 'Anahtar / Anahtarlık',
      gozluk: 'Gözlük / Güneş Gözlüğü',
      kimlik_kart: 'Kimlik / Öğrenci Kartı',
      saat: 'Kol Saati',
    },
  },
  canta_giyim: {
    label: 'Çanta & Giyim',
    subcategories: {
      sirt_cantasi: 'Sırt Çantası / Çanta',
      mont: 'Mont / Ceket / Hırka',
      semsiye: 'Şemsiye',
      sapka: 'Şapka / Bere / Atkı',
    },
  },
  egitim: {
    label: 'Eğitim Materyali',
    subcategories: {
      defter_kitap: 'Defter / Kitap',
      kalemlik: 'Kalemlik / Kırtasiye',
      hesap_makinesi: 'Hesap Makinesi',
    },
  },
  diger: {
    label: 'Diğer',
    subcategories: {
      matara_termos: 'Matara / Termos',
      diger: 'Diğer Eşya',
    },
  },
};

export const COLORS: Record<string, string> = {
  siyah: 'Siyah',
  beyaz: 'Beyaz',
  koyu_gri: 'Koyu Gri',
  gri: 'Gri',
  gumus: 'Gümüş',
  lacivert: 'Lacivert',
  mavi: 'Mavi',
  turkuaz: 'Turkuaz',
  yesil: 'Yeşil',
  sari: 'Sarı',
  turuncu: 'Turuncu',
  kirmizi: 'Kırmızı',
  bordo: 'Bordo',
  pembe: 'Pembe',
  mor: 'Mor',
  bej: 'Bej',
  kahverengi: 'Kahverengi',
  altin: 'Altın',
};

export const FIELD_LABELS: Record<string, string> = {
  category: 'Kategori',
  color: 'Renk',
  location: 'Konum',
  brand_text: 'Marka / Metin',
  date: 'Tarih',
  photo: 'Görsel',
};

export const V1_WEIGHTS_SUMMARY = [
  { key: 'Kategori', weight: '%25', note: 'Ana kategori geçidi + alt kategori' },
  { key: 'Renk', weight: '%20', note: 'Aynı ve yakın renk matrisi' },
  { key: 'Konum', weight: '%20', note: 'Kuzeykent binaları Haversine mesafe' },
  { key: 'Marka / Metin', weight: '%15', note: 'Türkçe normalizasyon + RapidFuzz' },
  { key: 'Tarih', weight: '%10', note: 'Üstel zaman sönümleme' },
  { key: 'Görsel (V2)', weight: '%10 → %25', note: 'CLIP (ViT-B-32) — Faz 4' },
];

const LEGACY_MAIN_CATEGORY_ALIASES: Record<string, string> = {
  canta: 'canta_giyim',
  cuzdan_kart: 'kisisel',
};

const LEGACY_SUBCATEGORY_LABELS: Record<string, string> = {
  ogrenci_karti: 'Kimlik / Öğrenci Kartı',
  laptop_sarj: 'Şarj Aleti / Kablo',
  suluk_termos: 'Matara / Termos',
};

export function getCategoryDisplayLabel(
  mainCategory: string,
  subCategory?: string | null
): { mainLabel: string; subLabel: string | null; displayLabel: string } {
  const normalizedMain = LEGACY_MAIN_CATEGORY_ALIASES[mainCategory] ?? mainCategory;
  const catDef = CATEGORY_TAXONOMY[normalizedMain];
  const mainLabel = catDef?.label ?? mainCategory;
  const subLabel = subCategory
    ? catDef?.subcategories[subCategory] ??
      LEGACY_SUBCATEGORY_LABELS[subCategory] ??
      subCategory
    : null;
  return {
    mainLabel,
    subLabel,
    displayLabel: subLabel ?? mainLabel,
  };
}
