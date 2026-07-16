import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { split, parseRanges, makeSplitName, sumPages } from './index.ts';
import { ParseSpecError } from '../errors.ts';
import type { SplitSpec } from '../types.ts';
import { fileFromBytes } from '../../lib/bytes.ts';

// Deterministic timestamps so output byte counts are reproducible across
// runs — ADR-0011's golden-file discipline depends on this.
const FIXED_DATE = new Date(0);

async function makePdf(pages: number): Promise<File> {
  const doc = await PDFDocument.create();
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([100, 100]);
    p.drawText(`page ${i + 1}`, { x: 10, y: 80, size: 8 });
  }
  const bytes = await doc.save();
  return fileFromBytes(bytes, 'sample.pdf', 'application/pdf');
}

describe('parseRanges', () => {
  it('parses single pages and ranges', () => {
    expect(parseRanges({ ranges: ['5'] })).toEqual([[4, 4]]);
    expect(parseRanges({ ranges: ['1-3'] })).toEqual([[0, 2]]);
    expect(parseRanges({ ranges: ['1-3', '5', '8-10'] })).toEqual([
      [0, 2],
      [4, 4],
      [7, 9],
    ]);
  });
  it('rejects empties', () => {
    expect(() => parseRanges({ ranges: [] })).toThrow(ParseSpecError);
    expect(() => parseRanges({ ranges: [''] })).toThrow(ParseSpecError);
  });
  it('rejects malformed ranges', () => {
    expect(() => parseRanges({ ranges: ['3-1'] })).toThrow(ParseSpecError);
    expect(() => parseRanges({ ranges: ['0'] })).toThrow(ParseSpecError);
    expect(() => parseRanges({ ranges: ['abc'] })).toThrow(ParseSpecError);
  });
});

describe('sumPages invariant helper', () => {
  it('sums disjoint ranges', () => {
    expect(sumPages([[0, 2], [4, 4], [7, 9]])).toBe(3 + 1 + 3);
  });
});

describe('split', () => {
  it('produces one File per range, preserving page counts (invariant)', async () => {
    const input = await makePdf(12);
    const spec: SplitSpec = { ranges: ['1-3', '5', '8-10'] };
    const outputs = await split(input, spec);
    expect(outputs).toHaveLength(3);
    const counts = await Promise.all(
      outputs.map(async (f) => {
        const doc = await PDFDocument.load(await f.arrayBuffer());
        return doc.getPageCount();
      }),
    );
    expect(counts).toEqual([3, 1, 3]);
    const total = counts.reduce((a, b) => a + b, 0);
    expect(total).toBe(sumPages(parseRanges(spec)));
    // Sum of output page counts == total pages across all ranges.
  });

  // Golden-file snapshot (ADR-0011): a content-derived measure of each
  // output (page count + page dimensions) is deterministic regardless of
  // pdf-lib's date stamps. Regenerate deliberately with `npm run
  // test:update` when the output intentionally changes.
  it('snapshot: output page geometry is stable (golden measure)', async () => {
    const input = await makePdf(5);
    const outputs = await split(input, { ranges: ['1-2', '4'] });
    const measures = await Promise.all(
      outputs.map(async (f) => {
        const doc = await PDFDocument.load(await f.arrayBuffer());
        return doc.getPages().map((p) => [p.getWidth(), p.getHeight()]);
      }),
    );
    await expect(measures).toMatchFileSnapshot('__snapshots__/split-page-geometry.snap');
  });

  it('emits files named with source base and page range', async () => {
    const input = await makePdf(5);
    const outputs = await split(input, { ranges: ['1-2', '4'] });
    expect(outputs[0].name).toBe('sample_p1-2.pdf');
    expect(outputs[1].name).toBe('sample_p4.pdf');
  });

  it('rejects ranges that exceed the page count', async () => {
    const input = await makePdf(3);
    await expect(split(input, { ranges: ['1-10'] })).rejects.toThrow(ParseSpecError);
  });

  it('emits a single-page PDF as one page when range is a single number', async () => {
    const input = await makePdf(4);
    const outputs = await split(input, { ranges: ['2'] });
    expect(outputs).toHaveLength(1);
    const doc = await PDFDocument.load(await outputs[0].arrayBuffer());
    expect(doc.getPageCount()).toBe(1);
  });

  it('preserves document metadata on the produced split file', async () => {
    const input = await makePdf(3);
    const outputs = await split(input, { ranges: ['2'] });
    const doc = await PDFDocument.load(await outputs[0].arrayBuffer());
    expect(doc.getProducer()).toContain('pdf-lib');
  });

  it('calls onProgress per range', async () => {
    const input = await makePdf(5);
    const calls: { done: number; total: number }[] = [];
    await split(input, { ranges: ['1-2', '3', '4-5'] }, {
      onProgress: (p) => calls.push(p),
    });
    expect(calls).toEqual([
      { done: 1, total: 3 },
      { done: 2, total: 3 },
      { done: 3, total: 3 },
    ]);
  });
});

describe('makeSplitName', () => {
  it('builds names with r suffix for single pages', () => {
    expect(makeSplitName('foo.pdf', 1, 1)).toBe('foo_p1.pdf');
    expect(makeSplitName('report.pdf', 4, 9)).toBe('report_p4-9.pdf');
    expect(makeSplitName('no-extension', 1, 2)).toBe('no-extension_p1-2.pdf');
  });
});