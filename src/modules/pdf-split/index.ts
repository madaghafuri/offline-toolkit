import { PDFDocument } from 'pdf-lib';
import { ParseSpecError } from '../errors.ts';
import type { SplitSpec } from '../types.ts';
import type { StorageSink } from '../../lib/storage-sink.ts';
import { MemorySink } from '../../lib/storage-sink.ts';

export type { SplitSpec } from '../types.ts';

// Parse user-provided range strings like ["1-3", "5", "8-10"] into
// zero-indexed inclusive [start, end] page pairs. Page numbers in the
// spec are 1-indexed.
export function parseRanges(spec: SplitSpec): Array<[number, number]> {
  if (!spec.ranges.length) throw new ParseSpecError('at least one range is required');
  const out: Array<[number, number]> = [];
  for (const raw of spec.ranges) {
    const s = raw.trim();
    if (!s) throw new ParseSpecError('empty range');
    if (s.includes('-')) {
      const [a, b] = s.split('-');
      const start = parseInt(a.trim(), 10);
      const end = parseInt(b.trim(), 10);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) {
        throw new ParseSpecError(`range "${raw}" is malformed`);
      }
      out.push([start - 1, end - 1]);
    } else {
      const n = parseInt(s, 10);
      if (!Number.isFinite(n) || n < 1) throw new ParseSpecError(`range "${raw}" is malformed`);
      out.push([n - 1, n - 1]);
    }
  }
  return out;
}

export interface SplitProgress {
  done: number;
  total: number;
}

export interface SplitOptions {
  onProgress?: (p: SplitProgress) => void;
  // Internal sink (ADR-0007). Defaults to MemorySink; the worker host
  // may inject OpfsSink for large files. The public seam (input: File,
  // output: File[]) is unchanged — the sink is an internal capability.
  sink?: StorageSink;
}

// Public seam: take a File, produce one output File per range (ADR-0006).
// Order of outputs matches order of spec.ranges.
// Invariant: sum of pages in outputs == number of pages across all ranges
// (each range is pairwise disjoint by spec; ranges may overlap and that's fine).
export async function split(input: File, spec: SplitSpec, opts: SplitOptions = {}): Promise<File[]> {
  const ranges = parseRanges(spec);
  const sink = opts.sink ?? new MemorySink();
  const bytes = await sink.readAll(input);
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });

  const total = src.getPageCount();
  for (const [start, end] of ranges) {
    if (end >= total) throw new ParseSpecError(`range "${start + 1}-${end + 1}" exceeds ${total} pages`);
  }

  const outputs: File[] = [];
  let done = 0;
  for (const [start, end] of ranges) {
    const out = await PDFDocument.create();
    const indices = Array.from({ length: end - start + 1 }, (_, k) => start + k);
    const copied = await out.copyPages(src, indices);
    for (const p of copied) out.addPage(p);
    const data = await out.save();
    outputs.push(
      await sink.writeAll(data, makeSplitName(input.name, start + 1, end + 1), 'application/pdf'),
    );
    done++;
    opts.onProgress?.({ done, total: ranges.length });
  }
  return outputs;
}

export function makeSplitName(srcName: string, start: number, end: number): string {
  const dot = srcName.lastIndexOf('.');
  const base = dot > 0 ? srcName.slice(0, dot) : srcName;
  const range = start === end ? `${start}` : `${start}-${end}`;
  return `${base}_p${range}.pdf`;
}

// Invariant helper for tests.
export function sumPages(ranges: Array<[number, number]>): number {
  return ranges.reduce((acc, [s, e]) => acc + (e - s + 1), 0);
}

export async function merge(input: File[], opts: SplitOptions = {}): Promise<File> {
  const mergedPdf = await PDFDocument.create();
  const sink = opts.sink ?? new MemorySink();
  const fileBuffers = await Promise.all(input.map(file => sink.readAll(file)));

  for (const buffer of fileBuffers) {
    const srcPdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const pageIndices = srcPdf.getPageIndices();
    const copiedPages = await mergedPdf.copyPages(srcPdf, pageIndices);

    copiedPages.forEach(page => mergedPdf.addPage(page));
  }
  const data = await mergedPdf.save();
   
  const output = await sink.writeAll(data, makeSplitName('merged', 1, 1), 'application/pdf')
  return output;
}