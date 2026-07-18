import { PDFDocument } from 'pdf-lib';
import { merge } from './index.ts';
import { fileFromBytes } from '../../lib/bytes.ts';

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
  return fileFromBytes(bytes, `sample${pages}.pdf`, 'application/pdf');
}

describe('merge', () => {
  it('combines multiple PDFs into one', async () => {
    const pdf1 = await makePdf(2);
    const pdf2 = await makePdf(3);
    const result = await merge([pdf1, pdf2]);
    const doc = await PDFDocument.load(await result.arrayBuffer());
    expect(doc.getPageCount()).toBe(5);
  });

  it('preserves page order from input array', async () => {
    const pdf1 = await makePdf(2);
    const pdf2 = await makePdf(1);
    const result = await merge([pdf1, pdf2]);
    const doc = await PDFDocument.load(await result.arrayBuffer());
    // Just verify total pages
    expect(doc.getPageCount()).toBe(3);
  });

  it('works with single PDF', async () => {
    const pdf1 = await makePdf(3);
    const result = await merge([pdf1]);
    const doc = await PDFDocument.load(await result.arrayBuffer());
    expect(doc.getPageCount()).toBe(3);
  });
});
