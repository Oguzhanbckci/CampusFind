-- Kastamonu Universitesi - Kuzeykent Yerleskesi (002_seed_kastamonu_campus.sql)
-- 15 ana kampus binasi / fakulte / sosyal tesis / ulasim noktasi.
-- Calistirma: Supabase Dashboard -> SQL Editor -> yapistir ve Run.
-- Koordinat Kaynagi: OpenStreetMap / Mapcarta / Maptons / E-Sehir referanslari
-- (Rektorluk: 41.43420, 33.76524 | Bilgehan Bilgili Kutuphanesi: 41.43591, 33.76432 |
-- Orman Fak.: 41.43719, 33.76657 | Saglik Bil.: 41.43298, 33.76530 |
-- Teknokent: 41.44077, 33.76022 | Egitim Fak.: 41.42457, 33.77141).
-- Pinlerin haritada ust uste binmemesi icin en az ~110-180m ayrim korunmustur.

INSERT INTO public.campus_locations (name, zone_code, latitude, longitude)
VALUES
    ('Rektörlük ve Öğrenci İşleri', 'REKTOR', 41.43420, 33.76524),
    ('Bilgehan Bilgili Merkez Kütüphanesi', 'KUTUP', 41.43591, 33.76432),
    ('Mühendislik ve Mimarlık Fakültesi', 'MUHMIM', 41.43835, 33.76360),
    ('Fen Fakültesi', 'FEN', 41.43685, 33.76395),
    ('Eğitim Fakültesi', 'EGITIM', 41.42457, 33.77141),
    ('İktisadi ve İdari Bilimler Fakültesi (İİBF)', 'IIBF', 41.43499, 33.76695),
    ('Orman Fakültesi', 'ORMAN', 41.43719, 33.76657),
    ('Sağlık Bilimleri Fakültesi', 'SAGLIK', 41.43298, 33.76530),
    ('İlahiyat Fakültesi', 'ILAHIYAT', 41.43175, 33.76640),
    ('Turizm Fakültesi', 'TURIZM', 41.43055, 33.76755),
    ('Merkezi Yemekhane ve Sosyal Tesisler', 'YEMEK', 41.43585, 33.76605),
    ('Ay Yıldız Spor ve Yaşam Merkezi', 'SPOR', 41.43815, 33.76545),
    ('Kastamonu Meslek Yüksekokulu (MYO)', 'MYO', 41.43350, 33.76715),
    ('Kastamonu Teknokent', 'TEKNO', 41.44077, 33.76022),
    ('Kuzeykent Kampüs Ana Ring Durağı', 'RING', 41.43435, 33.76355)
ON CONFLICT (name) DO UPDATE
SET
    zone_code = EXCLUDED.zone_code,
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude;
