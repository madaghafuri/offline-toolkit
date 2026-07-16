# ADR-0008 · UX surface: unified hub + per-tool workbench, no pdf.js

Date: 2026-07-16
Status: Accepted
Tags: ux, ui, feedback-to-q5

## Context

Five tools, all client-side. UX shape drives the page count and
whether PDF page previews force pdf.js into the bundle (Q5a had
explicitly deferred this question).

## Decision

- **Unified hub landing page.** Lists the 5 tools as cards (image
  watermark, PDF split, image→PDF, PDF watermark, docx watermark).
  Pick a card → opens the per-tool workbench.
- **Per-tool workbench.** Single-purpose UI per tool:
  drag-drop file(s) → set params → Run → download.
  - PDF split offers a *page-number list* (no thumbnails) so users can
    select ranges by clicking numbers. Avoids pdf.js entirely.
  - Watermark tools offer a *single-page live preview* of the input
    plus the applied `Ink`, rendered to a `<canvas>` for images and
    the first page of the PDF/docx. Allows the user to tune ink before
    running on the full document.
- **No rich PDF page thumbnails.** pdf.js stays out of the bundle
  (retroactively confirms ADR-0005a). Saves ~1 MB.

## Consequences

- Bundle stays at ~0.4 MB JS (ADR-0005); no pdf.js in v1.
- Single-page live preview for watermark tools is a real UX win and
  the work lives in the UI layer, not in the deep modules (modules
  still return a processed `File`; the preview is a separate, lighter
  render for UI feedback only).
- If user testing later demands split preview thumbnails, the
  decision is reversible: add pdf.js → update ADR-0005a and ADR-0003
  CSP remains compatible (`script-src 'self'` covers the lib). No
  architectural change.
- The hub URL `/#/tool-name` is shareable; no server needed for
  routing (HashRouter avoids Cloudflare Pages SPA-redirect needs on
  refresh — works alongside ADR-0004's `_redirects` file).