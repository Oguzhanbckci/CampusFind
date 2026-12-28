import { useMemo } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { KUZEYKENT_BOUNDS, KUZEYKENT_CENTER } from '@/constants/campus';
import type { CampusLocation, LocationHotspotRecord } from '@/types/api.types';

interface KastamonuCampusMapProps {
  locations: CampusLocation[];
  selectedLocationId: number | null;
  onSelectLocation: (locationId: number) => void;
  hotspots?: LocationHotspotRecord[];
  mode: 'explore' | 'hotspot' | 'picker';
  height?: number;
}

function buildLeafletHtml(
  locations: CampusLocation[],
  selectedLocationId: number | null,
  hotspots: LocationHotspotRecord[] | undefined,
  mode: 'explore' | 'hotspot' | 'picker'
): string {
  const hotspotMap: Record<number, LocationHotspotRecord> = {};
  for (const h of hotspots ?? []) {
    hotspotMap[h.location_id] = h;
  }

  const markersData = locations.map((loc) => {
    const h = hotspotMap[loc.id];
    const activeTotal = (h?.lost_count ?? 0) + (h?.found_count ?? 0);
    return {
      id: loc.id,
      name: loc.name,
      zone: loc.zone_code,
      lat: loc.latitude,
      lng: loc.longitude,
      lost: h?.lost_count ?? 0,
      found: h?.found_count ?? 0,
      resolved: h?.resolved_count ?? 0,
      activeTotal,
      selected: loc.id === selectedLocationId,
    };
  });

  const payloadJson = JSON.stringify({
    center: [KUZEYKENT_CENTER.latitude, KUZEYKENT_CENTER.longitude],
    bounds: [KUZEYKENT_BOUNDS.southWest, KUZEYKENT_BOUNDS.northEast],
    markers: markersData,
    mode,
  });

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: #e2e8f0; }
    .pin-label {
      background: #ffffff;
      color: #0f172a;
      border: 2px solid #2563eb;
      border-radius: 999px;
      padding: 2px 7px;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 10px;
      font-weight: 800;
      white-space: nowrap;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.28);
      text-align: center;
    }
    .pin-label.selected {
      background: #2563eb;
      color: #ffffff;
      border-color: #ffffff;
      transform: scale(1.1);
    }
    .pin-label.has-lost { border-color: #dc2626; }
    .pin-label.has-found { border-color: #059669; }
    .campus-tag {
      position: absolute;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 800;
      background: rgba(15, 23, 42, 0.86);
      color: #f8fafc;
      font-family: -apple-system, sans-serif;
      font-size: 11px;
      font-weight: 700;
      padding: 5px 10px;
      border-radius: 999px;
      pointer-events: none;
      white-space: nowrap;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="campus-tag">Kastamonu Üni. · Kuzeykent Yerleşkesi</div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const DATA = ${payloadJson};
    const bounds = L.latLngBounds(DATA.bounds[0], DATA.bounds[1]);
    const map = L.map('map', {
      center: DATA.center,
      zoom: 15,
      minZoom: 14,
      maxZoom: 19,
      maxBounds: bounds,
      maxBoundsViscosity: 1.0,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    L.rectangle(bounds, {
      color: '#2563eb',
      weight: 2,
      dashArray: '6, 6',
      fillOpacity: 0.03,
      interactive: false,
    }).addTo(map);

    DATA.markers.forEach(function(m) {
      if (DATA.mode === 'hotspot' && m.activeTotal > 0) {
        const radius = Math.min(115, 38 + m.activeTotal * 22);
        const color = m.lost >= m.found ? '#ef4444' : '#10b981';
        L.circle([m.lat, m.lng], {
          radius: radius,
          color: color,
          fillColor: color,
          fillOpacity: 0.28,
          weight: 2,
        }).addTo(map);
      }

      const cls = ['pin-label'];
      if (m.selected) cls.push('selected');
      else if (m.lost > 0) cls.push('has-lost');
      else if (m.found > 0) cls.push('has-found');

      const badge = (DATA.mode !== 'picker' && m.activeTotal > 0) ? ' (' + m.activeTotal + ')' : '';
      const icon = L.divIcon({
        className: '',
        html: '<div class="' + cls.join(' ') + '">' + m.zone + badge + '</div>',
        iconSize: [70, 22],
        iconAnchor: [35, 11],
      });

      const marker = L.marker([m.lat, m.lng], { icon: icon }).addTo(map);
      marker.on('click', function() {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'SELECT_LOCATION', id: m.id }));
        }
      });
    });
  </script>
</body>
</html>`;
}

export function KastamonuCampusMap({
  locations,
  selectedLocationId,
  onSelectLocation,
  hotspots,
  mode,
  height = 310,
}: KastamonuCampusMapProps) {
  const isDark = useColorScheme() === 'dark';

  const html = useMemo(
    () => buildLeafletHtml(locations, selectedLocationId, hotspots, mode),
    [locations, selectedLocationId, hotspots, mode]
  );

  function handleMessage(event: WebViewMessageEvent) {
    try {
      const parsed = JSON.parse(event.nativeEvent.data) as { type?: string; id?: number };
      if (parsed.type === 'SELECT_LOCATION' && typeof parsed.id === 'number') {
        onSelectLocation(parsed.id);
      }
    } catch {
      // Gecersiz WebView mesajini yoksay
    }
  }

  // Web onizlemede Leaflet WebView yerine temiz bina izgarasi goster
  if (Platform.OS === 'web') {
    const hotspotMap = new Map((hotspots ?? []).map((h) => [h.location_id, h]));
    return (
      <View
        style={[
          styles.webFallback,
          {
            height,
            backgroundColor: isDark ? '#0F172A' : '#E2E8F0',
            borderColor: isDark ? '#24304D' : '#CBD5E1',
          },
        ]}>
        <Text style={[styles.webTitle, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
          Kastamonu Üni. · Kuzeykent Yerleşkesi (Web Görünümü)
        </Text>
        <ScrollView contentContainerStyle={styles.webGrid}>
          {locations.map((loc) => {
            const active = loc.id === selectedLocationId;
            const h = hotspotMap.get(loc.id);
            const total = (h?.lost_count ?? 0) + (h?.found_count ?? 0);
            return (
              <Pressable
                key={loc.id}
                onPress={() => onSelectLocation(loc.id)}
                style={[
                  styles.webTile,
                  {
                    backgroundColor: active
                      ? '#2563EB'
                      : isDark
                        ? '#131C31'
                        : '#FFFFFF',
                    borderColor: active ? '#2563EB' : isDark ? '#24304D' : '#CBD5E1',
                  },
                ]}>
                <Text style={[styles.webTileZone, { color: active ? '#FFFFFF' : '#2563EB' }]}>
                  {loc.zone_code} {total > 0 ? `· ${total}` : ''}
                </Text>
                <Text
                  style={[
                    styles.webTileName,
                    { color: active ? '#FFFFFF' : isDark ? '#E2E8F0' : '#0F172A' },
                  ]}
                  numberOfLines={2}>
                  {loc.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.mapContainer,
        { height, borderColor: isDark ? '#24304D' : '#CBD5E1' },
      ]}>
      <WebView
        source={{ html }}
        onMessage={handleMessage}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  mapContainer: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  webFallback: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  webTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  webGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  webTile: {
    width: '31%',
    flexGrow: 1,
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
    gap: 2,
  },
  webTileZone: {
    fontSize: 10,
    fontWeight: '800',
  },
  webTileName: {
    fontSize: 11,
    fontWeight: '600',
  },
});
