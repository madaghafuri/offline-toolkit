import { MalformedInkError } from '../errors.ts';
import type { Ink, Position, TileMode } from '../types.ts';

export type { Ink, TextInk, ImageInk, Position, TileMode } from '../types.ts';
export { hexToRgb } from '../types.ts';

export function validateInk(ink: Ink): void {
  if (ink.kind === 'text') {
    if (!ink.content || ink.content.length === 0)
      throw new MalformedInkError('text content is empty');
    if (ink.opacity < 0 || ink.opacity > 1)
      throw new MalformedInkError('opacity must be 0..1');
    if (ink.fontSize <= 0) throw new MalformedInkError('fontSize must be > 0');
    if (ink.tile !== 'none' && ink.tile !== 'diagonalRepeat' && ink.tile !== 'gridRepeat')
      throw new MalformedInkError(`unknown tile mode: ${ink.tile}`);
    return;
  }
  if (ink.kind === 'image') {
    if (!ink.bytes || ink.bytes.length === 0)
      throw new MalformedInkError('image bytes are empty');
    if (ink.mimeType !== 'image/png' && ink.mimeType !== 'image/jpeg')
      throw new MalformedInkError(`unsupported image ink mime: ${ink.mimeType}`);
    if (ink.opacity < 0 || ink.opacity > 1)
      throw new MalformedInkError('opacity must be 0..1');
  }
}

// Resolve a Position to normalized (x, y) in [0, 1] coordinates relative
// to the page. (0,0) is top-left of the page in *Ink-space*; adapters
// convert to their native coordinate systems (e.g. pdf-lib's bottom-left).
export function resolvePosition(
  pos: Position,
  pageW: number,
  pageH: number,
  placeholderW: number,
  placeholderH: number,
  padding: number,
): { x: number; y: number } {
  if (pos.kind === 'absolute') return { x: pos.x, y: pos.y };
  // For presets we measure relative to page bounds, clamp by padding.
  const px = padding / pageW;
  const py = padding / pageH;
  switch (pos.preset) {
    case 'topLeft':
      return { x: px, y: py };
    case 'topRight':
      return { x: 1 - placeholderW - px, y: py };
    case 'bottomLeft':
      return { x: px, y: 1 - placeholderH - py };
    case 'bottomRight':
      return { x: 1 - placeholderW - px, y: 1 - placeholderH - py };
    case 'center':
    default:
      return { x: 0.5 - placeholderW / 2, y: 0.5 - placeholderH / 2 };
  }
}

// Compute tile matrix centers in normalized page space (page-relative units).
// Returns array of (x, y) points to stamp the ink at, in Ink-space (top-left origin).
export function tilePlacements(
  tile: TileMode,
  placeholderW: number,
  placeholderH: number,
): Array<{ x: number; y: number }> {
  if (tile === 'none') return [{ x: 0, y: 0 }];
  if (tile === 'diagonalRepeat') {
    const step = Math.max(placeholderW, placeholderH) * 1.6;
    const cols = Math.ceil(1 / step) + 1;
    const rows = Math.ceil(1 / step) + 1;
    const out: Array<{ x: number; y: number }> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out.push({ x: c * step + (r % 2) * step / 2, y: r * step });
      }
    }
    return out;
  }
  // gridRepeat
  const stepX = Math.max(placeholderW * 2, 0.001);
  const stepY = Math.max(placeholderH * 2, 0.001);
  const cols = Math.ceil(1 / stepX);
  const rows = Math.ceil(1 / stepY);
  const out: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({ x: c * stepX, y: r * stepY });
    }
  }
  return out;
}