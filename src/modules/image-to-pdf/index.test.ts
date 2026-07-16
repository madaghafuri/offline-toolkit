import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { convert } from './index.ts';
import { UnsupportedTargetError, ProcessingError } from '../errors.ts';
import type { PageSpec } from '../types.ts';

// 1×1 white PNG (valid, embeds in pdf-lib).
const WHITE_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAAmzqYBwAAAAASUVORK5CYII=';
const PNG = Buffer.from(WHITE_PNG_B64, 'base64');

function pngFile(name: string): File {
  return new File([PNG.slice()], name, { type: 'image/png' });
}

describe('convert (image → PDF)', () => {
  it('produces a PDF with exactly N pages for N images (invariant)', async () => {
    const inputs = [pngFile('a.png'), pngFile('b.png'), pngFile('c.png')];
    const spec: PageSpec = { page: 'fit', margin: 0, orientation: 'auto' };
    const out = await convert(inputs, spec);
    expect(out.type).toBe('application/pdf');
    const doc = await PDFDocument.load(await out.arrayBuffer());
    expect(doc.getPageCount()).toBe(3);
  });

  it('preserves aspect ratio unchanged for page:fit', async () => {
    const out = await convert([pngFile('one.png')], { page: 'fit', margin: 0, orientation: 'auto' });
    const doc = await PDFDocument.load(await out.arrayBuffer());
    const p = doc.getPages()[0];
    // 1x1 image fit to size; page should be 1pt × 1pt
    expect(p.getWidth()).toBe(1);
    expect(p.getHeight()).toBe(1);
  });

  it('lays out on A4 portrait with a margin and centered image', async () => {
    const out = await convert([pngFile('one.png')], {
      page: 'a4',
      margin: 30,
      orientation: 'portrait',
    });
    const doc = await PDFDocument.load(await out.arrayBuffer());
    const p = doc.getPages()[0];
    expect(Math.round(p.getWidth())).toBe(595); // A4 portrait width
    expect(Math.round(p.getHeight())).toBe(842);
  });

  it('rejects empty input with ProcessingError', async () => {
    await expect(convert([], { page: 'fit', margin: 0, orientation: 'auto' })).rejects.toThrow(
      ProcessingError,
    );
  });

  it('rejects unsupported image MIME with UnsupportedTargetError', async () => {
    const gif = new File([PNG.slice()], 'x.gif', { type: 'image/gif' });
    await expect(
      convert([gif], { page: 'fit', margin: 0, orientation: 'auto' }),
    ).rejects.toThrow(UnsupportedTargetError);
  });

  it('emits a name ending in .pdf', async () => {
    const out = await convert([pngFile('photo.png')], { page: 'fit', margin: 0, orientation: 'auto' });
    expect(out.name).toBe('photo.pdf');
  });

  it('emits count-based name when input has multiple files', async () => {
    const out = await convert(
      [pngFile('a.png'), pngFile('b.png')],
      { page: 'fit', margin: 0, orientation: 'auto' },
    );
    expect(out.name).toBe('images_2.pdf');
  });

  it('invokes onProgress per image', async () => {
    const calls: { done: number; total: number }[] = [];
    await convert(
      [pngFile('1.png'), pngFile('2.png')],
      { page: 'fit', margin: 0, orientation: 'auto' },
      { onProgress: (p) => calls.push(p) },
    );
    expect(calls).toEqual([
      { done: 1, total: 2 },
      { done: 2, total: 2 },
    ]);
  });
});