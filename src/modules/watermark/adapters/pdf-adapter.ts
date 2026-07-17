import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import type { Ink } from '../../types.ts';
import { validateInk, resolvePosition, tilePlacements } from '../ink.ts';
import { embedFont } from '../font-registry.ts';
import type { StorageSink } from '../../../lib/storage-sink.ts';
import { MemorySink } from '../../../lib/storage-sink.ts';

export interface PdfWatermarkOptions {
  sink?: StorageSink;
}

// Watermark every page of a PDF with the given Ink (ADR-0009).
export async function watermarkPdf(
  input: File,
  ink: Ink,
  opts: PdfWatermarkOptions = {},
): Promise<File> {
  validateInk(ink);
  const sink = opts.sink ?? new MemorySink();
  const bytes = await sink.readAll(input);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });

  // FontRegistry (ADR-0009): resolve the ink's fontFamily to a
  // pdf-lib StandardFont via the internal FontRegistry seam. Text
  // ink uses the mapped font; image ink embeds a built-in placeholder
  // (never used for drawing, kept non-null for simpler typing).
  const font = ink.kind === 'text'
    ? await embedFont(doc, ink.fontFamily, ink.fontWeight)
    : await doc.embedFont(StandardFonts.Helvetica);

  let watermarkImg: Awaited<ReturnType<typeof doc.embedJpg>> | undefined;
  if (ink.kind === 'image') {
    watermarkImg =
      ink.mimeType === 'image/jpeg'
        ? await doc.embedJpg(ink.bytes)
        : await doc.embedPng(ink.bytes);
  }

  const color =
    ink.kind === 'text'
      ? rgb(ink.color.r / 255, ink.color.g / 255, ink.color.b / 255)
      : rgb(0, 0, 0);

  for (const page of doc.getPages()) {
    const w = page.getWidth();
    const h = page.getHeight();

    let placeholderW: number;
    let placeholderH: number;
    if (ink.kind === 'text') {
      const textW = font.widthOfTextAtSize(ink.content, ink.fontSize);
      placeholderW = textW / w;
      placeholderH = ink.fontSize / h;
    } else {
      const img = watermarkImg!;
      const pageRelativeH = ink.scale * (img.height / h);
      const pageRelativeW = ink.scale * (img.width / w);
      placeholderW = pageRelativeW;
      placeholderH = pageRelativeH;
    }

    const padding = ink.kind === 'text' ? ink.padding : 0;
    const placements = tilePlacements(ink.tile, placeholderW, placeholderH);

    for (const placement of placements) {
      // Combine placement offset with the Position spec.
      let nx: number, ny: number;
      if (ink.position.kind === 'absolute') {
        nx = ink.position.x;
        ny = ink.position.y;
      } else {
        const p = resolvePosition(ink.position, w, h, placeholderW, placeholderH, padding);
        nx = p.x + placement.x;
        ny = p.y + placement.y;
      }

      // pdf-lib origin is bottom-left; convert from top-left Ink-space ny.
      if (ink.kind === 'text') {
        const x = nx * w;
        const y = (1 - ny - placeholderH) * h;
        page.drawText(ink.content, {
          x,
          y,
          font,
          size: ink.fontSize,
          color,
          opacity: ink.opacity,
          rotate: degrees(ink.rotation),
        });
      } else {
        const img = watermarkImg!;
        const drawW = img.width * ink.scale;
        const drawH = img.height * ink.scale;
        const x = nx * w;
        const y = (1 - ny) * h - drawH;
        page.drawImage(img, {
          x,
          y,
          width: drawW,
          height: drawH,
          opacity: ink.opacity,
          rotate: degrees(ink.rotation),
        });
      }
    }
  }

  const out = await doc.save();
  return sink.writeAll(out, watermarkedName(input.name), 'application/pdf');
}

function watermarkedName(name: string): string {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  return `${base}_watermarked.pdf`;
}