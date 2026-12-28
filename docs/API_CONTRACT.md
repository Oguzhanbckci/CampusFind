# API Sözleşmesi (`docs/API_CONTRACT.md`)

**Base URL (Lokal Geliştirme):** `http://<PC_YEREL_IP>:8000`  
**Swagger UI:** `http://localhost:8000/docs`  
**Üretim (Hafta 9):** Hugging Face Spaces URL

---

## 1. Aktif Uç Noktalar (Faz 0–3 — Kastamonu Üniversitesi Kuzeykent)

### `GET /health`
Servisin ayakta olup olmadığını, Supabase durumunu ve aktif eşleştirme motorunu döner.
```json
{
  "status": "ok",
  "service": "Kampüs Kayıp Eşya Eşleştirme API",
  "version": "0.1.0",
  "matching_engine": "v1_rule",
  "supabase_configured": true
}
```

### `GET /api/v1/taxonomy`
Backend ile senkron Türkçe kategori, alt kategori ve renk sözlüğünü döner.

### `GET /api/v1/locations` & `POST /api/v1/locations/sync-kastamonu`
Kastamonu Üniversitesi Kuzeykent Yerleşkesi'ndeki **15 ana binayı** döner. Veritabanında eski demo verisi varsa 15 Kuzeykent binasını otomatik `upsert` edip yalnızca bunları listeler (eski FK bağlantıları bozulmaz).

### `POST /api/v1/claims` *(Bearer JWT gerekli, `201 Created`)*
`match_id` veya `found_item_id` ile sahiplik doğrulama talebi açar. Bulunan ilanda gizli doğrulama sorusu varsa `verification_answer` zorunludur (`422`).

### `GET /api/v1/claims` & `GET /api/v1/claims/{id}` *(Bearer JWT gerekli)*
Yalnızca talep sahibi veya eşyayı bulan kişi erişebilir. `handover_code` teslim tamamlanana kadar yalnızca talep eden (kaybeden) kişiye gösterilir.

### `PATCH /api/v1/claims/{id}/review` *(Bearer JWT gerekli, sadece bulan kişi)*
`{ "decision": "APPROVED" | "REJECTED" }`. Onayda 6 haneli teslim kodu üretir, `matches` → `CONFIRMED`, `found_item` → `CLAIMED` yapılır.

### `GET /api/v1/claims/{id}/messages` & `POST /api/v1/claims/{id}/messages` *(Bearer JWT gerekli)*
Yalnızca onaylanmış (`APPROVED`) taleplerde taraflar arası güvenli sohbeti sağlar.

### `POST /api/v1/claims/{id}/handover` *(Bearer JWT gerekli, sadece bulan kişi)*
`{ "code": "482915" }` veya QR metni (`KAMPUS-HANDOVER:<claim_id>:482915`) doğrular; eşleşirse iki ilanı birden `RESOLVED` olarak kapatır.

### `GET /api/v1/stats/hotspots`
Kastamonu Üniversitesi Kuzeykent Yerleşkesi genel özetini (`total_active_lost`, `total_active_found`, `total_resolved`, `total_matches`, `resolution_rate_percent`, `avg_resolution_hours`), **15 bina bazlı yoğunluk sıralamasını (`hotspots`)** ve **kategori bazlı dağılımı (`top_categories`)** döner.

### `POST /api/v1/match/preview`

### `POST /api/v1/auth/register` (`201 Created`)
Supabase Auth kullanıcısını `email_confirm=True` ile oluşturur ve `public.users` tablosuna senkronize eder. E-posta `.edu.tr` ile bitiyorsa `is_campus_verified: true` atanır.
```json
{
  "full_name": "Ali Yılmaz",
  "email": "ali@ogr.ornek.edu.tr",
  "password": "Password123"
}
```

### `GET /api/v1/auth/me` *(Bearer JWT gerekli)*
Giriş yapmış kullanıcının `UserProfile` kaydını (`trust_score` ve `flag_status` dahil) döner.

### `GET /api/v1/auth/trust` *(Bearer JWT gerekli)*
Anti-Abuse güvenilirlik puanı detayını (`trust_score`, `flag_status`, `abuse_risk`, `claims_total`, `claims_rejected`, `claims_successful`, `daily_claim_limit`, `today_claims_count`, `reason`) döner.

> **KVKK Gizlilik Kuralı (A3):** Herkese açık ilan (`ItemOut.owner`) ve sahiplik talebi (`ClaimOut.claimer`/`finder`) yanıtlarında `email` alanı döndürülmez; yalnızca ad-soyad ve `is_campus_verified` rozeti paylaşılır.

### `POST /api/v1/items/upload-photo` *(Bearer JWT gerekli, `multipart/form-data`)*
`file` alanındaki görseli `Pillow` ile EXIF yön düzeltmesi yapıp en fazla `1280×1280` JPEG (`quality=82`) formatına çevirir, `item-photos` bucket'ına yükler (`bucket` yoksa public olarak oluşturur).
```json
{
  "photo_url": "https://PROJECT.supabase.co/storage/v1/object/public/item-photos/<user_id>/<uuid>.jpg",
  "storage_path": "<user_id>/<uuid>.jpg"
}
```

### `POST /api/v1/items` *(Bearer JWT gerekli, `201 Created`)*
Yeni `LOST` veya `FOUND` ilanı oluşturur. `verification_question` yalnızca `FOUND` ilanlarında saklanır (`LOST` ise `null` yapılır).
```json
{
  "type": "FOUND",
  "title": "Kütüphanede siyah kablosuz kulaklık buldum",
  "description": "Sessiz salonda masa üzerinde bulundu",
  "main_category": "elektronik",
  "sub_category": "kulaklik",
  "color": "siyah",
  "brand": null,
  "location_id": 1,
  "event_date": "2026-12-28",
  "photo_url": null,
  "verification_question": "Kılıfın arkasında ne sticker'ı var?"
}
```

### `GET /api/v1/items`
İlan listesini filtreli döner.
- Query parametreleri: `type` (`LOST`|`FOUND`), `main_category`, `location_id`, `status` (`ACTIVE`|`CLAIMED`|`RESOLVED`|`ALL`, varsayılan `ACTIVE`), `q` (Türkçe normalize metin araması), `mine` (`true` ise Bearer JWT zorunlu), `limit` (`1..100`, varsayılan `50`).

### `GET /api/v1/items/{id}`
Tek ilan detayını (`location`, `custody_type`, `custody_note` ve e-postasız `owner` bilgileri dahil) döner.

### `PATCH /api/v1/items/{id}` *(Bearer JWT gerekli, sadece ilan sahibi)*
Başlık, açıklama, kategori, renk, marka, konum, tarih, fotoğraf, doğrulama sorusu ve emanet bilgisini (`custody_type` / `custody_note`) günceller. İlan `ACTIVE` ise otomatik eşleştirme yeniden çalıştırılır.

### `DELETE /api/v1/items/{id}` *(Bearer JWT gerekli, sadece ilan sahibi)*
İlanı kalıcı olarak siler ve `{ "deleted": true, "id": "..." }` döner.

### `PATCH /api/v1/items/{id}/status` *(Bearer JWT gerekli, sadece ilan sahibi)*
İlan durumunu `ACTIVE`, `CLAIMED` veya `RESOLVED` olarak günceller. Başka kullanıcı denemesi `403 Forbidden` döner.

### `GET /api/v1/items/{id}/matches`
İlana ait kaydedilmiş eşleşmeleri (`total_score >= 0.55`) skor sırasına göre, `score_breakdown` kırılımı ve `counterpart_item` özetiyle döner.

### `POST /api/v1/items/{id}/rematch` *(Bearer JWT gerekli)*
İlan için çift yönlü V1 eşleştirme taramasını idempotent olarak yeniden çalıştırır (kopya eşleşme/bildirim üretmez) ve güncel listeyi döner.

### `GET /api/v1/notifications` *(Bearer JWT gerekli)*
Giriş yapmış kullanıcının bildirimlerini (`?unread_only=true&limit=50`) `target_item_id`, `counterpart_item_id` ve `percentage` alanları zenginleştirilmiş olarak döner.

### `GET /api/v1/notifications/unread-count` *(Bearer JWT gerekli)*
`{ "unread_count": 2 }` şeklinde okunmamış bildirim sayısını döner.

### `PATCH /api/v1/notifications/{id}/read` *(Bearer JWT gerekli, sadece sahibi)*
Tek bir bildirimi `is_read = true` işaretler (başka kullanıcıya `403 Forbidden`).

### `POST /api/v1/notifications/read-all` *(Bearer JWT gerekli)*
Kullanıcının tüm okunmamış bildirimlerini `is_read = true` yapar ve `{ "unread_count": 0 }` döner.

### `POST /api/v1/match/preview`
Veritabanına yazmadan iki ilanı V1 skorlama motoruyla karşılaştırır.
- **Yanıt:**
```json
{
  "total_score": 0.9412,
  "percentage": 94,
  "confidence_ratio": 0.85,
  "decision": "NOTIFY",
  "algorithm_version": "v1_rule",
  "breakdown": {
    "category": { "score": 1.0, "weight_used": 0.2778, "reason": "Alt kategori tam eşleşti (kulaklik)" },
    "color": { "score": 1.0, "weight_used": 0.2222, "reason": "Aynı renk (Siyah)" },
    "location": { "score": 1.0, "weight_used": 0.2222, "reason": "Aynı bina / bölge (Merkez Kütüphane, ~0 m)" },
    "brand_text": { "score": 0.72, "weight_used": 0.1667, "reason": "Metin benzerliği %72 (marka eksik)" },
    "date": { "score": 0.8607, "weight_used": 0.1111, "reason": "1 gün sonra bulundu" }
  }
}
```

---

## 2. V2 Yapay Zeka (Hibrit CLIP) Uç Noktası (Faz 4)

| Metot | Yol | Amaç | Durum |
| :--- | :--- | :--- | :---: |
| `POST` | `/api/v2/match/hybrid` | Kural tabanlı skor + CLIP (`ViT-B-32`) Foto↔Foto / Foto↔Metin hibrit eşleştirme | Aktif |

---

## 3. Supabase Realtime Kanalları

Mobil uygulama aşağıdaki tablolardaki `INSERT` olaylarına kullanıcı ID / `claim_id` filtresiyle abone olur:
- `public.notifications` (`user_id=eq.<USER_ID>`) → Anlık eşleşme bildirimi (Faz 2)
- `public.messages` (`claim_id=eq.<CLAIM_ID>`) → Onaylanmış eşleşme sohbeti (Faz 3)
