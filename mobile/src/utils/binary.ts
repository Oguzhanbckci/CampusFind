// Saf ikili veri / Base64 / RFC 7578 multipart yardimcilari.
// Node v26 native test runner ile uyumluluk icin dis bagimlilik veya '@/...' alias kullanilmaz.

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function stripDataUriPrefix(raw: string): string {
  return raw
    .trim()
    .replace(/^data:[^;]+;base64,/i, '')
    .replace(/[^A-Za-z0-9+/=]/g, '');
}

export function decodeBase64ToBytes(rawBase64: string): Uint8Array {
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

export function encodeBytesToBase64(bytes: Uint8Array): string {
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

export function buildMultipartPayload(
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
