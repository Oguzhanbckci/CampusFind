# Mobil Uygulama — React Native + Expo SDK 58 (`mobile/`)

Kastamonu Üniversitesi Kuzeykent Yerleşkesi için Windows'ta geliştirilip fiziksel **iPhone (Expo Go)** ve **Android Emülatör** üzerinde 0 TL maliyetle çalıştırılan mobil istemci.

## Klasör Hiyerarşisi

```text
mobile/src/
├── app/
│   ├── _layout.tsx                 # AuthProvider + NotificationsProvider + Stack
│   ├── auth.tsx                    # Giriş / Kayıt (@kastamonu.edu.tr rozeti)
│   ├── items/[id].tsx              # İlan Detayı, MatchCard ve Doğrudan Talep
│   ├── claims/[id].tsx             # Doğrulama, Güvenli Sohbet ve QR/Kod Teslim
│   └── (tabs)/
│       ├── _layout.tsx             # 5 sekme (Keşfet, Harita, İlan Ver, Bildirimler, Hesabım)
│       ├── index.tsx               # Keşfet (filtreleme & arama)
│       ├── campus-map.tsx          # Kuzeykent Sınır Kilitli Harita & Hotspot
│       ├── create.tsx              # İlan Oluştur (haritadan bina seçici dahil)
│       ├── notifications.tsx       # Bildirim Merkezi (okunmamış rozetli)
│       └── profile.tsx             # Hesabım, Taleplerim, İlanlarım & V1 Testi
├── components/
│   ├── items/ItemCard.tsx
│   ├── matching/MatchCard.tsx
│   ├── map/KastamonuCampusMap.tsx  # 0 TL OpenStreetMap / Leaflet (maxBounds)
│   └── notifications/SmartAlertBanner.tsx
├── constants/                      # campus.ts (15 bina), taxonomy.ts
├── context/                        # AuthContext.tsx, NotificationsContext.tsx
├── services/                       # api.ts, supabase.ts, localNotifications.ts
└── types/                          # api.types.ts, css.d.ts
```

## Çalıştırma (Windows PowerShell)
```powershell
cd mobile
npx expo start -c
npx tsc --noEmit
```
