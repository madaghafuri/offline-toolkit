import { PDFDocument } from 'pdf-lib';
import { ProcessingError, UnsupportedTargetError } from '../errors.ts';
import type { PageSpec } from '../types.ts';
import { sniffTarget } from '../../lib/mime.ts';
import type { StorageSink } from '../../lib/storage-sink.ts';
import { MemorySink } from '../../lib/storage-sink.ts';

export type { PageSpec } from '../types.ts';

export interface ConvertProgress {
  done: number;
  total: number;
}

export interface ConvertOptions {
  onProgress?: (p: ConvertProgress) => void;
  sink?: StorageSink;
}

type Pt = [number, number];

const SIZES: Record<'a4' | 'letter', Pt> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

// Public seam: one image per page (ADR-0006).
// Images should be JPEG or PNG — pdf-lib embeds these natively (no Canvas/WASM).
export async function convert(
  input: File[],
  spec: PageSpec,
  opts: ConvertOptions = {},
): Promise<File> {
  if (input.length === 0) throw new ProcessingError('at least one image is required');
  const sink = opts.sink ?? new MemorySink();
  const out = await PDFDocument.create();
  out.setCreator('offline-toolkit');
  out.setProducer('offline-toolkit (pdf-lib)');

  let done = 0;
  for (const file of input) {
    const mime = (file.type || sniffImageMimeByName(file.name)).toLowerCase();
    if (mime !== 'image/jpeg' && mime !== 'image/png') {
      throw new UnsupportedTargetError(
        `ImageToPdf only accepts JPEG and PNG; got ${mime || 'unknown'} for ${file.name}`,
      );
    }
    const bytes = await sink.readAll(file);
    const img =
      mime === 'image/jpeg' ? await out.embedJpg(bytes) : await out.embedPng(bytes);

    let pageW: number;
    let pageH: number;
    const landscape = spec.orientation === 'landscape' || (spec.orientation === 'auto' && img.width > img.height);
    if (spec.page === 'fit') {
      pageW = img.width;
      pageH = img.height;
    } else {
      const [w, h] = SIZES[spec.page];
      pageW = landscape ? h : w;
      pageH = landscape ? w : h;
    }

    const page = out.addPage([pageW, pageH]);
    const margin = spec.page === 'fit' ? 0 : spec.margin;
    const availW = pageW - 2 * margin;
    const availH = pageH - 2 * margin;
    const scale = Math.min(availW / img.width, availH / img.height, 1);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;
    page.drawImage(img, { x, y, width: drawW, height: drawH });

    done++;
    opts.onProgress?.({ done, total: input.length });
  }

  const data = await out.save();
  const name = makeName(input);
  return sink.writeAll(data, name, 'application/pdf');
}

function sniffImageMimeByName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return sniffTarget(name) === 'image' ? 'image/png' : '';
}

function makeName(inputs: File[]): string {
  if (inputs.length === 1) {
    const dot = inputs[0].name.lastIndexOf('.');
    const base = dot > 0 ? inputs[0].name.slice(0, dot) : inputs[0].name;
    return `${base}.pdf`;
  }
  return `images_${inputs.length}.pdf`;
}