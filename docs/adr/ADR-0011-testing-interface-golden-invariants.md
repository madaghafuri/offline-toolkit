# ADR-0011 · Testing: interface + golden snapshots + invariants

Date: 2026-07-16
Status: Accepted
Tags: testing, vitest

## Context

ADR-0006 defines three deep modules (`Watermark`, `PdfSplit`,
`ImageToPdf`), each with a single external seam. The codebase-design
principle is clear: **interface is the test surface.** Tests cross the
same seam callers do — not *past* it. This ADR fixes the test strategy.

## Decision

### Primary: interface tests via the public seam

- Tests call only `Watermark.apply`, `PdfSplit.split`,
  `ImageToPdf.convert`.
- **Adapters are NOT instantiated in tests.** Per the one-adapter rule,
  exposing them as test-only surface would advertise an internal seam
  and break depth. Per the deletion test, the modules' depth exists
  *because* tests cannot reach past the interface.

### Output verification by golden-file snapshots

- For binary outputs (PDF, PNG, docx bytes) a `__snapshots__/`
  directory holds committed golden files.
- Snapshots are regenerated **deliberately** via a `vitest -u`
  invocation at the start of a feature/change; CI fails on any
  unexpected diff.
- Page-level measures stored alongside: e.g. PDF byte count,
  Canvas pixel checksum, docx zip-entry count, to catch accidental
  drift even when bytes happen to match.

### Invariant assertions

Beyond exact-bytes matching, behavioral invariants prove properties
without coupling to byte equality:
- *Split*: sum of output page counts == input page count. Order
  preserved.
- *PDF watermark*: each output page has exactly one extra content
  stream / draw action per Ink placement (use pdf-lib's loader to
  introspect).
- *Docx watermark*: the resulting zip has at least one new
  `word/header*.xml` part and a new relationship in `word/_rels`.
- *Image watermark*: pixel checksum of the watermark region equals
  the ink-rendered region checksum (cross-checked by a known-good
  Canvas reference).
- *Ink rejection*: passing an Ink with `kind: 'image'` and empty
  bytes throws the typed error `MalformedInk`. Passing an unknown MIME
  to `apply` throws `UnsupportedTarget` (ADR-0006).

### Unit tests for non-deep plumbing

The Storage Sink seam (ADR-0007) and FontRegistry seam (ADR-0009) are
thin and tested via their own narrow tests — they're not deep modules
in the ADR-0006 sense, just collaborating pieces.

### CI integration

- `npm run test` runs vitest in CI.
- The no-egress CI guard from ADR-0003 runs as its own pipeline step
  and is itself a privacy test.
- No Playwright integration in v1 — saved for when the UI stabilizes;
  revisit after user testing of ADR-0008.

## Consequences

- Tests are stable across refactorings inside the modules as long as
  the public interface is held; reorganization of adapters from
  ADR-0006's internal seams never breaks tests.
- Golden files bloat the repo slightly. Mitigation: small fixture
  inputs (≤10 KB each); golden outputs regenerated deterministically
  (pdf-lib is deterministic with fixed timestamps configured).
- The snapshot regeneration discipline becomes a maintainer
  responsibility; documented in `docs/adr/ADR-0011` and a
  `CONTRIBUTING.md` to follow.