# mobile/AGENTS.md — Mobil İstemci AI Kuralları

Kök [`../AGENTS.md`](../AGENTS.md) kurallarına ek olarak `mobile/` klasörü kuralları:
- **Expo SDK 58 + Expo Router + TypeScript 6 (strict)** (`@/*` → `./src/*`).
- Paket kurulumları her zaman `npx expo install <paket>` ile yapılır.
- **Harita:** Google Maps API kullanma; `components/map/KastamonuCampusMap.tsx` (`react-native-webview` + Leaflet + OpenStreetMap, Kuzeykent `maxBounds`) kullan.
- **Kastamonu Üniversitesi:** 15 bina `src/constants/campus.ts` ile backend/database senkron tutulur; `@kastamonu.edu.tr` / `@ogr.kastamonu.edu.tr` e-postaları onaylı rozet alır.
- Değişikliklerden sonra `npx tsc --noEmit` sıfır hatayla geçmelidir.
