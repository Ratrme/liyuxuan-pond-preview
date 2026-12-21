#!/usr/bin/env node
/**
 * Build a self-contained, read-only GitHub Pages preview from the local
 * liyuxuan blue-pond redesign. Requires the local preview server on :3000.
 *
 * Usage (from this repository):
 *   node tools/export-preview.mjs
 *
 * Optional environment overrides:
 *   PREVIEW_SOURCE       sibling niuniuweb checkout (default ../niuniuweb)
 *   PREVIEW_ORIGIN       local dev-preview origin (default http://127.0.0.1:3000)
 *   PREVIEW_MEDIA_ORIGIN media origin (default https://nncm.top)
 *   PREVIEW_BASE         GitHub Pages project base (default /liyuxuan-pond-preview/)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SOURCE = path.resolve(process.env.PREVIEW_SOURCE || path.join(ROOT, '..', 'niuniuweb'));
const ORIGIN = (process.env.PREVIEW_ORIGIN || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const MEDIA_ORIGIN = (process.env.PREVIEW_MEDIA_ORIGIN || 'https://nncm.top').replace(/\/+$/, '');
let SITE_BASE = process.env.PREVIEW_BASE || '/liyuxuan-pond-preview/';
if (!SITE_BASE.startsWith('/')) SITE_BASE = '/' + SITE_BASE;
if (!SITE_BASE.endsWith('/')) SITE_BASE += '/';
const DOCS = path.join(ROOT, 'docs');
const SLUG = 'liyuxuan';
const API_URL = `${ORIGIN}/api/cosmos/star/${SLUG}`;
const REPORT_ONLY = process.argv.includes('--report');

const now = new Date();
const buildId = now.toISOString().replace(/[-:TZ.]/g, '').slice(0, 12);
const dateParts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).formatToParts(now).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
const localTime = `${dateParts.year}-${dateParts.month}-${dateParts.day} ${dateParts.hour}:${dateParts.minute}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchBuffer(url, { tries = 4, timeout = 45000 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'liyuxuan-pond-preview/1.0' },
        signal: AbortSignal.timeout(timeout),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      if (!buffer.length) throw new Error('empty response');
      return { buffer, contentType: response.headers.get('content-type') || '' };
    } catch (error) {
      lastError = error;
      if (attempt < tries) await sleep(350 * attempt);
    }
  }
  throw new Error(`Unable to fetch ${url}: ${lastError?.message || lastError}`);
}

async function pool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  let completed = 0;
  async function run() {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
      completed++;
      if (items.length >= 40 && (completed % 25 === 0 || completed === items.length)) {
        console.log(`  media ${completed}/${items.length}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results;
}

function collectStrings(value, output = new Set()) {
  if (typeof value === 'string') output.add(value);
  else if (Array.isArray(value)) value.forEach((item) => collectStrings(item, output));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => collectStrings(item, output));
  return output;
}

function rewriteSnapshot(value, avatarMap) {
  if (Array.isArray(value)) return value.map((item) => rewriteSnapshot(item, avatarMap));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewriteSnapshot(item, avatarMap)]));
  }
  if (typeof value !== 'string') return value;
  if (/^\/(?:assets|stars|uploads)\//.test(value)) return SITE_BASE + value.slice(1);
  if (avatarMap.has(value)) return avatarMap.get(value);
  return value;
}

function rewriteRefs(text) {
  return text.replace(/(["'(`])\/(assets|stars|uploads)\//g, (_, lead, dir) => `${lead}${SITE_BASE}${dir}/`);
}

function extensionFor(contentType) {
  if (contentType.includes('png')) return 'png';
  if (contentType.includes('webp')) return 'webp';
  if (contentType.includes('gif')) return 'gif';
  if (contentType.includes('svg')) return 'svg';
  return 'jpg';
}

async function main() {
  if (REPORT_ONLY) {
    console.log(JSON.stringify({ source: SOURCE, docs: DOCS, origin: ORIGIN, mediaOrigin: MEDIA_ORIGIN, siteBase: SITE_BASE }, null, 2));
    return;
  }

  console.log(`Building standalone preview ${SITE_BASE}`);
  console.log(`Source: ${SOURCE}`);
  const started = Date.now();
  const api = await fetchBuffer(API_URL);
  let snapshot;
  try { snapshot = JSON.parse(api.buffer.toString('utf8')); }
  catch (error) { throw new Error(`Preview API did not return JSON (is ${ORIGIN} the local preview server?): ${error.message}`); }
  if (!snapshot.star || !Array.isArray(snapshot.clips) || !Array.isArray(snapshot.notes)) {
    throw new Error('Preview API response does not look like the liyuxuan payload.');
  }
  if (!Array.isArray(snapshot.wallpapers) || !snapshot.wallpapers.length) {
    throw new Error('Preview API returned no gallery data.');
  }

  const allStrings = [...collectStrings(snapshot)];
  const uploads = [...new Set(allStrings.filter((value) => value.startsWith('/uploads/')).map((value) => value.split(/[?#]/)[0]))];
  const avatarPaths = [...new Set(allStrings.filter((value) => /^\/api\/room-avatar\/[0-9]+$/.test(value)))];
  console.log(`Snapshot: ${snapshot.clips.length} clips, ${snapshot.wallpapers.length} wallpapers, ${snapshot.stickers.length} stickers, ${snapshot.fanart.length} fanart, ${snapshot.notes.length} notes, ${snapshot.memes.length} memes`);
  console.log(`Assets: ${uploads.length} uploaded images, ${avatarPaths.length} room avatars`);

  await fs.rm(DOCS, { recursive: true, force: true });
  for (const dir of ['assets', 'stars/liyuxuan/assets', 'preview-data', 'uploads/room-avatars']) {
    await fs.mkdir(path.join(DOCS, dir), { recursive: true });
  }

  // 1. Download every uploaded image referenced by the snapshot, preserving names.
  const uploadRoot = path.resolve(DOCS, 'uploads');
  let mediaBytes = 0;
  await pool(uploads, 6, async (assetPath) => {
    const rel = assetPath.replace(/^\/uploads\//, '');
    const target = path.resolve(uploadRoot, rel);
    if (!target.startsWith(uploadRoot + path.sep)) throw new Error(`Unsafe upload path: ${assetPath}`);
    const media = await fetchBuffer(MEDIA_ORIGIN + assetPath);
    if (media.contentType && !/^(image\/|application\/octet-stream)/i.test(media.contentType)) {
      throw new Error(`Unexpected content type for ${assetPath}: ${media.contentType}`);
    }
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, media.buffer);
    mediaBytes += media.buffer.length;
    return { target, bytes: media.buffer.length };
  });

  // 2. Mirror the small room-avatar proxies used in the data payload.
  const avatarMap = new Map();
  await pool(avatarPaths, 4, async (avatarPath) => {
    const id = avatarPath.split('/').pop();
    const avatar = await fetchBuffer(ORIGIN + avatarPath, { timeout: 30000 });
    const rel = `uploads/room-avatars/${id}.${extensionFor(avatar.contentType)}`;
    await fs.writeFile(path.join(DOCS, rel), avatar.buffer);
    avatarMap.set(avatarPath, SITE_BASE + rel);
    mediaBytes += avatar.buffer.length;
  });

  // 3. Write a data snapshot whose image URLs point to bundled local files.
  const publishedSnapshot = rewriteSnapshot(snapshot, avatarMap);
  await fs.writeFile(
    path.join(DOCS, 'preview-data', 'cosmos-star-liyuxuan.json'),
    JSON.stringify(publishedSnapshot),
    'utf8'
  );

  // 4. Copy and rewrite the actual redesign sources (HTML/CSS/JS).
  const textFiles = [
    ['stars/liyuxuan/index.html', 'index.html'],
    ['stars/liyuxuan/style.css', 'stars/liyuxuan/style.css'],
    ['stars/liyuxuan/app.js', 'stars/liyuxuan/app.js'],
    ['stars/liyuxuan/assets/ambient.js', 'stars/liyuxuan/assets/ambient.js'],
    ['public/assets/star-modules.css', 'assets/star-modules.css'],
    ['public/assets/star-modules.js', 'assets/star-modules.js'],
  ];
  for (const [from, to] of textFiles) {
    let text = await fs.readFile(path.join(SOURCE, from), 'utf8');
    text = rewriteRefs(text);
    text = text.replace(/__V_[A-Z0-9_]+__/g, buildId);
    if (to === 'stars/liyuxuan/app.js') {
      text = text.replaceAll("'/data#/room/'", "'https://nncm.top/data#/room/'");
    }
    if (to === 'index.html') {
      // The standalone preview has no sibling modules: send those links to the real site.
      text = text
        .replace(/href="\/"/g, 'href="https://nncm.top/"')
        .replace(/href="\/data(["#])/g, 'href="https://nncm.top/data$1')
        .replace(/href="\/admin"/g, 'href="https://nncm.top/admin"')
        .replace('<title>鲤鱼炫 · 蓝色鱼塘</title>', '<title>鲤鱼炫 · 蓝色鱼塘｜静态预览</title>');

      const headAdditions = [
        '<!-- Standalone preview additions -->',
        '<meta name="robots" content="noindex,nofollow">',
        `<link rel="stylesheet" href="${SITE_BASE}preview.css?v=${buildId}">`,
        `<script defer src="${SITE_BASE}preview-shim.js?v=${buildId}"></script>`,
      ].join('\n');
      if (!text.includes('</head>')) throw new Error('Could not find </head> in the entry HTML.');
      text = text.replace('</head>', `${headAdditions}\n</head>`);

      const notice = [
        '',
        '<!-- Read-only preview disclosure -->',
        '<aside class="ly-preview-notice" id="lyPreviewNotice" role="note" aria-label="静态预览说明">',
        '  <span class="ly-preview-badge">静态预览</span>',
        `  <span class="ly-preview-wide">数据快照于 ${localTime}（香港时间）· 留言、点赞与投稿不会提交</span>`,
        '  <span class="ly-preview-compact">只读快照 · 互动不会提交</span>',
        '  <button type="button" class="ly-preview-close" id="lyPreviewNoticeClose" aria-label="关闭预览说明">×</button>',
        '</aside>',
        `<script defer src="${SITE_BASE}preview-banner.js?v=${buildId}"></script>`,
        '',
      ].join('\n');
      if (!text.includes('</body>')) throw new Error('Could not find </body> in the entry HTML.');
      text = text.replace('</body>', `${notice}</body>`);
    }
    const target = path.join(DOCS, to);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, text, 'utf8');
  }
  for (const [from, to] of [
    ['stars/liyuxuan/assets/liyuxuan-avatar.jpg', 'stars/liyuxuan/assets/liyuxuan-avatar.jpg'],
    ['stars/liyuxuan/cover.jpg', 'stars/liyuxuan/cover.jpg'],
  ]) {
    await fs.copyFile(path.join(SOURCE, from), path.join(DOCS, to));
  }

  // 5. Add our small disclosure assets and the Jekyll opt-out.
  for (const name of ['preview-shim.js', 'preview.css', 'preview-banner.js']) {
    let text = await fs.readFile(path.join(ROOT, 'preview', name), 'utf8');
    text = text.replaceAll('__SITE_BASE__', SITE_BASE).replaceAll('__BUILD_ID__', buildId);
    await fs.writeFile(path.join(DOCS, name), text, 'utf8');
  }
  await fs.writeFile(path.join(DOCS, '.nojekyll'), '');
  await fs.copyFile(path.join(SOURCE, 'LICENSE'), path.join(ROOT, 'LICENSE'));

  const meta = {
    preview: 'liyuxuan-blue-pond',
    title: '鲤鱼炫 · 蓝色鱼塘｜静态预览',
    basePath: SITE_BASE,
    generatedAt: now.toISOString(),
    generatedAtHongKong: localTime,
    readOnly: true,
    counts: {
      clips: snapshot.clips.length,
      wallpapers: snapshot.wallpapers.length,
      stickers: snapshot.stickers.length,
      fanart: snapshot.fanart.length,
      notes: snapshot.notes.length,
      memes: snapshot.memes.length,
      uploadedImages: uploads.length,
      roomAvatars: avatarPaths.length,
    },
    mediaBytes,
    note: 'Static read-only design preview. Likes, submissions, uploads and download counters are disabled.',
  };
  await fs.writeFile(path.join(DOCS, 'preview-data', 'preview-meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');

  let docBytes = 0;
  let docFiles = 0;
  async function countFiles(dir) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await countFiles(full);
      else { docFiles++; docBytes += (await fs.stat(full)).size; }
    }
  }
  await countFiles(DOCS);
  console.log(`Built docs: ${docFiles} files, ${(docBytes / 1024 / 1024).toFixed(2)} MiB, ${((Date.now() - started) / 1000).toFixed(1)}s`);
  console.log(`Build ID: ${buildId} | snapshot: ${localTime} HKT`);
}

main().catch((error) => {
  console.error(`Build failed: ${error.message}`);
  process.exitCode = 1;
});
