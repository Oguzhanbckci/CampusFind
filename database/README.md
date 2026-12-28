# Veritabanı Kurulum Rehberi (Supabase — Kastamonu Üniversitesi)

Bu klasördeki SQL dosyaları **Supabase Free Tier** (PostgreSQL + `pgvector` + Storage + Realtime) üzerinde sıfır maliyetle çalışacak şekilde hazırlanmıştır.

## Çalıştırma Sırası
1. [`001_schema.sql`](./001_schema.sql) — 7 tablo (`users`, `campus_locations`, `items`, `matches`, `claims`, `notifications`, `messages`), `vector(512)` ve Realtime yayınları.
2. [`002_seed_kastamonu_campus.sql`](./002_seed_kastamonu_campus.sql) — **Kastamonu Üniversitesi Kuzeykent Yerleşkesi**'ne ait 15 fakülte, kütüphane, sosyal tesis, MYO, Teknokent ve ring durağının OSM/Mapcarta referanslı koordinatları.
3. [`003_rls_custody_and_trust.sql`](./003_rls_custody_and_trust.sql) — **Row Level Security (RLS)** politikaları (KVKK), `items.custody_type` / `items.custody_note` emanet alanları ve `users` tablosu **güvenilirlik skoru (Anti-Abuse)** alanları.

> **Notlar:**
> - `002_seed_kastamonu_campus.sql` çalıştırılmasa bile backend'de `GET /api/v1/locations` çağrısı eksik binaları veya eski yaklaşık koordinatları otomatik olarak günceller.
> - `003_rls_custody_and_trust.sql` idempotenttir (tekrar çalıştırmak hata vermez). Backend, migration henüz çalıştırılmamışsa bile emanet ve güven skoru özelliklerini geriye dönük uyumlu şekilde degrade etmeden sürdürür; yine de canlı güvenlik (RLS) için Supabase SQL Editor'de çalıştırılması önerilir.
