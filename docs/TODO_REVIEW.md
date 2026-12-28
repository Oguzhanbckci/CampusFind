# TODO_REVIEW.md — Hoca Gözüyle İnceleme: Eksikler, Tavsiyeler ve Yeni Fikirler

**Oluşturulma:** 2026-12-28 (Faz 0–3 tamamlandıktan sonra yapılan inceleme)
**Kullanım:** Her madde tek tek ele alınır; bitenler `[x]` ile işaretlenir.

Öncelik: 🔴 Yüksek · 🟠 Orta · 🟢 Düşük/Bonus

---

## A. Tespit Edilen Eksiklikler

- [ ] 🔴 **A1. Gerçek Supabase + iPhone canlı uçtan uca test**
  - 18 testin tamamı çevrimdışı sahte DB ile geçti; gerçek ortamda henüz denenmedi.
  - Akış: Kayıt Ol → Fotoğraflı İlan → Eşleşme Bildirimi → Doğrula → Sohbet → QR Teslim.
  - Olası pürüzler: PostgREST ilişki sorguları, Storage bucket, Realtime, `002_seed_kastamonu_campus.sql` çalıştırma.

- [ ] 🔴 **A2. Kuzeykent binalarının hassas koordinatları**
  - 15 bina şu an yaklaşık koordinatlarla tanımlı.
  - `harita.kastamonu.edu.tr` / OpenStreetMap'ten birebir enlem-boylam alınacak.
  - Güncellenecek 3 yer (senkron kalmalı): `database/002_seed_kastamonu_campus.sql`, `backend/app/routers/locations.py`, `mobile/src/constants/campus.ts` (+ gerekirse `KUZEYKENT_BOUNDS`).

- [ ] 🟠 **A3. Row Level Security (RLS) ve gizlilik (KVKK)**
  - `001_schema.sql` içinde RLS kapalı; publishable anahtarla doğrudan DB erişimi riski.
  - RLS aç + `auth.uid()` politikaları (items, notifications, messages, claims).
  - Herkese açık ilan yanıtında `owner.email` dönmesin; yalnızca ad-soyad + `Kastamonu Üni. Onaylı` rozeti.

- [ ] 🟠 **A4. İlan silme / düzenleme**
  - `DELETE /api/v1/items/{id}` ve `PATCH /api/v1/items/{id}` (yalnızca ilan sahibi).
  - Mobilde ilan detayında "Düzenle" ve "Sil" butonları.

- [ ] 🔴 **A5. Faz 4 — V2 yapay zeka ve akademik ölçüm**
  - CLIP (`ViT-B-32`) + `pgvector`: Foto↔Foto ve Foto↔Metin.
  - `evaluation/` altında 40–60 Kastamonu senaryosu; V1 vs V2 için Top-1, Top-3, Precision, Recall, F1 + grafikler.
  - Hugging Face Spaces deploy ve proje raporu.

---

## B. Geliştirme Tavsiyeleri (Fikirler)

- [ ] 🟠 **B1. "Danışmaya / Güvenliğe Bıraktım" seçeneği**
  - `Bulundu` ilanında teslim konumu: "Eşya bende" / "Bina danışmasına bıraktım" / "Güvenliğe bıraktım".
  - Gerçek kampüs senaryosuna uygun; DB'ye `custody_type` (+ opsiyonel `custody_location_id`) alanı.

- [ ] 🟢 **B2. Kategori bazlı kampüs istatistikleri**
  - Harita sekmesine: en çok kaybedilen eşya türü, başarılı teslim oranı, ortalama teslim süresi.
  - `GET /api/v1/stats/hotspots` yanıtını genişlet veya `GET /api/v1/stats/categories` ekle.

- [ ] 🟢 **B3. Sunum için "canlı matematik" slaytı**
  - Bilgehan Bilgili Kütüphanesi örneğinde dinamik normalizasyon hesabını sayısal göster, ardından iPhone canlı demo.

---

## C. Yeni Fikir: Güvenilirlik Skoru ve Şüpheli Kullanıcı İşaretleme (Anti-Abuse)

**Fikir:** Bir kullanıcı sürekli sahte/haksız sahiplik talebi açıyorsa (talep ettiği eşyalarla eşleşme skoru hep düşükse, talepleri sık sık reddediliyorsa) sistem onu **otomatik işaretlesin**.

**Değerlendirme:** Güçlü fikir. Anti-fraud katmanımızın (gizli soru + QR teslim) doğal devamı; "kötü niyetli kullanıcıyı tespit" kısmı raporda ve jüride ayrı bir akademik katkı olarak sunulabilir.

**Dikkat edilecek riskler (tasarım kararları):**
1. **Yalnızca düşük skor yetmez.** Dürüst kullanıcı da yanlış eşyaya talip olabilir (ör. benzer kulaklık). Asıl güçlü sinyal: **bulan kişi tarafından reddedilme oranı** + gizli soruya yanlış cevap.
2. **Minimum örnek şartı:** En az 3–5 talep olmadan işaretleme yapılmaz.
3. **Otomatik ceza değil, kademeli yaptırım:** önce "dikkat" rozeti (yalnızca bulan kişiye görünür) → talep limiti (günde en fazla N talep) → manuel inceleme.
4. **Şeffaflık ve itiraz:** Kullanıcı neden işaretlendiğini görebilmeli; yanlış işaretlemede yönetici sıfırlayabilmeli (KVKK/adalet).
5. **Başarılı teslimler puanı yükseltir** (tamamlanan teslim = güven artışı).

**Önerilen tasarım (taslak):**
- `users` tablosuna: `trust_score` (0–100, varsayılan 100), `flag_status` (`NONE` / `WATCH` / `RESTRICTED`), `claims_total`, `claims_rejected`, `claims_successful`.
- Hesaplama (örnek formül):
  `abuse_risk = 0.5 * red_orani + 0.3 * (1 - ort_eslesme_skoru) + 0.2 * yanlis_cevap_orani`
  (yalnızca `claims_total >= 4` iken).
- Eşikler: `abuse_risk >= 0.6` → `WATCH`; `>= 0.8` → `RESTRICTED` (talep limiti).
- Etki alanları: `claim_service.create_claim` (limit kontrolü), `review_claim` / `verify_handover` (skor güncelleme), bulan kişiye talep ekranında "Bu kullanıcının güven rozeti" göstergesi.
- Testler: ardışık reddedilen talepler → `WATCH`; başarılı teslimler → skor toparlanması; minimum örnek altında işaretleme yok.

- [ ] 🟠 **C1. Tasarım kararlarını netleştir** (eşikler, kademeli yaptırım, görünürlük)
- [ ] 🟠 **C2. DB alanları ve migration** (`003_user_trust.sql`)
- [ ] 🟠 **C3. Backend: `trust_service.py`**, `claim_service` entegrasyonu, testler
- [ ] 🟢 **C4. Mobil: güven rozeti / uyarı göstergesi ve talep limiti mesajı**
- [ ] 🟢 **C5. Raporda "Anti-Abuse" bölümü ve değerlendirme senaryosu**

---

## D. Önerilen Çalışma Sırası (Yarın)

1. GitHub repo oluştur ve ilk push (kullanıcı yapacak) — `.env` dosyaları `.gitignore` ile korunuyor.
2. **A1** canlı test (Supabase SQL çalıştırma, iPhone) → çıkan hataları düzelt.
3. **A2** hassas koordinatlar.
4. **A3** RLS + e-posta gizliliği.
5. **A4** ilan silme/düzenleme.
6. **B1** danışmaya bırakma seçeneği.
7. **C1–C5** güvenilirlik skoru / işaretleme.
8. **A5** Faz 4: CLIP, V1 vs V2 deneyi, deploy, rapor.
9. **B2–B3** istatistik ve sunum cilası.
