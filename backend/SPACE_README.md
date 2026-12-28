---
title: CampusFind API
emoji: 🔎
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# CampusFind API — Kastamonu Üniversitesi Kuzeykent Yerleşkesi

Kayıp Eşya Eşleştirme ve Akıllı Bildirim Sistemi'nin FastAPI backend servisidir.

- Sağlık kontrolü: `GET /health`
- Swagger UI: `GET /docs`
- V1 Kural Tabanlı Eşleştirme: `POST /api/v1/match/preview`
- V2 Hibrit (OpenCLIP `ViT-B-32`) Eşleştirme: `POST /api/v2/match/hybrid`

> Gerekli Hugging Face Space **Secrets** değişkenleri: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
