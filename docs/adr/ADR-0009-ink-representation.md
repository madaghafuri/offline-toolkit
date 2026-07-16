# ADR-0009 · Ink representation: versatile, target-agnostic watermark payload

Date: 2026-07-16
Status: Accepted
Tags: watermark, ink, design

## Context

ADRs 0006 + 0009 form a pair: ADR-0006 fixed the Watermark module's
small interface `apply(input, ink)`. This ADR fixes the shape of `Ink`
itself — the payload the caller hands to that function. Ink must be
precise enough to be useful, target-agnostic enough to preserve the
Watermark module's depth (if Ink leaked target details back to the
caller, the Watermark module would be a shallow dispatcher).

## Decision

`Ink` is a discriminated union:

```ts
type Ink =
  | {
      kind: 'text'
      content: string
      fontFamily: string        // platform font name; we bundle Inter as default
      fontWeight: number       // 400 / 700
      fontSize: number          // in page-relative units (see below)
      color: RGB                // hex or {r,g,b}
      opacity: number           // 0..1
      rotation: number          // degrees; typical 0 or -45
      position: Position        // where on the page
      padding: number           // px-equivalent from page edge
      tile: TileMode            // none | diagonal-repeat | grid-repeat
    }
  | {
      kind: 'image'
      bytes: Uint8Array         // PNG/JPEG bytes
      opacity: number           // 0..1
      rotation: number
      position: Position
      scale: number             // 1 = native size relative to page
      tile: TileMode
    }

type Position =
  | { kind: 'absolute'; x: number; y: number }   // normalized 0..1
  | { kind: 'preset'; preset:
        'center' | 'topLeft' | 'topRight'
      | 'bottomLeft' | 'bottomRight' }

type TileMode =
  | 'none'
  | 'diagonalRepeat'     // classic 'confidential' watermark fan
  | 'gridRepeat'         // tile the page in a regular grid
```

### Per-target rendering

- **Raster (Canvas)**: draws text with `fillText` (or image with
  `drawImage`) at the resolved pixel position. Tile mode multiplies
  the draw across the canvas using transforms. Opacity via `globalAlpha`.
- **Pdf (pdf-lib)**: text drawn per page via `page.drawText()` using
  its own font handle; image ink uses `page.embedImage()` /
  `embedJpg()`. Position translated from normalized to pdf-lib's
  bottom-left origin coordinate.
- **ZippedXml (docx)**: text ink → inject as a *watermark paragraph*
  inside the document header (per-section), using a built-in shape
  (VML/DrawingML) styled to match the requested rotation/opacity.
  Image ink → add a header relationship pointing at the image part
  inside the zip and reference via `<v:imagedata>`.

### Units

- `fontSize` and padding expressed in **page-relative units**: `0`
  = top/left edge, `1` = bottom/right edge. Adapters convert to
  target-native units (px for canvas, points×aspect for pdf-lib,
  twips for OOXML绘图).

### Font handling

Caller passes `fontFamily` as a *name*. The module bundles a default
font (Inter) for use by all three adapters. Caller may optionally
supply custom font bytes via a higher-level config, but `Ink` itself
references fonts by family name only — the Watermark module resolves
the family to bytes (pdf-lib needs bytes; Canvas just needs the name
loaded locally; ZippedXml embeds via a relationship). This keeps
caller-side surface minimal.

## Consequences

- Ink is expressive enough for the classic watermark patterns
  (single placement, full-page stamped, tiled confidential) without
  bespoke per-tool configuration.
- The font-by-name resolution adds *one* internal seam (`FontRegistry`)
  — single adapter is hypothetical, but the contract isolates font
  delivery from the rest of the module.
- Tile mode is the most implementation-expensive field; if v1 finds
  tile to dominate code, a future Ink v2 could split that off as a
  separate TileInk wrapper. For now, one record keeps the interface
  small.
- PNG color fidelity caveat (ADR-0005b deferred): the image-ink path
  on Canvas premultiplies alpha; opacity < 1 with transparent PNGs may
  show slight banding. If QA shows it, revisit upng-js (ADR-0005b).
- TS type discrimination makes the deep `apply(input, ink)` interface
  self-documenting and gives vitest a precise test surface (ADR-0011).