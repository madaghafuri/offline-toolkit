# Contributing to offline-toolkit

A short guide for maintainers and contributors. The authoritative
record of decisions is in `docs/adr/`; read `docs/adr/README.md` first
for the index and dependency tree.

## Development

```bash
npm install
npm run dev          # Vite dev server
npm run typecheck    # tsc --noEmit
npm run test         # vitest run (single pass)
npm run test:watch   # vitest watch
npm run build        # tsc + vite build -> dist/
npm run lint:no-external-urls   # CI guard (ADR-0003)
npm run check:all    # typecheck + test + build + no-external-urls
```

Run `npm run check:all` before pushing. CI runs the same.

## Architecture in one paragraph

Three deep modules (ADR-0006) — `Watermark.apply(file, ink)`,
`PdfSplit.split(file, spec)`, `ImageToPdf.convert(files, spec)` — each
with a single public function. Adapters inside `Watermark` (Raster /
Pdf / ZippedXml) are internal seams; tests cross the public `apply`
seam only. All processing runs in a Web Worker (ADR-0007); the UI
never imports `pdf-lib` / `pizzip` directly.

## Testing discipline (ADR-0011)

- **Test surface = public surface.** Tests call `apply`, `split`,
  `convert`. Never import adapters or internal helpers from a test.
- **Golden-file snapshots** live in `__snapshots__/` alongside the
  test file (vitest `toMatchFileSnapshot`). They pin content-derived
  measures (page geometry, zip entry names) — not raw bytes, which
  depend on pdf-lib's timestamps.
- **Regenerate deliberately.** When a change intentionally alters
  output, run `npm run test:update` and review the diff before
  committing. Never regenerate as part of an unrelated change.
- **Invariants** (page-count preservation, header injection) are
  asserted inline in the test bodies — they are properties, not
  snapshots.
- **No egress tests.** The CI no-external-urls guard (ADR-0003) is the
  privacy test; if it passes, no runtime code references an external
  URL.

## ADR workflow

- Every non-trivial decision gets an ADR. Copy `ADR-0001` as a
  template; number sequentially; add a row to `docs/adr/README.md`.
- Supersession: set `Status: Superseded` in the old ADR and
  `Supersedes: ADR-00NN` in the new one.
- Amendments (small clarifications, not reversals): add an
  `Amends: ADR-00NN` line and edit the original in place, noting the
  change at the bottom.

## Privacy invariants (ADR-0002 / ADR-0003)

- No runtime egress. `connect-src` is `none` in the CSP; the build
  must not reference any external `http(s)://` URL. The CI guard
  enforces this.
- No new dependency may phone home. Vendored only; if a dependency
  requires a CDN at runtime, it is rejected.
- Service worker caches build assets only — never user files.

## Style

- TypeScript strict, no `any` without a `// why` comment.
- No comments unless asked; let names carry the meaning (ADR-0006
  glossary is the shared vocabulary).
- CSS flows through variables defined in `:root`; no hex literals
  outside `:root` (ADR-0012).
- One commit per logical change; match the tone of existing commit
  messages (factual, reference the ADR).