// Build-time image pipeline: download every image referenced by the content
// snapshot, normalise it (<=1600px wide, WebP), upload it to OSS and rewrite the
// block URLs to /images/<hash>.webp.
//
// Notion's S3 URLs are pre-signed and expire after ~1h, so a statically
// generated site can never reference them directly.
//
// Usage:
//   node scripts/images.mjs                 # process content/posts/*.json
//   node scripts/images.mjs --probe <url>   # single image smoke test
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const DIR = process.env.CONTENT_DIR ?? 'content/posts';
const TMP = '.images-tmp';
const BUCKET = process.env.OSS_BUCKET ?? 'oss://renhanquan-site';
const PREFIX = 'images/';
const LIMIT = 4;
const TIMEOUT_MS = 25000;
const MAX_WIDTH = 1600;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const QUALITY = 80;
const ALLOWED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/avif',
  'image/tiff',
  'image/gif',
]);
const ALLOWED_FORMATS = new Set(['png', 'jpeg', 'webp', 'avif', 'tiff', 'gif']);
// Notion's built-in page covers are served from its own CDN and are tiny
// gradients; re-hosting them adds nothing.
const SKIP_COVER_HOSTS = new Set(['app.notion.com']);
const INDEX = path.join(path.dirname(DIR), 'posts.index.json');
const SAFE_KEY = /^[a-f0-9]{16}\.webp$/;

const hash = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

function isPrivateIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  return (
    a === 0 ||                                // 0.0.0.0/8
    a === 10 ||                               // 10.0.0.0/8
    (a === 100 && b >= 64 && b <= 127) ||     // 100.64.0.0/10 (CGNAT + Aliyun metadata 100.100.100.200)
    a === 127 ||                              // 127.0.0.0/8
    (a === 169 && b === 254) ||               // 169.254.0.0/16 (link-local / cloud metadata)
    (a === 172 && b >= 16 && b <= 31) ||      // 172.16.0.0/12
    (a === 192 && b === 168) ||               // 192.168.0.0/16
    a >= 224                                  // multicast / reserved
  );
}

export function isPrivateIP(raw) {
  const ip = raw.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIPv4(ip);
  if (family !== 6) return false;
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIP(mapped) === 4) return isPrivateIPv4(mapped);
    const hex = mapped.split(':');
    if (hex.length === 2) {
      const hi = parseInt(hex[0], 16);
      const lo = parseInt(hex[1], 16);
      if (Number.isInteger(hi) && Number.isInteger(lo)) {
        return isPrivateIPv4(`${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`);
      }
    }
  }
  const first = parseInt(ip.split(':')[0] || '0', 16);
  // fc00::/7 (ULA), fe80::/10 (link-local), ff00::/8 (multicast)
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
}

export function validateImageUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('invalid image URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('unsupported protocol: ' + parsed.protocol);
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL credentials are not allowed');
  }
  const host = parsed.hostname.replace(/\.$/, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('disallowed host: ' + host);
  }
  if (isPrivateIP(host)) {
    throw new Error('disallowed private IP: ' + host);
  }
  return parsed;
}

async function assertPublicDestination(parsed, lookup = dns.lookup) {
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIP(host)) throw new Error('disallowed private IP: ' + host);
    return;
  }
  let records;
  try {
    records = await lookup(host, { all: true });
  } catch {
    return;
  }
  for (const rec of records) {
    if (isPrivateIP(rec.address)) {
      throw new Error('host resolved to private IP: ' + host);
    }
  }
}

async function readBounded(res, maxBytes = MAX_BYTES) {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new Error(`image too large: ${declared} bytes (max ${maxBytes})`);
  }
  if (!res.body) return Buffer.alloc(0);
  const chunks = [];
  let total = 0;
  for await (const chunk of res.body) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error(`image exceeds ${maxBytes} byte limit`);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks, total);
}

export async function fetchImage(url, { fetchImpl = fetch, lookup = dns.lookup, maxBytes = MAX_BYTES } = {}) {
  let current = validateImageUrl(url);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicDestination(current, lookup);
    const res = await fetchImpl(current.href, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'manual',
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error('too many or invalid redirects');
      }
      current = validateImageUrl(new URL(location, current).href);
      continue;
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_TYPES.has(type)) {
      throw new Error('unsupported image content-type: ' + (type || 'missing'));
    }
    const buf = await readBounded(res, maxBytes);
    if (buf.length === 0) throw new Error('empty image response');
    return { buf, type };
  }
  throw new Error('too many redirects');
}

export async function normalise(img) {
  if (!ALLOWED_TYPES.has(img.type)) {
    throw new Error('unsupported image content-type: ' + (img.type || 'missing'));
  }
  const animated = img.type === 'image/gif';
  const meta = await sharp(img.buf, { animated }).metadata();
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
    throw new Error('unsupported decoded image format: ' + (meta.format || 'unknown'));
  }
  let pipeline = sharp(img.buf, { animated: meta.format === 'gif' });
  if (meta.format !== 'gif') pipeline = pipeline.rotate();
  const data = await pipeline
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: QUALITY, effort: 4 })
    .toBuffer();
  return { data, ext: 'webp' };
}

function upload() {
  execFileSync('ossutil', [
    'cp', '-r', TMP + '/', BUCKET + '/' + PREFIX,
    '--cache-control', 'public,max-age=31536000,immutable', '-u', '-f', '-q',
  ], { stdio: 'inherit' });
}

function walk(blocks, fn) {
  for (const b of blocks ?? []) {
    fn(b);
    if (b.children?.length) walk(b.children, fn);
  }
}

const CACHE = '.images-cache';
const cacheFile = (url) => path.join(CACHE, hash(Buffer.from(url)) + '.json');

function shouldSkipCover(cover) {
  try {
    return SKIP_COVER_HOSTS.has(new URL(cover).hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function processOne(url) {
  try {
    const cached = JSON.parse(await fs.readFile(cacheFile(url), 'utf8'));
    if (cached && typeof cached.key === 'string' && SAFE_KEY.test(cached.key)) return cached;
  } catch {}
  const src = await fetchImage(url);
  const { data, ext } = await normalise(src);
  const key = hash(data) + '.' + ext;
  await fs.writeFile(path.join(TMP, key), data);
  const out = { key, bytesIn: src.buf.length, bytesOut: data.length };
  await fs.writeFile(cacheFile(url), JSON.stringify(out));
  return out;
}

async function main() {
  const probeIdx = process.argv.indexOf('--probe');
  await fs.mkdir(TMP, { recursive: true });
  await fs.mkdir(CACHE, { recursive: true });

  if (probeIdx > -1) {
    const url = process.argv[probeIdx + 1];
    if (!url) throw new Error('--probe needs a URL');
    const r = await processOne(url);
    upload();
    console.log('in ' + Math.round(r.bytesIn / 1024) + 'KB -> out ' + Math.round(r.bytesOut / 1024) + 'KB');
    console.log('https://www.renhanquan.com/' + PREFIX + r.key);
    return;
  }

  const files = (await fs.readdir(DIR)).filter((f) => f.endsWith('.json'));
  const jobs = [];
  const parsed = [];

  for (const file of files) {
    const full = path.join(DIR, file);
    const doc = JSON.parse(await fs.readFile(full, 'utf8'));
    parsed.push([full, doc]);
    walk(doc.blocks, (b) => {
      if (b.type !== 'image') return;
      const url = b.image?.file?.url ?? b.image?.external?.url;
      if (typeof url === 'string' && url.startsWith('http')) jobs.push({ url });
    });

    const cover = doc.post?.cover_url;
    if (typeof cover === 'string' && cover.startsWith('http') && !shouldSkipCover(cover)) {
      jobs.push({ url: cover });
    }
  }

  console.log(jobs.length + ' remote images found');

  const results = new Map();
  let cursor = 0;
  let failed = 0;

  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      try {
        if (!results.has(job.url)) results.set(job.url, await processOne(job.url));
      } catch (err) {
        failed++;
        console.warn('fail ' + job.url.slice(0, 60) + ': ' + err.message);
        results.set(job.url, null);
      }
    }
  }
  await Promise.all(Array.from({ length: LIMIT }, worker));

  let rewritten = 0;
  const coverBySlug = new Map();

  for (const [full, doc] of parsed) {
    walk(doc.blocks, (b) => {
      if (b.type !== 'image') return;
      const url = b.image?.file?.url ?? b.image?.external?.url;
      const r = results.get(url);
      if (!r) return;
      b.image = { caption: b.image?.caption ?? [], type: 'external', external: { url: '/' + PREFIX + r.key } };
      rewritten++;
    });

    const cover = doc.post?.cover_url;
    const rc = typeof cover === 'string' ? results.get(cover) : null;
    if (rc) {
      doc.post.cover_url = '/' + PREFIX + rc.key;
      rewritten++;
    }
    if (doc.post?.slug) coverBySlug.set(doc.post.slug, doc.post.cover_url ?? null);

    await fs.writeFile(full, JSON.stringify(doc, null, 2) + String.fromCharCode(10));
  }

  // Keep the list index in sync so PostCard/OG images use the rewritten covers.
  try {
    const index = JSON.parse(await fs.readFile(INDEX, 'utf8'));
    for (const post of index) {
      if (coverBySlug.has(post.slug)) post.cover_url = coverBySlug.get(post.slug);
    }
    await fs.writeFile(INDEX, JSON.stringify(index, null, 2) + String.fromCharCode(10));
  } catch {}

  upload();
  const total = [...results.values()].filter(Boolean);
  const inBytes = total.reduce((a, r) => a + r.bytesIn, 0);
  const outBytes = total.reduce((a, r) => a + r.bytesOut, 0);
  console.log('rewrote ' + rewritten + ' blocks / ' + total.length + ' unique images (' +
    (inBytes / 1024 / 1024).toFixed(1) + 'MB -> ' + (outBytes / 1024 / 1024).toFixed(1) + 'MB), ' + failed + ' failed');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(err); process.exit(1); });
}