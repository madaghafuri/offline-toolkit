// Post-build SRI (Subresource Integrity) injector (ADR-0003 layer 3).
//
// Reads dist/index.html, finds every <script src="/assets/..."> and
// <link href="/assets/..."> tag referencing a bundled asset, computes
// a SHA-384 hash of the asset's bytes, and injects integrity="..."
// + crossorigin="anonymous" onto the tag. Writes index.html back.
//
// This is the SRI layer ADR-0003 asks for; CSP script-src 'self'
// (layer 1) and bundled deps (layer 2) are already enforced at build
// time. SRI protects against a build-time compromise or a CDN cache
// poisoning swapping the asset at rest.
//
// No new dependency — uses node:crypto and a tiny regex parser, so the
// supply-chain surface stays minimal (ADR-0003 "bundled deps" extends
// to build tooling too).

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const distDir = 'dist';
const indexHtml = join(distDir, 'index.html');
if (!existsSync(indexHtml)) {
  console.error('[sri] dist/index.html not found. Run `vite build` first.');
  process.exit(2);
}

const html = readFileSync(indexHtml, 'utf8');

// Match <script ... src="/..."> and <link ... href="/..."> for same-origin
// assets (anything that resolves to a file in dist/, e.g. /assets/...
// or /index.css at the root). User-data blobs (blob:/data:) are skipped.
// SRI applies only to <script> and <link rel="stylesheet"/"preload"> —
// browsers ignore `integrity` on icon/manifest links. Those are covered
// by CSP `img-src 'self'` and `manifest-src 'self'` (ADR-0003 layer 1).
const TAG_RE =
  /(<(?:script|link)\b[^>]*?\b(?:src|href)="(\/[^"]+\.(?:js|css|mjs|woff2?))"[^>]*?>)/g;

function sha384(filePath) {
  const buf = readFileSync(join(distDir, filePath.replace(/^\//, '')));
  const b64 = createHash('sha384').update(buf).digest('base64');
  return `sha384-${b64}`;
}

let patched = html;
let count = 0;
const seen = new Set();

patched = patched.replace(TAG_RE, (fullTag, tag, assetPath) => {
  if (seen.has(assetPath)) return fullTag;
  seen.add(assetPath);
  if (!existsSync(join(distDir, assetPath.replace(/^\//, '')))) return fullTag;

  const integrity = sha384(assetPath);
  let newTag = tag;
  if (/\bintegrity=/.test(newTag)) {
    // Replace existing integrity attribute.
    newTag = newTag.replace(/\bintegrity="[^"]*"/, `integrity="${integrity}"`);
  } else {
    // Insert before the closing >.
    newTag = newTag.replace(/\s*\/?>$/, ` integrity="${integrity}" crossorigin="anonymous"$&`);
  }
  count++;
  return newTag;
});

writeFileSync(indexHtml, patched);
console.error(`[sri] Injected integrity on ${count} tag(s) in ${indexHtml}.`);