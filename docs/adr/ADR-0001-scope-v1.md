# ADR-0001 · Toolkit scope (v1)

Date: 2026-07-16
Status: Accepted
Tags: scope, v1

## Context

The toolkit is a client-side web application for offline document/image
processing. Scope is the root decision: every library, memory budget, UX
surface and module seam depends on the exact operation set.

## Decision

v1 ships five operations, grouped by render target:

1. **Image watermark** — raster, drawn on `<canvas>`.
2. **PDF split** — structured PDF, pdf-lib.
3. **Image → PDF convert** — single raster asset wrapped into a PDF page.
4. **Watermark on PDF** — overlay drawn per page via pdf-lib.
5. **Watermark on Office (docx only at v1)** — zipped-XML, docx engine.

`.pptx` and `.xlsx` watermark are deferred to later increments. They must
slot in behind the same `ZippedXml` adapter seam defined in Q6 — no
rework to the Watermark interface.

## Consequences

- Watermark has to abstract over three fundamentally different render
  targets (raster canvas, structured PDF page, zipped XML). The "ink"
  representation must be target-agnostic. → See Q6 / ADR-0006.
- PDF split, image→PDF, and PDF watermark share the same pdf-lib
  dependency → one bundled WASM-free library for all three.
- Office watermark is the fragile tail of v1; isolating it behind a
  ZippedXml adapter keeps its fragility local to one module.