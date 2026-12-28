# Hugging Face Spaces 0 TL Bulut Deploy Rehberi

Bu rehber, **CampusFind** FastAPI backend servisini bilgisayarın kapalıyken veya okulda (`eduroam` / LTE) IP adresi değiştiğinde bile **7/24 ücretsiz (0 TL, kredi kartı gerektirmez)** çalıştırmak için **Hugging Face Spaces (Docker, CPU Basic — 16 GB RAM)** üzerine yükleme adımlarını anlatır.

---

## 1. Ücretsiz Space Oluşturma
1. https://huggingface.co adresinde ücretsiz hesap aç (veya giriş yap).
2. Sağ üstten **New Space** tıkla.
3. Ayarları şu şekilde seç:
   - **Space name:** `campusfind-api`
   - **License:** `mit`
   - **Select the Space SDK:** **Docker** → **Blank**
   - **Space hardware:** **CPU basic · 2 vCPU · 16 GB · FREE**
   - **Visibility:** `Public` (veya `Private`)
4. **Create Space** butonuna tıkla.

---

## 2. Gizli Değişkenleri (Secrets) Tanımlama
Space sayfasında **Settings → Variables and secrets → New secret** bölümüne git ve **yalnızca kendi `backend/.env` dosyanın değerlerini** ekle *(hiçbir yere açık yazma / commit etme)*:
- `SUPABASE_URL` → Supabase projenin API URL değeri
- `SUPABASE_SERVICE_ROLE_KEY` → Supabase `Secret` anahtarın

*(İsteğe bağlı Variable)*:
- `CORS_ORIGINS` → `*`
- `MATCH_NOTIFY_THRESHOLD` → `0.75`

---

## 3. Backend Dosyalarını Space'e Yükleme
Space'te **Files → Add file → Upload files** yolunu izleyerek `backend/` klasöründeki şu dosya/klasörleri yükle:
- `Dockerfile`
- `requirements.txt`
- `requirements-v2-ai.txt` *(CPU-only PyTorch + OpenCLIP `ViT-B-32` otomatik kurulur)*
- `app/` klasörünün tamamı
- [`SPACE_README.md`](../backend/SPACE_README.md) dosyasını Space kök dizinine **`README.md`** adıyla yükle

> **Not:** `backend/.env` ve `backend/.venv` dosyalarını **asla** yükleme!

Alternatif (Git CLI ile yüklemek istersen):
```powershell
git clone https://huggingface.co/spaces/<KULLANICI_ADIN>/campusfind-api
Copy-Item C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend\Dockerfile campusfind-api\
Copy-Item C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend\requirements*.txt campusfind-api\
Copy-Item C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend\SPACE_README.md campusfind-api\README.md
Copy-Item -Recurse C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend\app campusfind-api\app
cd campusfind-api
git add .
git commit -m "deploy: CampusFind FastAPI + V2 OpenCLIP"
git push
```

---

## 4. Kurulumu Doğrulama
- Build tamamlandığında (ilk build CPU PyTorch nedeniyle ~3–5 dakika sürebilir), Space URL'in şu formatta olur:  
  `https://<KULLANICI_ADIN>-campusfind-api.hf.space`
- Tarayıcıda şu adresleri kontrol et:
  - `https://<KULLANICI_ADIN>-campusfind-api.hf.space/health` → `"clip_runtime_available": true`, `"supabase_configured": true` dönmelidir.
  - `https://<KULLANICI_ADIN>-campusfind-api.hf.space/docs` → Swagger UI açılmalıdır.

> **Uyku Notu:** Ücretsiz Spaces 48 saat hareketsizlikte uykuya geçer. Sunum sabahı `/health` adresini tarayıcıda bir kez açarak 30–60 saniyede uyandırabilirsin.

---

## 5. Mobil Uygulamayı Bulut Backend'e Bağlama
`mobile/.env` içindeki `EXPO_PUBLIC_API_URL` satırını güncelle:
```env
EXPO_PUBLIC_API_URL=https://<KULLANICI_ADIN>-campusfind-api.hf.space
```
Ardından cache temizleyerek Expo'yu başlat:
```powershell
cd C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\mobile
npx expo start -c
```
Artık bilgisayarın yerel IP'sine bağlı kalmadan **iPhone LTE / eduroam / herhangi bir Wi-Fi** üzerinden çalışır.
