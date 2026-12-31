import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getCategoryDisplayLabel } from '../src/constants/taxonomy.ts';
import {
  buildMultipartPayload,
  decodeBase64ToBytes,
  encodeBytesToBase64,
  stripDataUriPrefix,
} from '../src/utils/binary.ts';

describe('taxonomy helpers', () => {
  it('resolves standard category and subcategory labels in Turkish', () => {
    const info = getCategoryDisplayLabel('elektronik', 'kulaklik');
    assert.equal(info.mainLabel, 'Elektronik');
    assert.equal(info.subLabel, 'Kulaklık');
    assert.equal(info.displayLabel, 'Kulaklık');
  });

  it('maps legacy demo category aliases to readable Turkish labels', () => {
    assert.equal(getCategoryDisplayLabel('canta', 'sirt_cantasi').mainLabel, 'Çanta & Giyim');
    assert.equal(
      getCategoryDisplayLabel('cuzdan_kart', 'ogrenci_karti').displayLabel,
      'Kimlik / Öğrenci Kartı'
    );
    assert.equal(
      getCategoryDisplayLabel('elektronik', 'laptop_sarj').displayLabel,
      'Şarj Aleti / Kablo'
    );
  });
});

describe('binary & base64 helpers', () => {
  it('strips data URI prefixes and whitespace cleanly', () => {
    const cleaned = stripDataUriPrefix('  data:image/jpeg;base64,AQI= \n');
    assert.equal(cleaned, 'AQI=');
  });

  it('round-trips arbitrary bytes through base64 encode and decode', () => {
    const sample = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const encoded = encodeBytesToBase64(sample);
    const decoded = decodeBase64ToBytes(`data:image/jpeg;base64,${encoded}`);
    assert.deepEqual(decoded, sample);
  });

  it('builds valid RFC 7578 multipart payload with boundary and filename', () => {
    const payloadBytes = new Uint8Array([72, 105, 33]);
    const result = buildMultipartPayload('file', 'photo.jpg', 'image/jpeg', payloadBytes);
    assert.match(result.contentType, /^multipart\/form-data; boundary=----CampusFindBoundary/);

    const boundary = result.contentType.split('boundary=')[1];
    const asText = new TextDecoder().decode(result.body);
    assert.ok(asText.includes(`--${boundary}\r\n`));
    assert.ok(asText.includes('Content-Disposition: form-data; name="file"; filename="photo.jpg"'));
    assert.ok(asText.includes('Content-Type: image/jpeg'));
    assert.ok(asText.includes('Hi!'));
    assert.ok(asText.includes(`--${boundary}--\r\n`));
  });
});
