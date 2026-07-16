# ADR-0006 · Module architecture: deep Watermark + per-tool PdfSplit / ImageToPdf

Date: 2026-07-16
Status: Accepted
Tags: architecture, deep-module, seams

## Context

Five tools share three render targets. The deep-module question: one
interface or many? The two-adapter rule says three concrete adapters
(`Raster`, `Pdf`, `ZippedXml`) at a real seam means abstraction is the
correct trade.

## Decisions

### 6a · `Watermark` — one deep module

**Interface (single function):**
```ts
apply(input: File, ink: Ink): Promise<File>
```
- MIME sniffed inside the module; adapter chosen among `Raster` |
  `Pdf` | `ZippedXml`. Caller never picks the target.
- `Ink` is a target-agnostic record (locked in Q9 / ADR-0009) describing
  the visual content + placement. Each adapter knows how to render
  `Ink` against its specific substrate.
- Unknown MIME → typed error `UnsupportedTarget` returned (not thrown
  silently); caller surfaces in UI.

**Internal seams.** The Watermark module has the external seam (the
one function) plus three **internal seams** (private to its
implementation, used by its own tests): `RasterAdapter`,
`PdfAdapter`, `ZippedXmlAdapter`. Per the codebase-design principle,
internal seams are fine; what matters is that *testers and callers
cross the same external seam*. Adapters are tested through the public
`apply` (golden-file style) — not past it.

**Depth argument.** Deletion test: removing the module forces each of
3 callers to re-implement MIME sniffing + per-target rendering. That's
leverage-returning complexity, not a pass-through.

### 6b · `PdfSplit` and `ImageToPdf` — separate deep modules

Two further modules, independent of `Watermark` and of each other:

```ts
// PdfSplit
split(input: File, spec: SplitSpec): Promise<File[]>
// ranges: ("1-3", "5", "8-10") → one output File per range

// ImageToPdf
convert(input: File[], pageSpec: PageSpec): Promise<File>
// one page per image, page size A4/letter/fit-image
```

Rejected: a generic `Tool` module with `run(spec: TransformSpec)` —
fails the deletion test (deleting it makes a tiny dispatcher
disappear; the actual work moves to per-op modules anyway) and
couples all spec shapes, hampering the kind of strict-scope increments
we used in ADR-0001.

## Architecture diagram (seams)

```
                          ┌──── UI (caller) ────┐
                          │                      │
       apply(File, Ink)   │  split(File, Spec)   │ convert(File[], Spec)
              ▼           │        ▼             │     ▼
        ┌──────────┐     │  ┌──────────┐         │  ┌──────────┐
        │ Watermark│     │  │ PdfSplit │         │  │ImageToPdf│
        │ (deep)   │     │  │ (deep)   │         │  │ (deep)   │
        └──┬─┬─┬───┘     │  └──────────┘         │  └──────────┘
       int│ │ │ seam    │
      ┌───┘ │ └───┐     │
      ▼     ▼     ▼     │
  Raster  Pdf  ZippedXml
 (Canvas)(pdf-lib)(pizzip)
```

## Consequences

- PWA bundle: three engines (pdf-lib ~350KB, pizzip ~45KB, Canvas 0)
  shared across three external seams — no duplication.
- Adding later `.pptx`/`.xlsx` watermark = a new adapter behind
  `Watermark`'s *internal* seam, plus extension of the MIME map. Zero
  change to the public interface → matches ADR-0001's no-rework
  promise.
- `Ink` representation is the next load-bearing decision (Q9).