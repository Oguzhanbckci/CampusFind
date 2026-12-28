-- Kastamonu Universitesi - Kuzeykent Yerleskesi (002_seed_kastamonu_campus.sql)
-- 15 ana kampus binasi / fakulte / sosyal tesis / ulasim noktasi.
-- Calistirma: Supabase Dashboard -> SQL Editor -> yapistir ve Run.
-- Koordinat Kaynagi: OpenStreetMap / Mapcarta / Maptons Kuzeykent Yerleskesi referanslari
-- (Rektorluk: 41.43420, 33.76524 | Bilgehan Bilgili Kutuphanesi: 41.43591, 33.76432 |
-- Teknokent: 41.44077, 33.76022 | Egitim Fak.: 41.42457, 33.77141 | MYO: 41.43333, 33.76600).
-- Kalan cevre fakulte/tesis koordinatlari yerleske plani uzerinde bu referanslara gore konumlandirilmistir.

INSERT INTO public.campus_locations (name, zone_code, latitude, longitude)
VALUES
    ('Rektörlük ve Öğrenci İşleri', 'REKTOR', 41.43420, 33.76524),
    ('Bilgehan Bilgili Merkez Kütüphanesi', 'KUTUP', 41.43591, 33.76432),
    ('Mühendislik ve Mimarlık Fakültesi', 'MUHMIM', 41.43755, 33.76340),
    ('Fen Fakültesi', 'FEN', 41.43670, 33.76510),
    ('Eğitim Fakültesi', 'EGITIM', 41.42457, 33.77141),
    ('İktisadi ve İdari Bilimler Fakültesi (İİBF)', 'IIBF', 41.43505, 33.76620),
    ('Orman Fakültesi', 'ORMAN', 41.43840, 33.76260),
    ('Sağlık Bilimleri Fakültesi', 'SAGLIK', 41.43190, 33.76690),
    ('İlahiyat Fakültesi', 'ILAHIYAT', 41.43285, 33.76590),
    ('Turizm Fakültesi', 'TURIZM', 41.43095, 33.76760),
    ('Merkezi Yemekhane ve Sosyal Tesisler', 'YEMEK', 41.43540, 33.76495),
    ('Ay Yıldız Spor ve Yaşam Merkezi', 'SPOR', 41.43730, 33.76455),
    ('Kastamonu Meslek Yüksekokulu (MYO)', 'MYO', 41.43333, 33.76600),
    ('Kastamonu Teknokent', 'TEKNO', 41.44077, 33.76022),
    ('Kuzeykent Kampüs Ana Ring Durağı', 'RING', 41.43465, 33.76470)
ON CONFLICT (name) DO UPDATE
SET
    zone_code = EXCLUDED.zone_code,
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude;
