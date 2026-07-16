# Architecture Decision Records

Living index of design decisions for `offline-toolkit`. Each ADR
records a locked decision, the context that produced it, and the
consequences.

| #  | Title | Date | Status |
|----|-------|------|--------|
| 0001 | [Toolkit scope (v1)](ADR-0001-scope-v1.md) | 2026-07-16 | Accepted |
| 0002 | [Static SPA, zero runtime egress, offline PWA](ADR-0002-static-spa-zero-egress-pwa.md) | 2026-07-16 | Accepted |
| 0003 | [Privacy proof: strict CSP + bundled deps + SRI + CI guard](ADR-0003-privacy-proof-csp-sri-ci.md) | 2026-07-16 | Accepted |
| 0004 | [Tech stack: Vite + React + TS + vitest, on Cloudflare Pages (static only)](ADR-0004-tech-stack-vite-react-ts-vitest.md) | 2026-07-16 | Accepted |
| 0005 | [Library strategy: pdf-lib + Canvas + pizzip](ADR-0005-library-strategy.md) | 2026-07-16 | Accepted |
| 0006 | [Module architecture: deep Watermark + PdfSplit + ImageToPdf](ADR-0006-architecture-deep-modules.md) | 2026-07-16 | Accepted |
| 0007 | [Memory strategy: Web Worker + OPFS + blob-URL delivery](ADR-0007-memory-strategy-worker-opfs.md) | 2026-07-16 | Accepted |
| 0008 | [UX surface: unified hub + per-tool workbench, no pdf.js](ADR-0008-ux-unified-hub-workbench.md) | 2026-07-16 | Accepted |
| 0009 | [Ink representation: versatile, target-agnostic watermark payload](ADR-0009-ink-representation.md) | 2026-07-16 | Accepted |
| 0010 | [Settings persistence: tool params only, opt-in, localStorage](ADR-0010-settings-persistence.md) | 2026-07-16 | Accepted |
| 0011 | [Testing: interface + golden snapshots + invariants](ADR-0011-testing-interface-golden-invariants.md) | 2026-07-16 | Accepted |
| 0012 | [Hub hero + system-following light/dark theme](ADR-0012-hero-and-system-theme.md) | 2026-07-16 | Accepted |

### Decision tree (dependencies)

```
ADR-0001 scope ─────┐
                    ├─→ ADR-0006 architecture (3 render targets)
                    │                  │
                    │                  ├─→ ADR-0009 ink (target-agnostic payload)
                    │                  └─→ ADR-0011 testing (depth drives style)
ADR-0002 no-server ─┤
                    ├─→ ADR-0003 privacy proof (CSP/SRI/CI)
                    │           └─→ ADR-0005 libs (bundled, no CDN)
                    ├─→ ADR-0004 stack (Cloudflare Pages, static-only)
                    ├─→ ADR-0007 memory (OPFS, no egress invariant)
                    └─→ ADR-0010 persistence (localStorage, opt-in)
ADR-0008 UX ────────┘  (retroactively confirms ADR-0005a: no pdf.js)
```

### How to add a new ADR

1. Copy `ADR-0001` as a template.
2. Number sequentially; prefix with `ADR-000N-*.md`.
3. Add a row to this index.
4. Note any ADRs it supersedes/amends with `Supersedes:` / `Amends:`
   in the front-matter.