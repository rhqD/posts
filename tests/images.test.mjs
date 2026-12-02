import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { fetchImage, normalise, validateImageUrl } from '../scripts/images.mjs';

const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];

test('validateImageUrl rejects non-http, credentials, and private/metadata destinations', () => {
  const rejected = [
    'file:///etc/passwd',
    'data:image/png;base64,AAAA',
    'javascript:alert(1)',
    'https://user:pass@example.com/pic.png',
    'http://localhost/pic.png',
    'http://sub.localhost/pic.png',
    'http://printer.local/pic.png',
    'http://metadata.internal/pic.png',
    'http://127.0.0.1/pic.png',
    'http://10.0.0.1/pic.png',
    'http://172.16.0.1/pic.png',
    'http://192.168.1.1/pic.png',
    'http://169.254.169.254/latest/meta-data/',
    'http://100.100.100.200/latest/meta-data/',
    'http://[::1]/pic.png',
    'http://[::ffff:127.0.0.1]/pic.png',
    'http://[::ffff:100.100.100.200]/pic.png',
    'http://[fe80::1]/pic.png',
    'http://[fc00::1]/pic.png',
  ];
  for (const url of rejected) {
    assert.throws(() => validateImageUrl(url), `expected rejection for ${url}`);
  }
  assert.equal(validateImageUrl('https://example.com/a.png').hostname, 'example.com');
});

test('fetchImage rejects SVG, spoofed image/html, private DNS, private redirects, and oversized payloads', async () => {
  const png = await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 20, g: 120, b: 80 } },
  }).png().toBuffer();

  for (const type of ['image/svg+xml', 'image/svg', 'image/html', 'text/html', '']) {
    await assert.rejects(
      fetchImage('https://example.com/pic', {
        lookup: publicLookup,
        fetchImpl: async () => new Response(png, { status: 200, headers: type ? { 'content-type': type } : {} }),
      }),
      /unsupported image content-type/,
    );
  }

  await assert.rejects(
    fetchImage('https://rebind.example/pic.png', {
      lookup: async () => [{ address: '100.100.100.200', family: 4 }],
      fetchImpl: async () => { throw new Error('should not fetch'); },
    }),
    /private IP/,
  );

  await assert.rejects(
    fetchImage('https://example.com/redirect', {
      lookup: publicLookup,
      fetchImpl: async () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/secret.png' } }),
    }),
    /disallowed private IP/,
  );

  await assert.rejects(
    fetchImage('https://example.com/too-big-header.png', {
      lookup: publicLookup,
      maxBytes: 100,
      fetchImpl: async () => new Response(Buffer.alloc(200), {
        status: 200,
        headers: { 'content-type': 'image/png', 'content-length': '200' },
      }),
    }),
    /too large/,
  );

  await assert.rejects(
    fetchImage('https://example.com/too-big-stream.png', {
      lookup: publicLookup,
      maxBytes: 100,
      fetchImpl: async () => new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(60));
          controller.enqueue(new Uint8Array(60));
          controller.close();
        },
      }), { status: 200, headers: { 'content-type': 'image/png' } }),
    }),
    /byte limit/,
  );

  let hops = 0;
  const ok = await fetchImage('https://example.com/start.png', {
    lookup: publicLookup,
    fetchImpl: async (href) => {
      hops++;
      if (href.endsWith('/start.png')) {
        return new Response(null, { status: 302, headers: { location: 'https://cdn.example.com/final.png' } });
      }
      return new Response(png, { status: 200, headers: { 'content-type': 'image/png; charset=binary' } });
    },
  });
  assert.equal(hops, 2);
  assert.equal(ok.type, 'image/png');
  assert.deepEqual(ok.buf, png);
});

test('normalise re-encodes raster images to WebP and rejects disguised SVGs or HTML', async () => {
  const png = await sharp({
    create: { width: 16, height: 16, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 1 } },
  }).png().toBuffer();

  const out = await normalise({ buf: png, type: 'image/png' });
  assert.equal(out.ext, 'webp');
  assert.equal((await sharp(out.data).metadata()).format, 'webp');

  const gif = await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 200, g: 50, b: 50 } },
  }).gif().toBuffer();
  const gifOut = await normalise({ buf: gif, type: 'image/gif' });
  assert.equal(gifOut.ext, 'webp');
  assert.equal((await sharp(gifOut.data).metadata()).format, 'webp');

  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');
  await assert.rejects(normalise({ buf: svg, type: 'image/svg+xml' }), /unsupported image content-type/);
  await assert.rejects(normalise({ buf: svg, type: 'image/png' }), /unsupported decoded image format/);

  const html = Buffer.from('<!doctype html><html><body>not an image</body></html>');
  await assert.rejects(normalise({ buf: html, type: 'image/html' }), /unsupported image content-type/);
  await assert.rejects(normalise({ buf: html, type: 'image/png' }));
});
