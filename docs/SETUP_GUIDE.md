# SETUP_GUIDE.md — Sıfırdan Kurulum, `.env` ve Çalıştırma Rehberi

Bu rehber projeyi **sıfır maliyetle (0 TL)** ve **Windows (Excalibur) + iPhone (Expo Go)** üzerinde adım adım ayağa kaldırman için hazırlanmıştır.

---

## 1. Ön Gereksinimler (Bilgisayarında Zaten Kurulu ✅)
- `Node.js v26.4.0` ve `npm 11.17.0`
- `Python 3.11.9` (`backend/.venv` sanal ortamı hazır ve tüm V1 paketleri kurulu)
- `Git 2.55.0`
- **Telefonuna indir:** App Store'dan ücretsiz **Expo Go** uygulaması

**Proje klasörü:**  
`C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya`

---

## 2. Ücretsiz Supabase Kurulumu (İstediğin Zaman Yap)
Adım adım detaylar için [`database/README.md`](./database/README.md) dosyasına bak. Özet:
1. https://supabase.com → GitHub ile giriş yap → **New project** (`kampus-kayip-esya`, `Frankfurt`).
2. **SQL Editor**'de sırayla [`database/001_schema.sql`](./database/001_schema.sql) ve [`database/002_seed_demo_campus.sql`](./database/002_seed_demo_campus.sql) dosyalarını yapıştırıp **Run** tıkla.
3. **Storage → New bucket** → adı `item-photos` (**Public bucket**).
4. **Settings → API** sayfasından 3 değeri not et:
   - `Project URL`
   - `anon public` anahtarı *(mobil için)*
   - `service_role` anahtarı *(sadece backend için!)*

---

## 3. `.env` Dosyalarını Anlama ve Doldurma (Sonra Yapabilirsin)
- `.env.example` → boş **şablon** dosyadır (GitHub'a gider).
- `.env` → senin bilgisayarına özel **gerçek ayar** dosyasıdır (`.gitignore` sayesinde GitHub'a gitmez).

### A) `mobile/.env`
PowerShell'de:
```powershell
ipconfig
```
`Wireless LAN adapter Wi-Fi` altındaki **IPv4 Address** değerini kopyala (örnek: `192.168.1.42`).

```powershell
cd C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\mobile
Copy-Item .env.example .env
notepad .env
```
İçeriği şu şekilde düzenleyip `Ctrl + S` ile kaydet:
```env
EXPO_PUBLIC_SUPABASE_URL=https://PROJE_ID.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=SUPABASE_ANON_ANAHTARIN
EXPO_PUBLIC_API_URL=http://192.168.1.42:8000
```
*(Supabase'i henüz kurmadıysan ilk 2 satırı şimdilik boş bırakabilirsin; V1 eşleştirme testi sadece 3. satırla çalışır.)*

### B) `backend/.env`
```powershell
cd C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend
Copy-Item .env.example .env
notepad .env
```
`SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` değerlerini yapıştırıp kaydet.

> **Önemli güvenlik kuralı:** `service_role` anahtarını **asla** `mobile/.env` içine yazma!

---

## 4. Backend'i Başlatma (PowerShell — 1. Pencere)
```powershell
cd C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
- Tarayıcıda kontrol: `http://localhost:8000/health` ve `http://localhost:8000/docs`
- Birim testlerini çalıştırmak için: `.\.venv\Scripts\pytest.exe -v`

---

## 5. Mobil Uygulamayı iPhone'da Açma (PowerShell — 2. Pencere)
```powershell
cd C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\mobile
npx expo start
```
1. Bilgisayar ve iPhone **aynı Wi-Fi ağında** olsun.
2. Terminalde çıkan QR kodu **iPhone kamerasıyla** okut → Expo Go otomatik açılır.
3. Ekrandaki **"Backend Bağlantı & V1 Eşleştirme Testi"** butonuna bas → `%` skor ve kriter kırılımını canlı gör.

> **Okul Wi-Fi (`eduroam`) engellerse:** Bilgisayarını telefonunun **Kişisel Erişim Noktası (Hotspot)** ağına bağla ve `mobile/.env` içindeki IP'yi güncelle; ya da Expo için `npx expo start --tunnel` kullan.

---

## 6. Çift Cihaz Demo İçin Ek Seçenekler (Windows Excalibur)
- **Android Emülatör:** Android Studio → Device Manager → bir Pixel emülatör başlat → Expo terminalinde `a` tuşuna bas.
- **Web Önizleme (Hızlı B Planı):** Expo terminalinde `w` tuşuna bas.

---

## 7. Hafta 9: Ücretsiz Bulut Deploy (Hugging Face Spaces)
1. https://huggingface.co → ücretsiz hesap → **New Space** → SDK: **Docker**, Donanım: **CPU Basic (ücretsiz, 16 GB RAM)**.
2. `backend/` içeriğini (özellikle `Dockerfile`, `requirements.txt`, `app/`) Space'e yükle.
3. Space **Settings → Variables & Secrets** altında `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` ekle.
4. Verilen `https://...hf.space` adresini `mobile/.env` içindeki `EXPO_PUBLIC_API_URL` alanına yaz.

---

## 8. Sık Karşılaşılan 5 Sorun ve Çözümü

| Sorun | Sebep | Hızlı Çözüm |
| :--- | :--- | :--- |
| iPhone backend'e bağlanamıyor | `localhost` yazılmış veya Wi-Fi engeli | `ipconfig` IPv4 kullan; Windows Güvenlik Duvarı'nda `8000` portuna izin ver; `eduroam` ise Hotspot aç |
| `EXPO_PUBLIC_...` değişikliği yansımıyor | Expo cache eski değeri tutuyor | Terminalde `Ctrl+C` → `npx expo start -c` ile yeniden başlat |
| `pytest` "No module named app" | Yanlış klasörden çalıştırıldı | `cd backend` yapıp `.\.venv\Scripts\pytest.exe -v` çalıştır |
| Supabase "project paused" | Ücretsiz proje 7 gün kullanılmadı | Sunum sabahı Supabase Dashboard'dan **Restore project** tıkla (1 dk) |
| HF Space yavaş açılıyor | Ücretsiz Space 48 saat sonra uyur | Sunumdan 5 dakika önce Space `/health` linkini tarayıcıda aç |
