// CI guard for ADR-0003: fail if built artifacts reference external http(s):// URLs.
// Scans dist/**/*.html, dist/**/*.js, dist/**/*.css for external URLs.
// Excludes the inlined CSP meta tag (which lists only directive tokens, not URLs).
// Excludes data: and blob: URIs (local).
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const distDir = process.argv[2] || 'dist';
if (!existsSync(distDir)) {
  console.error(`[no-external-urls] dist directory not found: ${distDir}`);
  console.error('Run `npm run build` first.');
  process.exit(2);
}

const URL_RE = /https?:\/\/(?!schemas\.office\.com|www\.w3\.org|schemas\.openxmlformats\.org|ns\.adobe\.com)[a-zA-Z0-9._~%\-+/]*[a-zA-Z0-9._~%\-+]/g;

const scanFiles = [];
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const s = statSync(p);
    if (s.isDirectory()) walk(p);
    else if (/\.(html|js|css|mjs|svg)$/.test(extname(p))) scanFiles.push(p);
  }
}
walk(distDir);

let violations = 0;
for (const file of scanFiles) {
  const src = readFileSync(file, 'utf8');
  // Strip comments (very rough) to reduce false positives in vendored libs:
  const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const matches = stripped.match(URL_RE) || [];
  // Filter out pure-namespace URIs that appear in XML doctypes / schema attributes:
  const realMatches = matches.filter((u) =>
    !/https?:\/\/(www\.w3\.org|schemas\.openxmlformats\.org|schemas\.office\.com|ns\.adobe\.com|purl\.org)/.test(u)
  );
  if (realMatches.length) {
    console.error(`[no-external-urls] ${file}: ${realMatches.length} external URL(s):`);
    for (const m of realMatches.slice(0, 5)) console.error(`    ${m}`);
    violations += realMatches.length;
  }
}

if (violations > 0) {
  console.error(`[no-external-urls] FAILED: ${violations} external URL reference(s) found in build.`);
  console.error('Per ADR-0003, build artifacts must not reference external URLs.');
  process.exit(1);
}
console.error(`[no-external-urls] OK: ${scanFiles.length} file(s) scanned, no external URLs.`);