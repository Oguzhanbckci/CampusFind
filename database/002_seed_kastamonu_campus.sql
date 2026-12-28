-- Kastamonu Universitesi - Kuzeykent Yerleskesi (002_seed_kastamonu_campus.sql)
-- 15 ana kampus binasi / fakulte / sosyal tesis / ulasim noktasi.
-- Calistirma: Supabase Dashboard -> SQL Editor -> yapistir ve Run.
-- Not: Koordinatlar Kuzeykent Yerleskesi (41.4244 K, 33.7707 D) icindeki gercekci
-- yaklasik konumlardir; gerekirse https://harita.kastamonu.edu.tr uzerinden hassas
-- koordinatlarla guncellenebilir.

INSERT INTO public.campus_locations (name, zone_code, latitude, longitude)
VALUES
    ('Rektörlük ve Öğrenci İşleri', 'REKTOR', 41.42370, 33.77090),
    ('Bilgehan Bilgili Merkez Kütüphanesi', 'KUTUP', 41.42465, 33.77045),
    ('Mühendislik ve Mimarlık Fakültesi', 'MUHMIM', 41.42580, 33.77130),
    ('Fen Fakültesi', 'FEN', 41.42530, 33.76960),
    ('Eğitim Fakültesi', 'EGITIM', 41.42285, 33.77160),
    ('İktisadi ve İdari Bilimler Fakültesi (İİBF)', 'IIBF', 41.42415, 33.77210),
    ('Orman Fakültesi', 'ORMAN', 41.42640, 33.76990),
    ('Sağlık Bilimleri Fakültesi', 'SAGLIK', 41.42220, 33.76980),
    ('İlahiyat Fakültesi', 'ILAHIYAT', 41.42335, 33.76890),
    ('Turizm Fakültesi', 'TURIZM', 41.42175, 33.77110),
    ('Merkezi Yemekhane ve Sosyal Tesisler', 'YEMEK', 41.42485, 33.77145),
    ('Ay Yıldız Spor ve Yaşam Merkezi', 'SPOR', 41.42720, 33.77240),
    ('Kastamonu Meslek Yüksekokulu (MYO)', 'MYO', 41.42090, 33.77030),
    ('Kastamonu Teknokent', 'TEKNO', 41.42685, 33.77080),
    ('Kuzeykent Kampüs Ana Ring Durağı', 'RING', 41.42395, 33.77010)
ON CONFLICT (name) DO UPDATE
SET
    zone_code = EXCLUDED.zone_code,
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude;
