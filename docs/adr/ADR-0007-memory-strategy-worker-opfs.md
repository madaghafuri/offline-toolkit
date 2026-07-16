# ADR-0007 · Memory strategy: Web Worker + OPFS + blob-URL delivery

Date: 2026-07-16
Status: Accepted
Tags: performance, memory, opfs

## Context

All processing is in-browser (ADR-0002). The killing scenarios are
real: a 200 MB PDF split into 50 ranges, or a 200-image batch
watermark. The naive approach (read all into memory, process, write)
can hit multi-GB transient spikes and OOM on the mid-tier laptops and
mobiles our privacy-conscious users likely use.

## Decision

Three pieces, each isolated from the deep module seam (ADR-0006) —
the engines don't know about memory strategy:

1. **All transforms run in a Web Worker.**
   - `Watermark` uses `OffscreenCanvas` (ADR-0005b) inside the worker.
   - `PdfSplit` and `ImageToPdf` invoke pdf-lib inside the worker.
   - Main thread stays responsive; the UI can emit progress events on
     `postMessage` boundaries.

2. **Origin Private File System (OPFS) for large IO.**
   - Files above a threshold (suggested 50 MB) get streamed: the
     worker reads the input in chunks and writes intermediate/result
     byte chunks to OPFS, so peak RAM holds only the currently
     processing chunk.
   - OPFS is sandboxed to the origin and never sent over the network
     — consistent with ADR-0002's no-egress invariant and ADR-0003's
     CSP. (CSP `connect-src 'none'` does not block OPFS, which is
     an in-browser file system, not a network call.)
   - Below the threshold, files stay in-memory via `File` / `Blob`.
   - The threshold + chunk size are *configuration* of a small
     **Storage Adapter** (yet another internal seam), not the
     concern of `Watermark` / `PdfSplit` / `ImageToPdf` — the modules
     just ask for `readChunk()` / `writeChunk()` / `readAll()` /
     `writeAll()` on an injected sink, and identical code path runs
     regardless of in-memory vs channeled. This keeps the public
     interfaces deep (ADR-0006) and the storage strategy swappable.

3. **Output delivery.**
   - Single file → `Blob` → `blob:` URL → trigger a download via
     `<a download>`. No data leaves the page.
   - Multiple files (e.g. PDF split into N parts) → archive streamed
     into a `blob:` URL using a small zip-streaming library
     (candidates to vet in implementation; must itself be no-network
     and bundle-able per ADR-0003). The user sees one download, not N.

## Consequences

- Peak transient RAM ≈ chunk-size × N-concurrent-workers, decoupled
  from input file size for large files. Mid-tier devices survive.
- `blob:` URLs require `img-src blob:` (already in ADR-0003 CSP) and
  `<a download>` (no special directive). Clean against current CSP.
- One new **internal seam**: Storage Sink. Two adapters eventually:
  `MemorySink` and `OpfsSink`. Right now only Memory is wired; OPFS
  arrives when first large file lands. Follows the one-adapter
  guidance (Memory is a hypothetical OPFS seam today, real one
  tomorrow) — no premature abstraction, but the contract is fixed so
  the swap is local.
- The deep module seam in ADR-0006 stays clean: `Watermark.apply`,
  `PdfSplit.split`, `ImageToPdf.convert` take a `File` and return a
  `Promise<File>`; storage plumbing is wiring around them.
- Adds Web Worker + OPFS as architectural *capabilities* the build
  must support (Vite supports both natively per ADR-0004 — confirmed
  during implementation, not blocking this decision).