import type { Ink } from '../types.ts';
import { sniff } from '../../lib/mime.ts';
import { UnsupportedTargetError, MalformedInkError } from '../errors.ts';
import { validateInk } from './ink.ts';
import { watermarkPdf } from './adapters/pdf-adapter.ts';
import { watermarkDocx } from './adapters/zipped-xml.ts';
import { watermarkRaster } from './adapters/raster.ts';

// Public surface of the Watermark module (ADR-0006):
//   - apply(input, ink) is the *only* function a caller crosses.
//   - Ink is the target-agnostic payload (ADR-0009).
//   - MalformedInkError / UnsupportedTargetError are the typed errors
//     callers may catch.
// The three adapters (watermarkPdf / watermarkDocx / watermarkRaster),
// validateInk, resolvePosition, tilePlacements, and _testSetRasterBackend
// are internal seams — private to this module's implementation. They are
// NOT re-exported here; reaching them from outside defeats the module's
// depth (ADR-0006 deletion test) and breaks the "interface = test surface"
// rule (ADR-0011).
export type { Ink } from '../types.ts';
export { MalformedInkError, UnsupportedTargetError };

export interface WatermarkOptions {
  sink?: import('../../lib/storage-sink.ts').StorageSink;
}

export async function apply(input: File, ink: Ink, opts: WatermarkOptions = {}): Promise<File> {
  validateInk(ink);
  const target = sniff(input);
  switch (target) {
    case 'image':
      return watermarkRaster(input, ink);
    case 'pdf':
      return watermarkPdf(input, ink, opts);
    case 'docx':
      return watermarkDocx(input, ink, opts);
    default:
      throw new UnsupportedTargetError(
        `${input.name} (${input.type || 'unknown'}) — no watermark adapter`,
      );
  }
}