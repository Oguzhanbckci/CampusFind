import {
  isSupabaseConfigured,
  supabase,
  SUPABASE_ANON_KEY,
  SUPABASE_PROJECT_URL,
} from '@/services/supabase';
import type {
  CampusLocation,
  CampusStatsRecord,
  ClaimMessageRecord,
  ClaimRecord,
  HealthResponse,
  ItemCreatePayload,
  ItemFilterParams,
  ItemInput,
  ItemMatchRecord,
  ItemRecord,
  ItemStatus,
  ItemUpdatePayload,
  MatchResult,
  NotificationRecord,
  PhotoAssetInput,
  UserProfile,
  UserTrustSummary,
} from '@/types/api.types';

const rawApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim() ?? 'http://localhost:8000';
export const API_BASE_URL = rawApiUrl.replace(/\/+$/, '');

export const isApiUrlConfigured = !API_BASE_URL.includes('192.168.1.X');

function authHeaders(accessToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === 'string' && body.detail.trim()) {
      return body.detail;
    }
  } catch {
    // JSON degilse fallback kullan
  }
  return `${fallback} (${response.status})`;
}

// ---- Sistem & Onizleme ----

export async function fetchBackendHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Sunucu yanıtı başarısız'));
  }
  return (await response.json()) as HealthResponse;
}

export async function previewMatch(
  lostItem: ItemInput,
  foundItem: ItemInput
): Promise<MatchResult> {
  const response = await fetch(`${API_BASE_URL}/api/v1/match/preview`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      lost_item: lostItem,
      found_item: foundItem,
    }),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Eşleştirme isteği başarısız'));
  }
  return (await response.json()) as MatchResult;
}

// ---- Kimlik Dogrulama ----

export async function registerUser(
  fullName: string,
  email: string,
  password: string
): Promise<UserProfile> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ full_name: fullName, email, password }),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Kayıt işlemi başarısız'));
  }
  return (await response.json()) as UserProfile;
}

export async function fetchMe(accessToken: string): Promise<UserProfile> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
    method: 'GET',
    headers: authHeaders(accessToken),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Kullanıcı bilgisi alınamadı'));
  }
  return (await response.json()) as UserProfile;
}

export async function fetchMyTrust(accessToken: string): Promise<UserTrustSummary> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/trust`, {
    method: 'GET',
    headers: authHeaders(accessToken),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Güven puanı bilgisi alınamadı'));
  }
  return (await response.json()) as UserTrustSummary;
}

export async function requestCampusOtp(
  accessToken: string,
  email?: string
): Promise<{
  sent: boolean;
  target_email: string;
  expires_in_seconds: number;
  demo_otp_code?: string | null;
  message: string;
}> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/request-campus-otp`, {
    method: 'POST',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify(email ? { email } : {}),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Doğrulama kodu gönderilemedi'));
  }
  return (await response.json()) as {
    sent: boolean;
    target_email: string;
    expires_in_seconds: number;
    demo_otp_code?: string | null;
    message: string;
  };
}

export async function verifyCampusOtp(
  accessToken: string,
  code: string
): Promise<UserProfile> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/verify-campus-otp`, {
    method: 'POST',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Doğrulama kodu onaylanamadı'));
  }
  return (await response.json()) as UserProfile;
}

// ---- Ikili Gorsel Kodlama & Dogrudan Depolama Yardimcilari (Expo SDK 58 WinterCG Uyumlu) ----

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function stripDataUriPrefix(raw: string): string {
  return raw.trim().replace(/^data:[^;]+;base64,/i, '').replace(/[^A-Za-z0-9+/=]/g, '');
}

function decodeBase64ToBytes(rawBase64: string): Uint8Array {
  const cleaned = stripDataUriPrefix(rawBase64);
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  const byteLength = Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
  const bytes = new Uint8Array(byteLength);

  let byteIdx = 0;
  for (let i = 0; i < cleaned.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(cleaned[i] ?? 'A');
    const c2 = BASE64_CHARS.indexOf(cleaned[i + 1] ?? 'A');
    const c3 = cleaned[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(cleaned[i + 2] ?? 'A');
    const c4 = cleaned[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(cleaned[i + 3] ?? 'A');

    const triple = ((c1 & 63) << 18) | ((c2 & 63) << 12) | ((c3 & 63) << 6) | (c4 & 63);
    if (byteIdx < byteLength) bytes[byteIdx++] = (triple >> 16) & 0xff;
    if (byteIdx < byteLength) bytes[byteIdx++] = (triple >> 8) & 0xff;
    if (byteIdx < byteLength) bytes[byteIdx++] = triple & 0xff;
  }
  return bytes;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i] ?? 0;
    const b2 = i + 1 < bytes.length ? (bytes[i + 1] ?? 0) : 0;
    const b3 = i + 2 < bytes.length ? (bytes[i + 2] ?? 0) : 0;
    const triple = (b1 << 16) | (b2 << 8) | b3;

    out += BASE64_CHARS[(triple >> 18) & 63];
    out += BASE64_CHARS[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64_CHARS[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? BASE64_CHARS[triple & 63] : '=';
  }
  return out;
}

async function extractImagePayload(
  asset: PhotoAssetInput
): Promise<{ bytes: Uint8Array; base64: string; mimeType: string }> {
  const normalizedMime =
    asset.mimeType &&
    !asset.mimeType.toLowerCase().includes('heic') &&
    !asset.mimeType.toLowerCase().includes('heif')
      ? asset.mimeType
      : 'image/jpeg';

  if (asset.base64 && asset.base64.trim().length > 0) {
    const cleaned = stripDataUriPrefix(asset.base64);
    return {
      bytes: decodeBase64ToBytes(cleaned),
      base64: cleaned,
      mimeType: normalizedMime,
    };
  }

  if (asset.uri.startsWith('data:')) {
    const cleaned = stripDataUriPrefix(asset.uri);
    return {
      bytes: decodeBase64ToBytes(cleaned),
      base64: cleaned,
      mimeType: normalizedMime,
    };
  }

  const res = await fetch(asset.uri);
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  return {
    bytes,
    base64: encodeBytesToBase64(bytes),
    mimeType: normalizedMime,
  };
}

function buildMultipartPayload(
  fieldName: string,
  fileName: string,
  mimeType: string,
  fileBytes: Uint8Array
): { body: Uint8Array; contentType: string } {
  const boundary = `----CampusFindBoundary${Date.now().toString(36)}`;
  const headerStr =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="${fieldName}"; filename="${fileName}"\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;
  const footerStr = `\r\n--${boundary}--\r\n`;
  const encoder = new TextEncoder();
  const headerBytes = encoder.encode(headerStr);
  const footerBytes = encoder.encode(footerStr);

  const merged = new Uint8Array(headerBytes.length + fileBytes.length + footerBytes.length);
  merged.set(headerBytes, 0);
  merged.set(fileBytes, headerBytes.length);
  merged.set(footerBytes, headerBytes.length + fileBytes.length);

  return {
    body: merged,
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

async function uploadBytesDirectToSupabaseStorage(
  accessToken: string,
  storagePath: string,
  bytes: Uint8Array,
  contentType: string
): Promise<{ publicUrl: string; storagePath: string }> {
  if (!isSupabaseConfigured || !SUPABASE_PROJECT_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Supabase depolama yapılandırması eksik.');
  }

  const encodedPath = storagePath
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  const uploadUrl = `${SUPABASE_PROJECT_URL}/storage/v1/object/item-photos/${encodedPath}`;
  const resp = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': contentType,
      'x-upsert': 'true',
      'cache-control': 'max-age=3600',
    },
    body: bytes as unknown as BodyInit,
  });

  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const errBody = (await resp.json()) as { message?: string; error?: string };
      detail = errBody.message || errBody.error || detail;
    } catch {
      // JSON degilse HTTP kodunu koru
    }
    if (detail.toLowerCase().includes('row-level security') || resp.status === 403) {
      throw new Error(
        'Supabase Storage yetki politikası eksik. Lütfen Supabase SQL Editor’de database/004_storage_and_avatar.sql dosyasını çalıştırın.'
      );
    }
    throw new Error(`Depolama yükleme hatası: ${detail}`);
  }

  return {
    publicUrl: `${SUPABASE_PROJECT_URL}/storage/v1/object/public/item-photos/${encodedPath}`,
    storagePath,
  };
}

async function resolveCurrentUserId(accessToken: string): Promise<string> {
  if (supabase) {
    const sessionRes = await supabase.auth.getSession();
    if (sessionRes.data.session?.user?.id) {
      return sessionRes.data.session.user.id;
    }
    const userRes = await supabase.auth.getUser(accessToken);
    if (userRes.data.user?.id) {
      return userRes.data.user.id;
    }
  }
  const me = await fetchMe(accessToken);
  return me.id;
}

export async function uploadProfileAvatar(
  accessToken: string,
  asset: PhotoAssetInput
): Promise<string> {
  const { bytes, base64, mimeType } = await extractImagePayload(asset);
  let avatarUrl: string | null = null;
  let lastError = 'Profil fotoğrafı yüklenemedi.';

  // 1. Katman: Backend /api/v1/auth/avatar (320x320 sunucu sikistirmali)
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/avatar`, {
      method: 'POST',
      headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64_data: base64,
        mime_type: mimeType,
      }),
    });
    if (response.ok) {
      const updated = (await response.json()) as UserProfile;
      avatarUrl = updated.avatar_url ?? null;
    } else if (response.status !== 404) {
      lastError = await parseErrorMessage(response, 'Profil fotoğrafı yüklenemedi');
    }
  } catch (err) {
    if (err instanceof Error && err.message) {
      lastError = err.message;
    }
  }

  // 2. Katman: Dogrudan Supabase Storage REST yuklemesi (FormData kullanmadan saf Uint8Array)
  if (!avatarUrl) {
    try {
      const uid = await resolveCurrentUserId(accessToken);
      const uploaded = await uploadBytesDirectToSupabaseStorage(
        accessToken,
        `avatars/${uid}.jpg`,
        bytes,
        mimeType
      );
      avatarUrl = `${uploaded.publicUrl}?v=${Date.now()}`;
      if (supabase) {
        try {
          await supabase.from('users').update({ avatar_url: avatarUrl }).eq('id', uid);
        } catch {
          // 004 migration oncesi users.avatar_url yoksa sessizce gec
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : lastError;
    }
  }

  if (!avatarUrl) {
    throw new Error(lastError);
  }

  if (supabase) {
    try {
      await supabase.auth.updateUser({ data: { avatar_url: avatarUrl } });
    } catch {
      // Metadata senkronu opsiyonel
    }
  }

  return avatarUrl;
}

export async function removeProfileAvatar(accessToken: string): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/v1/auth/avatar`, {
      method: 'DELETE',
      headers: authHeaders(accessToken),
    });
  } catch {
    // Bulut guncellenmemisse istemci tarafinda temizle
  }

  if (supabase) {
    try {
      const uid = await resolveCurrentUserId(accessToken);
      await supabase.storage
        .from('item-photos')
        .remove([`avatars/${uid}.jpg`, `avatars/${uid}.heic`]);
      try {
        await supabase.from('users').update({ avatar_url: null }).eq('id', uid);
      } catch {
        // Opsiyonel
      }
      await supabase.auth.updateUser({ data: { avatar_url: null } });
    } catch {
      // Sessizce gec
    }
  }
}

// ---- Lokasyon & Istatistikler ----

export async function fetchLocations(): Promise<CampusLocation[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/locations`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Kampüs binaları alınamadı'));
  }
  return (await response.json()) as CampusLocation[];
}

export async function fetchCampusHotspots(): Promise<CampusStatsRecord> {
  const response = await fetch(`${API_BASE_URL}/api/v1/stats/hotspots`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Yerleşke istatistikleri alınamadı'));
  }
  return (await response.json()) as CampusStatsRecord;
}

// ---- Ilanlar & Fotograf ----

export async function uploadItemPhoto(
  accessToken: string,
  asset: PhotoAssetInput
): Promise<{ photo_url: string; storage_path: string }> {
  const { bytes, base64, mimeType } = await extractImagePayload(asset);
  let lastErrorMessage = 'Fotoğraf yüklenemedi.';

  // 1. Katman: JSON Base64 gonderimi (Render guncel surumde en hizli ve hafif yol)
  try {
    const jsonResp = await fetch(`${API_BASE_URL}/api/v1/items/upload-photo-base64`, {
      method: 'POST',
      headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64_data: base64,
        mime_type: mimeType,
      }),
    });
    if (jsonResp.ok) {
      return (await jsonResp.json()) as { photo_url: string; storage_path: string };
    }
    if (jsonResp.status === 401 || jsonResp.status === 413) {
      throw new Error(await parseErrorMessage(jsonResp, 'Fotoğraf yüklenemedi'));
    }
    if (jsonResp.status !== 404) {
      lastErrorMessage = await parseErrorMessage(jsonResp, 'Fotoğraf yüklenemedi');
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('401') || err.message.includes('10 MB'))) {
      throw err;
    }
  }

  // 2. Katman: Dogrudan Supabase Storage REST yuklemesi (saf Uint8Array, FormData yok, 512MB Render OOM riski yok)
  try {
    const uid = await resolveCurrentUserId(accessToken);
    const storagePath = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const uploaded = await uploadBytesDirectToSupabaseStorage(
      accessToken,
      storagePath,
      bytes,
      mimeType
    );
    return {
      photo_url: uploaded.publicUrl,
      storage_path: uploaded.storagePath,
    };
  } catch (err) {
    if (err instanceof Error && err.message) {
      lastErrorMessage = err.message;
    }
  }

  // 3. Katman: Saf RFC 7578 Uint8Array Multipart (Expo SDK 58 FormDataPart hatasina asla dusmez)
  try {
    const rawName = asset.fileName || `item-${Date.now()}.jpg`;
    const fileName = /\.(jpe?g|png|webp)$/i.test(rawName)
      ? rawName
      : `${rawName.replace(/\.[^.]+$/, '') || 'item'}.jpg`;
    const multipart = buildMultipartPayload('file', fileName, mimeType, bytes);

    const response = await fetch(`${API_BASE_URL}/api/v1/items/upload-photo`, {
      method: 'POST',
      headers: {
        ...authHeaders(accessToken),
        'Content-Type': multipart.contentType,
      },
      body: multipart.body as unknown as BodyInit,
    });
    if (response.ok) {
      return (await response.json()) as { photo_url: string; storage_path: string };
    }
    lastErrorMessage = await parseErrorMessage(response, 'Fotoğraf yüklenemedi');
  } catch (err) {
    if (err instanceof Error && err.message) {
      lastErrorMessage = err.message;
    }
  }

  throw new Error(lastErrorMessage);
}

export async function createItem(
  accessToken: string,
  payload: ItemCreatePayload
): Promise<ItemRecord> {
  const response = await fetch(`${API_BASE_URL}/api/v1/items`, {
    method: 'POST',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'İlan kaydedilemedi'));
  }
  return (await response.json()) as ItemRecord;
}

export async function fetchItems(
  params?: ItemFilterParams,
  accessToken?: string | null
): Promise<ItemRecord[]> {
  const search = new URLSearchParams();
  if (params?.type) search.set('type', params.type);
  if (params?.main_category) search.set('main_category', params.main_category);
  if (params?.location_id != null) search.set('location_id', String(params.location_id));
  if (params?.status) search.set('status', params.status);
  if (params?.q?.trim()) search.set('q', params.q.trim());
  if (params?.mine) search.set('mine', 'true');
  if (params?.limit) search.set('limit', String(params.limit));

  const query = search.toString();
  const response = await fetch(`${API_BASE_URL}/api/v1/items${query ? `?${query}` : ''}`, {
    method: 'GET',
    headers: authHeaders(accessToken),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'İlanlar alınamadı'));
  }
  return (await response.json()) as ItemRecord[];
}

export async function fetchItemById(itemId: string): Promise<ItemRecord> {
  const response = await fetch(`${API_BASE_URL}/api/v1/items/${encodeURIComponent(itemId)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'İlan detayı alınamadı'));
  }
  return (await response.json()) as ItemRecord;
}

export async function updateItem(
  accessToken: string,
  itemId: string,
  payload: ItemUpdatePayload
): Promise<ItemRecord> {
  const response = await fetch(`${API_BASE_URL}/api/v1/items/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'İlan güncellenemedi'));
  }
  return (await response.json()) as ItemRecord;
}

export async function deleteItem(
  accessToken: string,
  itemId: string
): Promise<{ deleted: boolean; id: string }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/items/${encodeURIComponent(itemId)}`, {
    method: 'DELETE',
    headers: authHeaders(accessToken),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'İlan silinemedi'));
  }
  return (await response.json()) as { deleted: boolean; id: string };
}

export async function updateItemStatus(
  accessToken: string,
  itemId: string,
  status: ItemStatus
): Promise<ItemRecord> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/items/${encodeURIComponent(itemId)}/status`,
    {
      method: 'PATCH',
      headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'İlan durumu güncellenemedi'));
  }
  return (await response.json()) as ItemRecord;
}

// ---- Eslestirme & Bildirimler ----

export async function fetchItemMatches(itemId: string): Promise<ItemMatchRecord[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/items/${encodeURIComponent(itemId)}/matches`,
    { method: 'GET', headers: { Accept: 'application/json' } }
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Eşleşmeler alınamadı'));
  }
  return (await response.json()) as ItemMatchRecord[];
}

export async function rematchItem(
  accessToken: string,
  itemId: string
): Promise<ItemMatchRecord[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/items/${encodeURIComponent(itemId)}/rematch`,
    { method: 'POST', headers: authHeaders(accessToken) }
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Yeniden eşleştirme başarısız'));
  }
  return (await response.json()) as ItemMatchRecord[];
}

export async function fetchNotifications(
  accessToken: string,
  unreadOnly = false
): Promise<NotificationRecord[]> {
  const query = unreadOnly ? '?unread_only=true' : '';
  const response = await fetch(`${API_BASE_URL}/api/v1/notifications${query}`, {
    method: 'GET',
    headers: authHeaders(accessToken),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Bildirimler alınamadı'));
  }
  return (await response.json()) as NotificationRecord[];
}

export async function markNotificationRead(
  accessToken: string,
  notificationId: string
): Promise<NotificationRecord> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'PATCH', headers: authHeaders(accessToken) }
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Bildirim okundu işaretlenemedi'));
  }
  return (await response.json()) as NotificationRecord;
}

export async function markAllNotificationsRead(accessToken: string): Promise<number> {
  const response = await fetch(`${API_BASE_URL}/api/v1/notifications/read-all`, {
    method: 'POST',
    headers: authHeaders(accessToken),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Bildirimler okundu işaretlenemedi'));
  }
  const data = (await response.json()) as { unread_count: number };
  return data.unread_count;
}

// ---- Sahiplik Dogrulama, Sohbet & QR Teslim (Faz 3) ----

export async function createClaim(
  accessToken: string,
  payload: { match_id?: string; found_item_id?: string; verification_answer?: string | null }
): Promise<ClaimRecord> {
  const response = await fetch(`${API_BASE_URL}/api/v1/claims`, {
    method: 'POST',
    headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Sahiplik talebi oluşturulamadı'));
  }
  return (await response.json()) as ClaimRecord;
}

export async function fetchMyClaims(accessToken: string): Promise<ClaimRecord[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/claims`, {
    method: 'GET',
    headers: authHeaders(accessToken),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Sahiplik talepleri alınamadı'));
  }
  return (await response.json()) as ClaimRecord[];
}

export async function fetchClaimById(
  accessToken: string,
  claimId: string
): Promise<ClaimRecord> {
  const response = await fetch(`${API_BASE_URL}/api/v1/claims/${encodeURIComponent(claimId)}`, {
    method: 'GET',
    headers: authHeaders(accessToken),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Talep detayı alınamadı'));
  }
  return (await response.json()) as ClaimRecord;
}

export async function reviewClaim(
  accessToken: string,
  claimId: string,
  decision: 'APPROVED' | 'REJECTED'
): Promise<ClaimRecord> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/claims/${encodeURIComponent(claimId)}/review`,
    {
      method: 'PATCH',
      headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    }
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Talep değerlendirilemedi'));
  }
  return (await response.json()) as ClaimRecord;
}

export async function fetchClaimMessages(
  accessToken: string,
  claimId: string
): Promise<ClaimMessageRecord[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/claims/${encodeURIComponent(claimId)}/messages`,
    { method: 'GET', headers: authHeaders(accessToken) }
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Mesajlar alınamadı'));
  }
  return (await response.json()) as ClaimMessageRecord[];
}

export async function sendClaimMessage(
  accessToken: string,
  claimId: string,
  content: string
): Promise<ClaimMessageRecord> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/claims/${encodeURIComponent(claimId)}/messages`,
    {
      method: 'POST',
      headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    }
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Mesaj gönderilemedi'));
  }
  return (await response.json()) as ClaimMessageRecord;
}

export async function verifyClaimHandover(
  accessToken: string,
  claimId: string,
  code: string
): Promise<ClaimRecord> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/claims/${encodeURIComponent(claimId)}/handover`,
    {
      method: 'POST',
      headers: { ...authHeaders(accessToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    }
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Teslim kodu doğrulanamadı'));
  }
  return (await response.json()) as ClaimRecord;
}

export async function cancelClaim(
  accessToken: string,
  claimId: string
): Promise<ClaimRecord> {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/claims/${encodeURIComponent(claimId)}/cancel`,
    {
      method: 'POST',
      headers: authHeaders(accessToken),
    }
  );
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Talep iptal edilemedi'));
  }
  return (await response.json()) as ClaimRecord;
}
