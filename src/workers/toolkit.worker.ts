// Toolkit worker (ADR-0007): hosts all deep modules off the main thread.
// Raster watermark uses OffscreenCanvas (ADR-0005b).
import { PDFDocument } from 'pdf-lib';
import * as PdfSplit from '../modules/pdf-split/index.ts';
import * as ImageToPdf from '../modules/image-to-pdf/index.ts';
import * as Watermark from '../modules/watermark/index.ts';
import type { Ink, SplitSpec, PageSpec } from '../modules/types.ts';

type SplitProgress = { done: number; total: number };

type InMsg =
  | { id: number; kind: 'split'; input: File; spec: SplitSpec }
  | { id: number; kind: 'merge'; input: File[] }
  | { id: number; kind: 'imageToPdf'; input: File[]; spec: PageSpec }
  | { id: number; kind: 'watermark'; input: File; ink: Ink }
  | { id: number; kind: 'pdfPageCount'; input: File };

type OutMsg =
  | { id: number; ok: true; kind: 'split'; outputs: File[] }
  | { id: number; ok: true; kind: 'merge'; outputs: File }
  | { id: number; ok: true; kind: 'imageToPdf'; output: File }
  | { id: number; ok: true; kind: 'watermark'; output: File }
  | { id: number; ok: true; kind: 'pdfPageCount'; pageCount: number }
  | { id: number; ok: true; kind: 'progress'; p: SplitProgress }
  | { id: number; ok: false; error: string; name?: string };

self.onmessage = async (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  try {
    if (msg.kind === 'split') {
      const outputs = await PdfSplit.split(msg.input, msg.spec, {
        onProgress: (p) => post({ id: msg.id, ok: true, kind: 'progress', p }),
      });
      post({ id: msg.id, ok: true, kind: 'split', outputs });
      return;
    }
    if (msg.kind === 'merge') {
      const outputs = await PdfSplit.merge(msg.input, {
        onProgress: (p) => post({ id: msg.id, ok: true, kind: 'progress', p})
      });
      post({ id: msg.id, ok: true, kind: 'merge', outputs });
      return;
    }
    if (msg.kind === 'imageToPdf') {
      const output = await ImageToPdf.convert(msg.input, msg.spec, {
        onProgress: (p) => post({ id: msg.id, ok: true, kind: 'progress', p }),
      });
      post({ id: msg.id, ok: true, kind: 'imageToPdf', output });
      return;
    }
    if (msg.kind === 'watermark') {
      const output = await Watermark.apply(msg.input, msg.ink);
      post({ id: msg.id, ok: true, kind: 'watermark', output });
      return;
    }
    if (msg.kind === 'pdfPageCount') {
      // Lightweight probe routed through the worker so the UI never
      // imports pdf-lib on the main thread (ADR-0005/0007 review gap).
      const bytes = new Uint8Array(await msg.input.arrayBuffer());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      post({ id: msg.id, ok: true, kind: 'pdfPageCount', pageCount: doc.getPageCount() });
      return;
    }
  } catch (err) {
    post({ id: msg.id, ok: false, error: String((err as Error)?.message ?? err), name: (err as Error)?.name });
  }
};

function post(m: OutMsg): void {
  (self as unknown as Worker).postMessage(m);
}