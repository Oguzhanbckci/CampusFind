# 0 TL Bulut Deploy Rehberi (Render.com Aktif Canlı Ortam & Hugging Face Alternatifi)

## Aktif Canlı Prodüksiyon Ortamı: Render.com (0 TL, Frankfurt)
Projenin birincil canlı backend servisi GitHub (`Oguzhanbckci/CampusFind`) ile otomatik entegre biçimde **Render.com Free Tier** üzerinde çalışmaktadır:
- **Canlı URL:** `https://campusfind-4e31.onrender.com` (`GET /health` → `"clip_runtime_available": true`, `"supabase_configured": true`)
- **Swagger UI:** `https://campusfind-4e31.onrender.com/docs`
- **Ayarlar:** `Root Directory: backend` · `Region: Frankfurt (EU Central)` · `Plan: Free ($0/month, kredi kartı gerektirmez)`
- **Sunum Öncesi Uyandırma Notu:** Render ücretsiz paketi 15 dakika hareketsizlikte uyku moduna geçer. Sunumdan 1 dakika önce `https://campusfind-4e31.onrender.com/health` adresini tarayıcıda bir kez açmak servisi 30–50 saniyede uyandırır.

---

## Alternatif: Hugging Face Spaces (Gradio SDK)

Ücretsiz Hugging Face hesaplarında **Docker** kilitli olabildiğinden, bu rehber açık ve ücretsiz olan **Gradio SDK** (`CPU basic · 2 vCPU · 16 GB · FREE`, kredi kartı gerektirmez) üzerinden FastAPI backend'imizi **7/24** yayına almayı anlatır. Gradio zaten FastAPI üzerinde çalıştığı için `/health`, `/docs`, `/api/v1/*` ve `/api/v2/*` uç noktalarının tamamı **hiç değişmeden** çalışır.

---

## 1. Ücretsiz Space Oluşturma
1. https://huggingface.co adresinde ücretsiz hesap aç / giriş yap.
2. Sağ üstten **New Space** tıkla.
3. Ayarları şu şekilde seç:
   - **Space name:** `campusfind-api`
   - **Space SDK:** **Gradio** → **Blank**
   - **Space hardware:** **CPU basic · 2 vCPU · 16 GB · FREE**
   - **Visibility:** `Public` (veya `Private`)
4. **Create Space** butonuna tıkla.

---

## 2. Gizli Değişkenleri (Secrets) Tanımlama
Space sayfasında **Settings → Variables and secrets → New secret** bölümüne git ve `backend/.env` dosyanındaki şu 2 değeri ekle *(hiçbir yere açık yazma / commit etme)*:
- `SUPABASE_URL` → Supabase projenin API URL değeri
- `SUPABASE_SERVICE_ROLE_KEY` → Supabase `Secret` anahtarın

*(İsteğe bağlı Variable)*:
- `CORS_ORIGINS` → `*`
- `MATCH_NOTIFY_THRESHOLD` → `0.75`

---

## 3. Dosyaları Space'e Yükleme
Space'te **Files → Contribute → Upload files** yolunu izleyerek:
- [`backend/hf_app.py`](../backend/hf_app.py) dosyasını Space kök dizinine **`app.py`** adıyla yükle *(veya yükledikten sonra yeniden adlandır)*
- [`backend/requirements.txt`](../backend/requirements.txt) dosyasını yükle
- [`backend/app/`](../backend/app) klasörünün tamamını yükle
- [`backend/SPACE_README.md`](../backend/SPACE_README.md) dosyasını Space kök dizinine **`README.md`** adıyla yükle *(veya mevcut `README.md` içindeki üst YAML'da `sdk: gradio`, `app_file: app.py` olduğundan emin ol)*

> **Not:** `backend/.env` ve `backend/.venv` dosyalarını **asla** yükleme!  
> V2 OpenCLIP (`ViT-B-32`) ağırlıklarını bulutta da açmak istersen `requirements-v2-ai.txt` satırlarını Space'teki `requirements.txt` sonuna ekleyebilirsin; ancak hızlı ilk kurulum için önce sade `requirements.txt` ile ayağa kaldırmak önerilir.

Alternatif (Git CLI / PowerShell ile):
```powershell
git clone https://huggingface.co/spaces/<KULLANICI_ADIN>/campusfind-api
Copy-Item C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend\hf_app.py campusfind-api\app.py
Copy-Item C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend\requirements.txt campusfind-api\
Copy-Item C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend\SPACE_README.md campusfind-api\README.md
Copy-Item -Recurse C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\backend\app campusfind-api\app
cd campusfind-api
git add .
git commit -m "deploy: CampusFind FastAPI + Gradio SDK"
git push
```

---

## 4. Kurulumu Doğrulama
Build tamamlandığında Space URL'in şu formatta olur:  
`https://<KULLANICI_ADIN>-campusfind-api.hf.space`

Tarayıcıda kontrol et:
- `https://<KULLANICI_ADIN>-campusfind-api.hf.space/` → **CampusFind API** durum sayfası açılmalı.
- `https://<KULLANICI_ADIN>-campusfind-api.hf.space/health` → `"status": "ok"`, `"supabase_configured": true` dönmeli.
- `https://<KULLANICI_ADIN>-campusfind-api.hf.space/docs` → Swagger UI açılmalı.

> **Uyku Notu:** Ücretsiz Spaces 48 saat hareketsizlikte uykuya geçer. Sunum sabahı `/health` linkini bir kez açarak 30–60 saniyede uyandırabilirsin.

---

## 5. Mobil Uygulamayı Bulut Backend'e Bağlama
`mobile/.env` içindeki `EXPO_PUBLIC_API_URL` satırını güncelle:
```env
EXPO_PUBLIC_API_URL=https://<KULLANICI_ADIN>-campusfind-api.hf.space
```
Ardından Expo'yu cache temizleyerek başlat:
```powershell
cd C:\Users\234410084\.gemini\antigravity\scratch\kampus-kayip-esya\mobile
npx expo start -c
```
Artık yerel IP'ye bağlı kalmadan **iPhone LTE / eduroam / herhangi bir Wi-Fi** üzerinden çalışır.
