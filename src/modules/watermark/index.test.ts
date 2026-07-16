// Watermark module tests (ADR-0011).
//
// All tests cross the public seam `apply(input, ink)` only. The three
// adapters (Raster / Pdf / ZippedXml) and the internal helpers
// (validateInk / resolvePosition / tilePlacements) are NOT imported
// or invoked directly: ADR-0006 makes them internal seams, ADR-0011
// says "adapters are NOT instantiated in tests". Routing every
// assertion through `apply` (with input MIME driving dispatch) keeps
// the test surface equal to the caller surface, so future internal
// reorganization of the adapters cannot break these tests.

import { describe, it, expect } from 'vitest';
import PizZip from 'pizzip';
import { PDFDocument } from 'pdf-lib';
import { apply } from './index.ts';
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

// ---------- fixtures ----------

async function makePdf(pages: number, name = 'doc.pdf'): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([200, 300]);
  const bytes = await doc.save();
  return fileFromBytes(bytes, name, 'application/pdf');
}

function makeMinimalDocx(name = 'a.docx'): File {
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
  return fileFromBytes(
    zip.generate({ type: 'uint8array', compression: 'DEFLATE' }),
    name,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  );
}

async function loadDocx(file: File): Promise<PizZip> {
  return new PizZip(await file.arrayBuffer());
}

// ---------- apply: ink validation (routed through the public seam) ----------

describe('apply — ink validation', () => {
  it('rejects empty text content with MalformedInkError', async () => {
    const input = await makePdf(1);
    await expect(apply(input, { ...TEXT_INK, content: '' })).rejects.toThrow(MalformedInkError);
  });
  it('rejects opacity > 1 with MalformedInkError', async () => {
    const input = await makePdf(1);
    await expect(apply(input, { ...TEXT_INK, opacity: 1.5 })).rejects.toThrow(MalformedInkError);
  });
  it('rejects negative opacity with MalformedInkError', async () => {
    const input = await makePdf(1);
    await expect(apply(input, { ...IMAGE_INK, opacity: -0.1 })).rejects.toThrow(MalformedInkError);
  });
  it('rejects unknown tile mode with MalformedInkError', async () => {
    const input = await makePdf(1);
    await expect(
      apply(input, { ...TEXT_INK, tile: 'fancy' as never }),
    ).rejects.toThrow(MalformedInkError);
  });
  it('rejects empty image bytes with MalformedInkError (ADR-0011)', async () => {
    const input = await makePdf(1);
    await expect(
      apply(input, { ...IMAGE_INK, bytes: new Uint8Array(0) }),
    ).rejects.toThrow(MalformedInkError);
  });
});

// ---------- apply: PDF target (MIME dispatched to the pdf adapter) ----------

describe('apply — PDF target', () => {
  it('preserves page count of the input (invariant)', async () => {
    const input = await makePdf(3);
    const out = await apply(input, TEXT_INK);
    const outDoc = await PDFDocument.load(await out.arrayBuffer());
    expect(outDoc.getPageCount()).toBe(3);
    expect(out.name).toBe('doc_watermarked.pdf');
    expect(out.type).toBe('application/pdf');
  });

  it('image ink: produces a valid PDF that can be re-opened', async () => {
    const input = await makePdf(1);
    const out = await apply(input, IMAGE_INK);
    const outDoc = await PDFDocument.load(await out.arrayBuffer());
    expect(outDoc.getPageCount()).toBe(1);
  });

  it('tile=diagonalRepeat still produces a parseable PDF', async () => {
    const input = await makePdf(1);
    const out = await apply(input, { ...TEXT_INK, tile: 'diagonalRepeat' as const });
    const outDoc = await PDFDocument.load(await out.arrayBuffer());
    expect(outDoc.getPageCount()).toBe(1);
  });
});

// ---------- apply: docx target (MIME dispatched to the docx adapter) ----------

describe('apply — docx target', () => {
  it('adds a header part, a rel, a content-type override, and a headerReference (invariants)', async () => {
    const input = makeMinimalDocx('a.docx');
    const out = await apply(input, TEXT_INK);
    expect(out.name).toBe('a_watermarked.docx');
    const zip = await loadDocx(out);
    // 1. New header part exists.
    const headerNames = Object.keys(zip.files).filter((n) => /word\/header\d+\.xml$/.test(n));
    expect(headerNames.length).toBeGreaterThanOrEqual(1);
    // 2. Relationship recorded.
    const relsFile = zip.file('word/_rels/document.xml.rels');
    const rels = relsFile ? relsFile.asText() : '';
    expect(rels).toContain('header');
    expect(rels).toMatch(/Type="[^"]*header"/);
    // 3. Content-type override for the header part.
    const ctFile = zip.file('[Content_Types].xml');
    const ct = ctFile ? ctFile.asText() : '';
    expect(ct).toContain('wordprocessingml.header+xml');
    // 4. <w:headerReference> in document.xml.
    const docFile = zip.file('word/document.xml');
    const doc = docFile ? docFile.asText() : '';
    expect(doc).toContain('<w:headerReference');
  });

  it('image ink on docx: embeds a media part + image relationship (invariants)', async () => {
    const input = makeMinimalDocx('img.docx');
    const out = await apply(input, IMAGE_INK);
    expect(out.name).toBe('img_watermarked.docx');
    const zip = await loadDocx(out);
    // 1. A media image part exists.
    const mediaNames = Object.keys(zip.files).filter((n) => /^word\/media\/image\d+\./.test(n));
    expect(mediaNames.length).toBeGreaterThanOrEqual(1);
    // 2. An image relationship is recorded.
    const relsFile = zip.file('word/_rels/document.xml.rels');
    const rels = relsFile ? relsFile.asText() : '';
    expect(rels).toMatch(/Type="[^"]*image"/);
    // 3. <v:imagedata> present in the header.
    const headerName = Object.keys(zip.files).find((n) => /word\/header\d+\.xml$/.test(n));
    expect(headerName).toBeDefined();
    const headerFile = zip.file(headerName!);
    const header = headerFile ? headerFile.asText() : '';
    expect(header).toContain('<v:imagedata');
  });

  it('throws MalformedInkError when input is not a valid docx', async () => {
    // .docx extension but empty bytes — MIME sniff routes to docx adapter,
    // which then rejects because the zip is corrupt.
    const wrong = fileFromBytes(new Uint8Array(0), 'c.docx', 'application/octet-stream');
    await expect(apply(wrong, TEXT_INK)).rejects.toThrow(MalformedInkError);
  });

  // Golden-file snapshot (ADR-0011): the resulting zip's entry name
  // list is deterministic. Regenerate deliberately with `npm run
  // test:update` when the docx watermark output intentionally changes.
  it('snapshot: docx output zip entry names are stable (golden measure)', async () => {
    const input = makeMinimalDocx('golden.docx');
    const out = await apply(input, TEXT_INK);
    const zip = await loadDocx(out);
    const names = Object.keys(zip.files).sort();
    await expect(names).toMatchFileSnapshot('__snapshots__/docx-zip-entries.snap');
  });
});

// ---------- apply: dispatcher ----------

describe('apply — dispatcher', () => {
  it('routes pdf MIME to the pdf adapter', async () => {
    const out = await apply(await makePdf(1, 'a.pdf'), TEXT_INK);
    expect(out.type).toBe('application/pdf');
    expect(out.name).toMatch(/_watermarked\.pdf$/);
  });

  it('routes docx MIME to the docx adapter', async () => {
    const out = await apply(makeMinimalDocx('report.docx'), TEXT_INK);
    expect(out.name).toBe('report_watermarked.docx');
  });

  it('raises UnsupportedTargetError on unknown MIME', async () => {
    const input = fileFromBytes(new Uint8Array(0), 'mystery', 'application/octet-stream');
    await expect(apply(input, TEXT_INK)).rejects.toThrow(UnsupportedTargetError);
  });
});