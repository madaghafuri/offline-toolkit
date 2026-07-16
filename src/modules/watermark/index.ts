import type { Ink } from '../types.ts';
import { sniff } from '../../lib/mime.ts';
import { UnsupportedTargetError, MalformedInkError } from '../errors.ts';
import { validateInk } from './ink.ts';
import { watermarkPdf } from './adapters/pdf-adapter.ts';
import { watermarkDocx } from './adapters/zipped-xml.ts';
import { watermarkRaster } from './adapters/raster.ts';

export type { Ink } from '../types.ts';
export { hexToRgb } from '../types.ts';
export { validateInk, MalformedInkError, UnsupportedTargetError };
export { watermarkPdf, watermarkDocx, watermarkRaster };

// Internal-seam access for the module's own tests (ADR-0011). Not for
// external callers — those reach the module via `apply` only.
export { _testSetRasterBackend } from './adapters/raster.ts';

// Public seam (ADR-0006): one function, MIME-dispatched.
// Caller passes any file + an Ink; the module picks the adapter.
export async function apply(input: File, ink: Ink): Promise<File> {
  validateInk(ink);
  const target = sniff(input);
  switch (target) {
    case 'image':
      return watermarkRaster(input, ink);
    case 'pdf':
      return watermarkPdf(input, ink);
    case 'docx':
      return watermarkDocx(input, ink);
    default:
      throw new UnsupportedTargetError(
        `${input.name} (${input.type || 'unknown'}) — no watermark adapter`,
      );
  }
}