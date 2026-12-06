import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { buildCspHeader, generateCspNonce } from '../../src/infrastructure/security/csp';
import { isTrustedPushEndpoint } from '../../src/core/utils/push-endpoint';
import {
  validateImageUpload,
  prepareValidatedImageUpload,
} from '../../src/core/utils/upload-validation';

function hasByteSequence(haystack: Uint8Array, needle: Uint8Array): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let i = 0; i <= haystack.length - needle.length; i++) {
    let matched = true;
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

describe('CSP header & nonce security', () => {
  test('generateCspNonce gera nonces únicos em Base64 válido', () => {
    const first = generateCspNonce();
    const second = generateCspNonce();

    assert.ok(first.length >= 24);
    assert.ok(second.length >= 24);
    assert.notEqual(first, second);
    assert.match(first, /^[A-Za-z0-9+/=]+$/);
    assert.match(second, /^[A-Za-z0-9+/=]+$/);
  });

  test('buildCspHeader aplica diretivas estritas em produção sem unsafe-eval', () => {
    const nonce = 'YWJjMTIzNDU2Nzg5';
    const header = buildCspHeader({
      nonce,
      supabaseUrl: 'https://demo-project.supabase.co/rest/v1',
      isDev: false,
    });

    const directives = header.split('; ').reduce<Record<string, string>>((acc, entry) => {
      const [name, ...rest] = entry.split(' ');
      acc[name] = rest.join(' ');
      return acc;
    }, {});

    assert.equal(directives['default-src'], "'self'");
    assert.equal(
      directives['script-src'],
      `'self' 'nonce-${nonce}' 'strict-dynamic'`
    );
    assert.equal(directives['script-src'].includes("'unsafe-eval'"), false);
    assert.equal(directives['style-src'], "'self' 'unsafe-inline'");
    assert.equal(
      directives['img-src'],
      "'self' blob: data: https://demo-project.supabase.co"
    );
    assert.equal(directives['font-src'], "'self' data:");
    assert.equal(
      directives['connect-src'],
      "'self' https://demo-project.supabase.co wss://demo-project.supabase.co https://viacep.com.br https://cep.awesomeapi.com.br"
    );
    assert.equal(directives['worker-src'], "'self'");
    assert.equal(directives['manifest-src'], "'self'");
    assert.equal(directives['object-src'], "'none'");
    assert.equal(directives['base-uri'], "'self'");
    assert.equal(directives['form-action'], "'self'");
    assert.equal(directives['frame-ancestors'], "'self'");
    assert.ok(header.includes('upgrade-insecure-requests'));
  });

  test('buildCspHeader permite unsafe-eval apenas em desenvolvimento e omite upgrade-insecure-requests', () => {
    const nonce = generateCspNonce();
    const header = buildCspHeader({
      nonce,
      supabaseUrl: 'https://demo-project.supabase.co',
      isDev: true,
    });

    assert.ok(header.includes(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`));
    assert.equal(header.includes('upgrade-insecure-requests'), false);
  });

  test('buildCspHeader ignora supabaseUrl inválida ou perigosa e sanitiza nonce', () => {
    const malformed = buildCspHeader({
      nonce: 'abc; script-src *',
      supabaseUrl: 'javascript:alert(1)',
      isDev: false,
    });

    assert.equal(malformed.includes('javascript:'), false);
    assert.equal(malformed.includes('script-src *'), false);
    assert.ok(malformed.includes("img-src 'self' blob: data:"));
    assert.ok(
      malformed.includes(
        "connect-src 'self' https://viacep.com.br https://cep.awesomeapi.com.br"
      )
    );
  });
});

describe('Push endpoint SSRF allowlist', () => {
  test('aceita endpoints HTTPS confiáveis de FCM, Mozilla, Apple e Windows', () => {
    const allowed = [
      'https://fcm.googleapis.com/fcm/send/token-abc',
      'https://updates.push.services.mozilla.com/wpush/v2/token-abc',
      'https://web.push.apple.com/Q123456',
      'https://sg2p.push.apple.com/3/device/abc',
      'https://wns2-bl2p.notify.windows.com/w/?token=abc',
    ];

    for (const endpoint of allowed) {
      assert.equal(isTrustedPushEndpoint(endpoint), true, `Esperado permitir ${endpoint}`);
    }
  });

  test('bloqueia http, loopback, metadados de nuvem, portas alternativas e domínios arbitrários', () => {
    const blocked = [
      'http://fcm.googleapis.com/fcm/send/token-abc',
      'https://localhost/push',
      'http://localhost:3000/push',
      'https://127.0.0.1/push',
      'http://169.254.169.254/latest/meta-data/',
      'https://169.254.169.254/latest/meta-data/',
      'https://attacker.example.com/push',
      'https://fcm.googleapis.com.attacker.com/push',
      'https://user:pass@fcm.googleapis.com/fcm/send/token-abc',
      'https://fcm.googleapis.com:8443/fcm/send/token-abc',
      '   https://fcm.googleapis.com/fcm/send/token-abc   ',
      '',
    ];

    for (const endpoint of blocked) {
      assert.equal(isTrustedPushEndpoint(endpoint), false, `Esperado bloquear ${endpoint}`);
    }
  });
});

describe('Image upload validation & EXIF stripping', () => {
  test('aceita PNG/JPEG válidos e rejeita SVG ou HTML disfarçados de .jpg', async () => {
    const validPng = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])],
      'pet.png',
      { type: 'image/png' }
    );
    assert.deepEqual(await validateImageUpload(validPng), {
      valid: true,
      extension: 'png',
      contentType: 'image/png',
    });

    const validJpeg = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46])],
      'pet.jpg',
      { type: 'image/jpeg' }
    );
    assert.deepEqual(await validateImageUpload(validJpeg), {
      valid: true,
      extension: 'jpg',
      contentType: 'image/jpeg',
    });

    const spoofedSvgAsJpg = new File(
      [new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
      'avatar.jpg',
      { type: 'image/jpeg' }
    );
    assert.equal((await validateImageUpload(spoofedSvgAsJpg)).valid, false);

    const directSvg = new File(
      [new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
      'avatar.svg',
      { type: 'image/svg+xml' }
    );
    assert.equal((await validateImageUpload(directSvg)).valid, false);

    const spoofedHtmlAsJpg = new File(
      [new TextEncoder().encode('<!doctype html><html><body><script>alert(1)</script></body></html>')],
      'photo.jpg',
      { type: 'image/jpeg' }
    );
    assert.equal((await validateImageUpload(spoofedHtmlAsJpg)).valid, false);
  });

  test('prepareValidatedImageUpload remove segmento APP1/EXIF e comentário de JPEG mantendo estrutura válida', async () => {
    const craftedJpegBytes = Uint8Array.from([
      0xff, 0xd8, // SOI
      0xff, 0xe0, 0x00, 0x10, // APP0 (JFIF)
      0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
      0xff, 0xe1, 0x00, 0x10, // APP1 (EXIF with GPS marker)
      0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x47, 0x50, 0x53, 0x2d, 0x4c, 0x41, 0x54, 0x31,
      0xff, 0xfe, 0x00, 0x07, // COM comment
      0x48, 0x65, 0x6c, 0x6c, 0x6f,
      0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, // SOS
      0x12, 0x34, 0x56, // scan data
      0xff, 0xd9, // EOI
    ]);

    const jpegFile = new File([craftedJpegBytes], 'consulta.jpg', { type: 'image/jpeg' });
    const prepared = await prepareValidatedImageUpload(jpegFile);

    assert.equal(prepared.valid, true);
    if (!prepared.valid) return;

    assert.equal(prepared.extension, 'jpg');
    assert.equal(prepared.contentType, 'image/jpeg');
    assert.equal(prepared.bytes[0], 0xff);
    assert.equal(prepared.bytes[1], 0xd8);
    assert.equal(prepared.bytes[prepared.bytes.length - 2], 0xff);
    assert.equal(prepared.bytes[prepared.bytes.length - 1], 0xd9);
    assert.ok(prepared.bytes.length < craftedJpegBytes.length);
    assert.equal(hasByteSequence(prepared.bytes, Uint8Array.of(0xff, 0xe1)), false);
    assert.equal(hasByteSequence(prepared.bytes, new TextEncoder().encode('GPS-LAT1')), false);
    assert.equal(hasByteSequence(prepared.bytes, Uint8Array.of(0xff, 0xfe)), false);
    assert.equal(hasByteSequence(prepared.bytes, Uint8Array.of(0xff, 0xda)), true);
  });
});
