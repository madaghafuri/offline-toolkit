import { describe, it, expect } from 'vitest';
import PizZip from 'pizzip';
import { PDFDocument } from 'pdf-lib';
import { apply } from './index.ts';
import { validateInk } from './ink.ts';
import { resolvePosition, tilePlacements } from './ink.ts';
import { watermarkPdf } from './adapters/pdf-adapter.ts';
import { watermarkDocx } from './adapters/zipped-xml.ts';
import { hexToRgb } from '../types.ts';
import type { TextInk, ImageInk } from '../types.ts';
import { MalformedInkError, UnsupportedTargetError } from '../errors.ts';
import { fileFromBytes } from '../../lib/bytes.ts';

const TEXT_INK: TextInk = {
  kind: 'text',
  content: 'CONFIDENTIAL',
  fontFamily: 'Arial',
  fontWeight: 700,
  fontSize: 36,
  color: hexToRgb('#cc2222'),
  opacity: 0.5,
  rotation: -45,
  position: { kind: 'preset', preset: 'center' },
  padding: 24,
  tile: 'none',
};

const IMAGE_INK: ImageInk = {
  kind: 'image',
  bytes: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAAmzqYBwAAAAASUVORK5CYII=',
    'base64',
  ) as unknown as Uint8Array,
  mimeType: 'image/png',
  opacity: 0.7,
  rotation: 0,
  position: { kind: 'preset', preset: 'center' },
  scale: 0.2,
  tile: 'none',
};

describe('validateInk', () => {
  it('accepts a well-formed text ink', () => {
    expect(() => validateInk(TEXT_INK)).not.toThrow();
  });
  it('accepts a well-formed image ink', () => {
    expect(() => validateInk(IMAGE_INK)).not.toThrow();
  });
  it('rejects empty text content', () => {
    expect(() => validateInk({ ...TEXT_INK, content: '' })).toThrow(MalformedInkError);
  });
  it('rejects opacity out of range', () => {
    expect(() => validateInk({ ...TEXT_INK, opacity: 1.5 })).toThrow(MalformedInkError);
    expect(() => validateInk({ ...IMAGE_INK, opacity: -0.1 })).toThrow(MalformedInkError);
  });
  it('rejects unknown tile mode', () => {
    expect(() => validateInk({ ...TEXT_INK, tile: 'fancy' as never })).toThrow(MalformedInkError);
  });
  it('rejects bad image mime', () => {
    expect(() => validateInk({ ...IMAGE_INK, mimeType: 'image/webp' as never })).toThrow(MalformedInkError);
  });
});

describe('resolvePosition', () => {
  const pageW = 1000;
  const pageH = 1000;
  it('passes through absolute positions', () => {
    expect(resolvePosition({ kind: 'absolute', x: 0.3, y: 0.7 }, pageW, pageH, 0.1, 0.1, 0)).toEqual({ x: 0.3, y: 0.7 });
  });
  it('centers a placeholder', () => {
    const p = resolvePosition({ kind: 'preset', preset: 'center' }, pageW, pageH, 0.2, 0.1, 0);
    expect(p.x).toBeCloseTo(0.4);
    expect(p.y).toBeCloseTo(0.45);
  });
  it('places top-right with padding inset', () => {
    const p = resolvePosition({ kind: 'preset', preset: 'topRight' }, pageW, pageH, 0.2, 0.1, 50);
    expect(p.x).toBeCloseTo(0.75);
    expect(p.y).toBeCloseTo(0.05);
  });
});

describe('tilePlacements', () => {
  it('returns a single origin for tile=none', () => {
    expect(tilePlacements('none', 0.2, 0.2)).toEqual([{ x: 0, y: 0 }]);
  });
  it('returns a grid for gridRepeat', () => {
    const ps = tilePlacements('gridRepeat', 0.2, 0.2);
    expect(ps.length).toBeGreaterThan(1);
    expect(ps.every((p) => p.x >= 0 && p.y >= 0)).toBe(true);
  });
  it('returns a staggered grid for diagonalRepeat', () => {
    const ps = tilePlacements('diagonalRepeat', 0.2, 0.2);
    expect(ps.length).toBeGreaterThan(1);
  });
});

describe('Watermark — PDF adapter', () => {
  async function makePdf(pages: number): Promise<File> {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pages; i++) doc.addPage([200, 300]);
    const bytes = await doc.save();
    return fileFromBytes(bytes, 'doc.pdf', 'application/pdf');
  }

  it('preserves page count of the input (invariant)', async () => {
    const input = await makePdf(3);
    const out = await watermarkPdf(input, TEXT_INK);
    const outDoc = await PDFDocument.load(await out.arrayBuffer());
    expect(outDoc.getPageCount()).toBe(3);
    expect(out.name).toBe('doc_watermarked.pdf');
    expect(out.type).toBe('application/pdf');
  });

  it('image ink: produces a valid PDF that can be re-opened', async () => {
    const input = await makePdf(1);
    const out = await watermarkPdf(input, IMAGE_INK);
    const outDoc = await PDFDocument.load(await out.arrayBuffer());
    expect(outDoc.getPageCount()).toBe(1);
  });

  it('tile=diagonalRepeat still produces a parseable PDF', async () => {
    const input = await makePdf(1);
    const tiled = { ...TEXT_INK, tile: 'diagonalRepeat' as const };
    const out = await watermarkPdf(input, tiled);
    const outDoc = await PDFDocument.load(await out.arrayBuffer());
    expect(outDoc.getPageCount()).toBe(1);
  });
});

describe('Watermark — docx adapter', () => {
  function makeMinimalDocx(): Uint8Array {
    const zip = new PizZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:r><w:t>hello world</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`,
    );
    return zip.generate({ type: 'uint8array', compression: 'DEFLATE' });
  }

  async function loadDocx(file: File): Promise<PizZip> {
    return new PizZip(await file.arrayBuffer());
  }

  it('adds a header part, a rel, a content-type override, and a headerReference (invariants)', async () => {
    const input = fileFromBytes(
      makeMinimalDocx(),
      'a.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    const out = await watermarkDocx(input, TEXT_INK);
    expect(out.name).toBe('a_watermarked.docx');
    const zip = await loadDocx(out);
    // 1. New header part exists.
    const headerNames = Object.keys(zip.files).filter((n) => /word\/header\d+\.xml$/.test(n));
    expect(headerNames.length).toBeGreaterThanOrEqual(1);
    // 2. Relationship recorded.
    const rels = zip.file('word/_rels/document.xml.rels')!.asText();
    expect(rels).toContain('header');
    expect(rels).toMatch(/Type="[^"]*header"/);
    // 3. Content-type override for the header part.
    const ct = zip.file('[Content_Types].xml')!.asText();
    expect(ct).toContain('wordprocessingml.header+xml');
    // 4. <w:headerReference> in document.xml.
    const doc = zip.file('word/document.xml')!.asText();
    expect(doc).toContain('<w:headerReference');
  });

  it('rejects image ink on docx', async () => {
    const input = fileFromBytes(
      makeMinimalDocx(),
      'b.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    await expect(watermarkDocx(input, IMAGE_INK)).rejects.toThrow(MalformedInkError);
  });

  it('throws when input is not a docx (no word/document.xml)', async () => {
    const wrong = fileFromBytes(new Uint8Array(0), 'c.docx', 'application/octet-stream');
    await expect(watermarkDocx(wrong, TEXT_INK)).rejects.toThrow(MalformedInkError);
  });
});

describe('apply (dispatcher)', () => {
  async function makePdf(): Promise<File> {
    const doc = await PDFDocument.create();
    doc.addPage([100, 100]);
    const bytes = await doc.save();
    return fileFromBytes(bytes, 'a.pdf', 'application/pdf');
  }
  function makeMinimalDocx(): Uint8Array {
    const zip = new PizZip();
    zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
    zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>');
    zip.file(
      'word/document.xml',
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p/><w:sectPr/></w:body></w:document>',
    );
    return zip.generate({ type: 'uint8array', compression: 'DEFLATE' });
  }

  it('routes pdf MIME to the pdf adapter', async () => {
    const out = await apply(await makePdf(), TEXT_INK);
    expect(out.type).toBe('application/pdf');
    expect(out.name).toMatch(/_watermarked\.pdf$/);
  });

  it('routes docx MIME to the docx adapter', async () => {
    const input = fileFromBytes(
      makeMinimalDocx(),
      'report.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    const out = await apply(input, TEXT_INK);
    expect(out.name).toBe('report_watermarked.docx');
  });

  it('raises UnsupportedTargetError on unknown MIME', async () => {
    const input = fileFromBytes(new Uint8Array(0), 'mystery', 'application/octet-stream');
    await expect(apply(input, TEXT_INK)).rejects.toThrow(UnsupportedTargetError);
  });
});