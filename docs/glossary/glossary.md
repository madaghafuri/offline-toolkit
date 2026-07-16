# Glossary — offline-toolkit

Shared vocabulary for the project. Terms follow the deep-module
language from `codebase-design`, extended with project-specific terms.

## Deep-module language (from codebase-design skill)

- **Module** — anything with an interface and an implementation. Scale-
  agnostic: function, class, package, or slice.
- **Interface** — everything a caller must know to use the module
  correctly: type signature + invariants, ordering, errors, config,
  performance. (Not just the TS `interface`.)
- **Implementation** — what's inside a module. Distinct from Adapter.
- **Depth** — leverage at the interface: behaviour per unit of interface
  a caller must learn. Deep = small interface, large implementation.
- **Seam** — _Feathers_ — a place where you can alter behaviour without
  editing in that place. The location of an interface.
- **Adapter** — a concrete thing that satisfies an interface at a seam.
  Role, not substance.
- **Leverage** — what callers get from depth: more capability per unit
  of interface learned.
- **Locality** — what maintainers get from depth: change and bugs
  concentrate in one place.
- **Deletion test** — imagine deleting the module. If complexity
  vanishes → pass-through. If complexity reappears across N callers →
  earning its keep.
- **One adapter = hypothetical seam. Two adapters = real seam.**
- **Interface = test surface.** If you want to test *past* it, the
  module is the wrong shape.

## Project-specific

- **Tool** — one user-facing operation in the toolkit: image
  watermark, PDF split, image→PDF, PDF watermark, docx watermark. Each
  tool is one or more Modules behind a small UI surface.
- **Render target** — the substrate on which an "ink" is placed:
  raster (`<canvas>`), structured PDF page (pdf-lib), or zipped XML
  (Office). Defined by which Adapter the Watermark module chooses.
- **Ink** — the target-agnostic watermark payload (ADR-0009). A
  discriminated union: text ink or image ink, with opacity, rotation,
  position, padding/scale, and tile mode. Rendered by each Adapter for
  its Render target.
- **Adapter (Raster | Pdf | ZippedXml)** — the concrete renderer inside
  the `Watermark` module for one Render target. Internal seams, private
  to the module, exercised through `Watermark.apply` (ADR-0006).
- **Internal seam** — a seam inside a module's implementation used by
  its own tests, not by external callers (codebase-design principle).
  Watermark's three adapters are internal; callers only know
  `apply(file, ink)`.
- **External seam** — the single surface a caller (or test) crosses to
  use the module. Watermark / PdfSplit / ImageToPdf each have one.
- **No-egress invariant** — at runtime the page makes zero network
  requests carrying user data. CSP is the technical proof.
- **PWA** — installable, offline-capable web app. Service worker caches
  build assets only, never user files.
- **Hero** — the Hub-only page-top banner (ADR-0012): headline +
  sub-headline (privacy promise) + an inline animated SVG illustration
  (file → padlock → file). Removed the prior `.notice` from the Hub;
  lives only on `/`.
- **System-following theme** — a CSS-only light/dark theme driven by
  the `prefers-color-scheme` media query (ADR-0012). No JS, no toggle,
  no persistence; the OS preference wins. Sidesteps ADR-0010 entirely.