# ADR-0005 · Library strategy: pdf-lib + Canvas + pizzip

Date: 2026-07-16
Status: Accepted
Tags: libraries, bundle, was

## Context

Three render targets (raster, structured PDF, zipped-XML Office) need
three different engines. Privacy proof (ADR-0003) requires every dep
bundled locally; bundle size + WASM cost dominate the trade-off.

## Decisions

### 5a · PDF engine → `pdf-lib`

Pure JS, no WASM, ~350 KB. Reads + copies pages (split), embeds JPEGs
into new pages (image→PDF), and draws text/image overlays per page
(PDF watermark). One dependency covers three of the five tools.

**Alternatives rejected**
- *pdf.js* — read-only render. Cannot produce a split output or a
  watermarked PDF. Would pair with pdf-lib only if we needed page
  previews in the UI; deferred to Q8.
- *mupdf-wasm* — 3–5 MB WASM. Right pick only for PDF compress /
  PDF→image, both out of scope (ADR-0001).

### 5b · Image engine → Platform Canvas + OffscreenCanvas

Zero deps. 2D context for watermark overlay, export via
`toBlob` / `toDataURL`. `OffscreenCanvas` lets batch watermarking run
in a Web Worker so the main thread doesn't jank on N files. The
**platform is the deep module** — our Adapter is thin; we don't deepen
a library, we deepen behind a *Render target* interface.

**Alternatives rejected**
- *upng-js* — exact-byte PNG encoding; ~30 KB. Only justified if
  watermark opacity/color fidelity shows a visible regression on
  Canvas premultiplied alpha. Re-evaluate after Q9 ink representation
  is locked.
- *browser-image-compression* — resolves resize, deferred (ADR-0001).

### 5c · docx engine → `pizzip` + direct XML edit

A .docx is a ZIP of XML. For watermarking we unzip, edit `word/document.xml`
to inject a watermark run (or `word/header*.xml` for placement), re-zip.
~45 KB for pizzip, and the same toolkit handles `.pptx`/`.xlsx` shapes
later through the *same* `ZippedXml` Adapter seam — directly matching
ADR-0001's deferred-scope plan with no rework.

**Alternatives rejected**
- *docx (dolanmiu/docx)* — ~1 MB. Document authoring library; doesn't
  edit existing docx. Wrong shape for our job.
- *officegen* — same problem; write-from-scratch only.

## Consequences

- Total bundled third-party JS ≈ 0.4 MB (pdf-lib + pizzip). No WASM
  in v1. Realistic mem ceiling driven by user file size, not engine
  size.
- Three engines, three adapters — the architectural question of
  whether they sit behind one Watermark interface or per-tool modules
  is Q6.
- Canvas premultiplied-alpha caveat on PNG export → may revisit upng-js
  after Q9.
- All libraries browser-side pure-JS, so ADR-0003's strict CSP holds:
  `script-src 'self'` suffices, no `wasm-unsafe-eval` for v1.