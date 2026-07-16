// Storage Sink seam (ADR-0007).
//
// The deep modules read input bytes and write output bytes. ADR-0007
// requires that for large files this goes through OPFS, not main-
// memory ArrayBuffers. This file fixes the *contract* so the swap
// from Memory to OPFS is local — per ADR-0007: "Memory is a
// hypothetical OPFS seam today, real one tomorrow."
//
// The public seams (apply / split / convert) are unchanged: they
// still take a File and return a File. The sink is an *internal*
// capability passed into the module by the worker host, not by
// external callers.

export interface StorageSink {
  // Read the entire input into a Uint8Array. MemorySink returns the
  // bytes in RAM; OpfsSink streams from disk in chunks and assembles.
  readAll(file: File): Promise<Uint8Array>;
  // Write output bytes and return a File wrapping them. MemorySink
  // wraps a Blob; OpfsSink writes to OPFS and returns a File handle.
  writeAll(bytes: Uint8Array, name: string, type: string): Promise<File>;
}

// MemorySink — the current behavior. Everything in RAM. Used for
// files under the OPFS threshold (ADR-0007) and in tests.
export class MemorySink implements StorageSink {
  async readAll(file: File): Promise<Uint8Array> {
    return new Uint8Array(await file.arrayBuffer());
  }
  async writeAll(bytes: Uint8Array, name: string, type: string): Promise<File> {
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    return new File([copy.buffer], name, { type });
  }
}

// Threshold above which the worker host should switch to OpfsSink.
// ADR-0007 suggested 50 MB. Exported so the worker can choose.
export const OPFS_THRESHOLD = 50 * 1024 * 1024;

// Default sink used by the worker host when none is injected. For v1
// this is always MemorySink; the worker will swap to OpfsSink once
// that adapter is wired (ADR-0007 follow-up).
export const DEFAULT_SINK: StorageSink = new MemorySink();