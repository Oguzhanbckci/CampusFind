# Veritabanı Kurulum Rehberi (Supabase — Kastamonu Üniversitesi)

Bu klasördeki SQL dosyaları **Supabase Free Tier** (PostgreSQL + `pgvector` + Storage + Realtime) üzerinde sıfır maliyetle çalışacak şekilde hazırlanmıştır.

## Dosyalar
- [`001_schema.sql`](./001_schema.sql) — 7 tablo (`users`, `campus_locations`, `items`, `matches`, `claims`, `notifications`, `messages`), `vector(512)` ve Realtime yayınları.
- [`002_seed_kastamonu_campus.sql`](./002_seed_kastamonu_campus.sql) — **Kastamonu Üniversitesi Kuzeykent Yerleşkesi**'ne ait 15 fakülte, kütüphane, sosyal tesis, MYO, Teknokent ve ring durağı.

> **Not:** Daha önce eski demo seed'i çalıştırdıysan sorun değil; backend'de `GET /api/v1/locations` ilk çağrıldığında 15 Kuzeykent binasını otomatik `upsert` eder (ve istersen `002_seed_kastamonu_campus.sql` dosyasını SQL Editor'de bir kez çalıştırman yeterlidir).
