import { createElement, useEffect, useMemo, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { BUILDING_SHORT_NAMES, KUZEYKENT_BOUNDS, KUZEYKENT_CENTER } from '@/constants/campus';
import type { CampusLocation, LocationHotspotRecord } from '@/types/api.types';

interface KastamonuCampusMapProps {
  locations: CampusLocation[];
  selectedLocationId: number | null;
  onSelectLocation: (locationId: number) => void;
  hotspots?: LocationHotspotRecord[];
  mode: 'explore' | 'hotspot' | 'picker';
  height?: number;
}

function getShortLabel(loc: CampusLocation): string {
  return BUILDING_SHORT_NAMES[loc.zone_code] ?? loc.name.split(' ')[0];
}

function buildLeafletHtml(
  locations: CampusLocation[],
  initialSelectedId: number | null,
  hotspots: LocationHotspotRecord[] | undefined,
  mode: 'explore' | 'hotspot' | 'picker'
): string {
  const hotspotMap: Record<number, LocationHotspotRecord> = {};
  for (const h of hotspots ?? []) {
    hotspotMap[h.location_id] = h;
  }

  const markersData = locations.map((loc, index) => {
    const h = hotspotMap[loc.id];
    const activeTotal = (h?.lost_count ?? 0) + (h?.found_count ?? 0);
    return {
      id: loc.id,
      num: index + 1,
      name: loc.name,
      shortName: getShortLabel(loc),
      zone: loc.zone_code,
      lat: loc.latitude,
      lng: loc.longitude,
      lost: h?.lost_count ?? 0,
      found: h?.found_count ?? 0,
      resolved: h?.resolved_count ?? 0,
      activeTotal,
    };
  });

  const payloadJson = JSON.stringify({
    center: [KUZEYKENT_CENTER.latitude, KUZEYKENT_CENTER.longitude],
    bounds: [KUZEYKENT_BOUNDS.southWest, KUZEYKENT_BOUNDS.northEast],
    markers: markersData,
    initialSelectedId,
    mode,
  });

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: #e2e8f0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    .campus-pin {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      transform: translate(-50%, -50%);
      cursor: pointer;
    }
    .pin-dot {
      width: 26px;
      height: 26px;
      border-radius: 999px;
      background: #2563eb;
      color: #ffffff;
      border: 2.5px solid #ffffff;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 800;
      transition: transform 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
      position: relative;
    }
    .pin-dot.has-lost { background: #dc2626; }
    .pin-dot.has-found { background: #059669; }
    .pin-count {
      position: absolute;
      top: -6px;
      right: -7px;
      min-width: 15px;
      height: 15px;
      padding: 0 3px;
      border-radius: 999px;
      background: #0f172a;
      color: #ffffff;
      border: 1.5px solid #ffffff;
      font-size: 9px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .pin-label {
      margin-top: 2px;
      background: rgba(255, 255, 255, 0.94);
      color: #0f172a;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 1px 6px;
      font-size: 10px;
      font-weight: 700;
      white-space: nowrap;
      box-shadow: 0 1px 4px rgba(15, 23, 42, 0.22);
      display: none;
    }
    #map.show-labels .pin-label { display: block; }
    .campus-pin.selected { z-index: 900 !important; }
    .campus-pin.selected .pin-dot {
      background: #1d4ed8;
      transform: scale(1.24);
      box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.28), 0 4px 10px rgba(15, 23, 42, 0.4);
    }
    .campus-pin.selected .pin-label {
      display: block !important;
      background: #0f172a;
      color: #ffffff;
      border-color: #0f172a;
    }
    .map-controls {
      position: absolute;
      top: 10px;
      right: 10px;
      z-index: 850;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ctrl-btn {
      background: rgba(255, 255, 255, 0.95);
      color: #0f172a;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      min-width: 34px;
      height: 32px;
      padding: 0 8px;
      font-size: 13px;
      font-weight: 800;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.16);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .ctrl-btn.small { font-size: 10px; }
    .info-bar {
      position: absolute;
      left: 10px;
      right: 10px;
      bottom: 10px;
      z-index: 850;
      background: rgba(15, 23, 42, 0.9);
      color: #f8fafc;
      border-radius: 12px;
      padding: 8px 12px;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.28);
      pointer-events: none;
    }
    .info-title { font-size: 12px; font-weight: 800; line-height: 16px; }
    .info-meta { font-size: 10px; color: #cbd5e1; margin-top: 2px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="map-controls">
    <button class="ctrl-btn" type="button" onclick="window.zoomCampus(1)">+</button>
    <button class="ctrl-btn" type="button" onclick="window.zoomCampus(-1)">−</button>
    <button class="ctrl-btn small" type="button" onclick="window.resetCampusView()">Merkez</button>
  </div>
  <div class="info-bar" id="infoBar">
    <div class="info-title" id="infoTitle">Kuzeykent Yerleşkesi (15 Bina)</div>
    <div class="info-meta" id="infoMeta">Bina seçmek için numaralı pine veya aşağıdaki etikete dokun</div>
  </div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const DATA = ${payloadJson};
    const bounds = L.latLngBounds(DATA.bounds[0], DATA.bounds[1]);
    const mapEl = document.getElementById('map');
    const infoTitle = document.getElementById('infoTitle');
    const infoMeta = document.getElementById('infoMeta');

    const map = L.map('map', {
      center: DATA.center,
      zoom: 15,
      minZoom: 13,
      maxZoom: 19,
      maxBounds: bounds,
      maxBoundsViscosity: 1.0,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    function updateZoomClass() {
      if (map.getZoom() >= 16) {
        mapEl.classList.add('show-labels');
      } else {
        mapEl.classList.remove('show-labels');
      }
    }
    map.on('zoomend', updateZoomClass);
    updateZoomClass();

    const markerIndex = {};

    DATA.markers.forEach(function(m) {
      if (DATA.mode !== 'picker' && m.activeTotal > 0) {
        const radius = Math.min(105, 40 + m.activeTotal * 18);
        const color = m.lost >= m.found ? '#ef4444' : '#10b981';
        L.circle([m.lat, m.lng], {
          radius: radius,
          color: color,
          fillColor: color,
          fillOpacity: 0.20,
          weight: 1.5,
          interactive: false,
        }).addTo(map);
      }

      const dotClasses = ['pin-dot'];
      if (m.lost > 0) dotClasses.push('has-lost');
      else if (m.found > 0) dotClasses.push('has-found');

      const countBadge = (DATA.mode !== 'picker' && m.activeTotal > 0)
        ? '<span class="pin-count">' + m.activeTotal + '</span>'
        : '';

      const icon = L.divIcon({
        className: '',
        html:
          '<div class="campus-pin" id="pin-' + m.id + '">' +
            '<div class="' + dotClasses.join(' ') + '">' + m.num + countBadge + '</div>' +
            '<div class="pin-label">' + m.shortName + '</div>' +
          '</div>',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([m.lat, m.lng], { icon: icon }).addTo(map);
      markerIndex[m.id] = { data: m, marker: marker };

      marker.on('click', function() {
        window.selectCampusMarker(m.id, true);
        const msg = JSON.stringify({ type: 'SELECT_LOCATION', id: m.id });
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(msg);
        } else if (window.parent && window.parent !== window) {
          window.parent.postMessage(msg, '*');
        }
      });
    });

    window.addEventListener('message', function(ev) {
      try {
        const data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
        if (data && data.type === 'FOCUS_LOCATION') {
          window.selectCampusMarker(data.id, true);
        }
      } catch (e) {}
    });

    let activeId = null;

    window.selectCampusMarker = function(id, shouldFly) {
      if (activeId !== null && markerIndex[activeId]) {
        const oldEl = document.getElementById('pin-' + activeId);
        if (oldEl) oldEl.classList.remove('selected');
        markerIndex[activeId].marker.setZIndexOffset(0);
      }

      activeId = id;
      if (id === null || !markerIndex[id]) {
        infoTitle.textContent = 'Kuzeykent Yerleşkesi (15 Bina)';
        infoMeta.textContent = 'Bina seçmek için numaralı pine veya aşağıdaki etikete dokun';
        return;
      }

      const entry = markerIndex[id];
      const m = entry.data;
      const el = document.getElementById('pin-' + id);
      if (el) el.classList.add('selected');
      entry.marker.setZIndexOffset(1000);

      infoTitle.textContent = m.num + ' · ' + m.name;
      if (DATA.mode === 'picker') {
        infoMeta.textContent = 'Seçili bina (ilan konumu olarak kaydedilecek)';
      } else {
        infoMeta.textContent = 'Kayıp: ' + m.lost + ' · Bulundu: ' + m.found + ' · Teslim: ' + m.resolved;
      }

      if (shouldFly !== false) {
        map.flyTo([m.lat, m.lng], Math.max(map.getZoom(), 16), { duration: 0.4 });
      }
    };

    window.zoomCampus = function(delta) {
      map.setZoom(map.getZoom() + delta);
    };

    window.resetCampusView = function() {
      map.flyTo(DATA.center, 15, { duration: 0.4 });
    };

    if (DATA.initialSelectedId !== null && markerIndex[DATA.initialSelectedId]) {
      window.selectCampusMarker(DATA.initialSelectedId, false);
    }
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
  height = 320,
}: KastamonuCampusMapProps) {
  const isDark = useColorScheme() === 'dark';
  const webViewRef = useRef<WebView<{}>>(null);
  const iframeRef = useRef<{ contentWindow?: { postMessage: (msg: string, targetOrigin: string) => void } | null } | null>(null);
  const initialSelectedRef = useRef<number | null>(selectedLocationId);

  const hotspotMap = useMemo(
    () => new Map((hotspots ?? []).map((h) => [h.location_id, h])),
    [hotspots]
  );

  // Secim degistiginde haritayi bastan yukleme; sadece pin vurgusunu ve odaklanmayi JS ile guncelle
  const html = useMemo(
    () => buildLeafletHtml(locations, initialSelectedRef.current, hotspots, mode),
    [locations, hotspots, mode]
  );

  useEffect(() => {
    if (Platform.OS === 'web') {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ type: 'FOCUS_LOCATION', id: selectedLocationId }),
        '*'
      );
      return;
    }
    const idExpr = selectedLocationId !== null ? String(selectedLocationId) : 'null';
    webViewRef.current?.injectJavaScript(
      `window.selectCampusMarker && window.selectCampusMarker(${idExpr}, true); true;`
    );
  }, [selectedLocationId]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const listener = (ev: { data?: unknown }) => {
      try {
        const parsed = (typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data) as {
          type?: string;
          id?: number;
        } | null;
        if (parsed?.type === 'SELECT_LOCATION' && typeof parsed.id === 'number') {
          onSelectLocation(parsed.id);
        }
      } catch {
        // Gecersiz mesaji yoksay
      }
    };
    (window as unknown as { addEventListener: (t: string, cb: typeof listener) => void }).addEventListener(
      'message',
      listener
    );
    return () => {
      (window as unknown as { removeEventListener: (t: string, cb: typeof listener) => void }).removeEventListener(
        'message',
        listener
      );
    };
  }, [onSelectLocation]);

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

  const quickLegend = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.legendScroll}>
      {locations.map((loc, idx) => {
        const active = loc.id === selectedLocationId;
        const h = hotspotMap.get(loc.id);
        const total = (h?.lost_count ?? 0) + (h?.found_count ?? 0);
        const dotColor =
          (h?.lost_count ?? 0) > 0
            ? '#DC2626'
            : (h?.found_count ?? 0) > 0
              ? '#059669'
              : '#2563EB';
        return (
          <Pressable
            key={loc.id}
            onPress={() => onSelectLocation(loc.id)}
            style={[
              styles.legendPill,
              {
                backgroundColor: active
                  ? '#2563EB'
                  : isDark
                    ? '#131C31'
                    : '#FFFFFF',
                borderColor: active
                  ? '#2563EB'
                  : isDark
                    ? '#24304D'
                    : '#CBD5E1',
              },
            ]}>
            <View
              style={[
                styles.legendNum,
                { backgroundColor: active ? '#FFFFFF' : dotColor },
              ]}>
              <Text
                style={[
                  styles.legendNumText,
                  { color: active ? '#1D4ED8' : '#FFFFFF' },
                ]}>
                {idx + 1}
              </Text>
            </View>
            <Text
              style={[
                styles.legendText,
                { color: active ? '#FFFFFF' : isDark ? '#E2E8F0' : '#0F172A' },
              ]}>
              {getShortLabel(loc)}
              {mode !== 'picker' && total > 0 ? ` (${total})` : ''}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  // Web tarayicida da ayni interaktif Leaflet OpenStreetMap haritasini iframe ile goster
  if (Platform.OS === 'web') {
    return (
      <View style={styles.wrapper}>
        <View
          style={[
            styles.mapContainer,
            { height, borderColor: isDark ? '#24304D' : '#CBD5E1' },
          ]}>
          {createElement('iframe', {
            ref: iframeRef,
            srcDoc: html,
            title: 'Kastamonu Üniversitesi Kuzeykent Haritası',
            style: { width: '100%', height: '100%', border: '0', display: 'block' },
          })}
        </View>
        {quickLegend}
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.mapContainer,
          { height, borderColor: isDark ? '#24304D' : '#CBD5E1' },
        ]}>
        <WebView
          ref={webViewRef as never}
          source={{ html }}
          onMessage={handleMessage}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          scrollEnabled={false}
          style={styles.webview}
        />
      </View>
      {quickLegend}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 8,
  },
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
  legendScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  legendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 5,
    paddingLeft: 5,
    paddingRight: 10,
  },
  legendNum: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendNumText: {
    fontSize: 10,
    fontWeight: '800',
  },
  legendText: {
    fontSize: 11,
    fontWeight: '700',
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
