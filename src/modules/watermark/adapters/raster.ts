import type { Ink, TextInk, ImageInk } from '../../types.ts';
import { validateInk, resolvePosition, tilePlacements } from '../ink.ts';
import { UnsupportedTargetError } from '../../errors.ts';
import { fileFromBytes, bytesToArrayBuffer } from '../../../lib/bytes.ts';

// Raster Watermark Adapter (ADR-0005b).
//
// Uses platform Canvas (or OffscreenCanvas when available) + createImageBitmap.
// Inputs: PNG / JPEG / WEBP / GIF / BMP — anything the browser can decode.
// Output: re-encoded into the input file's MIME when possible (JPEG for non-alpha
// sources, PNG when alpha matters).

interface RasterBackend {
  decode(bytes: Uint8Array): Promise<{ bitmap: ImageBitmapLike; width: number; height: number; hasAlpha: boolean }>;
  encode(canvas: CanvasLike, mimeType: 'image/png' | 'image/jpeg', quality: number): Promise<Uint8Array>;
}

interface ImageBitmapLike { width: number; height: number; }
interface CanvasLike {
  width: number;
  height: number;
  getContext(type: '2d'): CanvasRenderingContextLike | null;
}
interface CanvasRenderingContextLike {
  clearRect(x: number, y: number, w: number, h: number): void;
  drawImage(img: ImageBitmapLike, dx: number, dy: number, dw: number, dh: number): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  scale(x: number, y: number): void;
  save(): void;
  restore(): void;
  globalAlpha: number;
  fillStyle: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
}

// Default backend uses platform globals (browser-only).
// In tests this backend can be swapped (see _testSetRasterBackend).
let backend: RasterBackend | null = null;

function getBackend(): RasterBackend {
  if (backend) return backend;
  const platformBackend: RasterBackend = {
    async decode(bytes) {
      const blob = new Blob([bytesToArrayBuffer(bytes)], { type: 'application/octet-stream' });
      const bitmap = (await createImageBitmap(blob)) as unknown as ImageBitmapLike;
      const hasAlpha = (bitmap as unknown as { alpha?: boolean } | undefined)?.alpha ?? true;
      return { bitmap, width: bitmap.width, height: bitmap.height, hasAlpha };
    },
    async encode(canvas, mimeType, quality) {
      const offscreen = canvas as unknown as OffscreenCanvas;
      const blob = await offscreen.convertToBlob({ type: mimeType, quality });
      return new Uint8Array(await blob.arrayBuffer());
    },
  };
  return platformBackend;
}

// Internal seam — used by Watermark module internal tests to swap the
// platform backend. NOT part of the public apply interface.
export const _testSetRasterBackend: (b: RasterBackend | null) => void = (b) => {
  backend = b;
};

export async function watermarkRaster(input: File, ink: Ink): Promise<File> {
  validateInk(ink);
  const mime = (input.type || 'image/png').toLowerCase();
  if (!mime.startsWith('image/')) throw new UnsupportedTargetError(mime);

const bytes = new Uint8Array(await input.arrayBuffer());
  const { bitmap, width, height } = await getBackend().decode(bytes);

  // Output mime — re-encode to PNG to preserve alpha for non-JPEG sources;
  // for JPEG inputs, re-encode as JPEG.
  const targetMime: 'image/png' | 'image/jpeg' = mime === 'image/jpeg' ? 'image/jpeg' : 'image/png';

  const platformAvailable = typeof OffscreenCanvas !== 'undefined' || typeof document !== 'undefined';
  if (!platformAvailable) {
    throw new UnsupportedTargetError('raster watermark requires a browser Canvas environment');
  }
  const canvas = (typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height })) as unknown as CanvasLike;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);

  drawInk(ctx, ink, width, height);

  const out = await getBackend().encode(canvas, targetMime, targetMime === 'image/jpeg' ? 0.92 : 1);
  const baseName = input.name.replace(/\.[^.]+$/, '');
  const ext = targetMime === 'image/jpeg' ? 'jpg' : 'png';
  return fileFromBytes(out, `${baseName}_watermarked.${ext}`, targetMime);
}

function drawInk(ctx: CanvasRenderingContextLike, ink: Ink, pageW: number, pageH: number): void {
  if (ink.kind === 'text') {
    drawText(ctx, ink, pageW, pageH);
  } else {
    drawImage(ctx, ink, pageW, pageH);
  }
}

function measureText(ctx: CanvasRenderingContextLike, ink: TextInk): { w: number; h: number } {
  ctx.font = `${ink.fontWeight} ${ink.fontSize}px ${ink.fontFamily}`;
  const m = ctx.measureText(ink.content);
  return { w: m.width, h: ink.fontSize };
}

function drawText(ctx: CanvasRenderingContextLike, ink: TextInk, pageW: number, pageH: number): void {
  const { w: textW, h: textH } = measureText(ctx, ink);
  const placeholderW = textW / pageW;
  const placeholderH = textH / pageH;
  const placements = tilePlacements(ink.tile, placeholderW, placeholderH);
  const pos = resolvePosition(ink.position, pageW, pageH, placeholderW, placeholderH, ink.padding);
  ctx.font = `${ink.fontWeight} ${ink.fontSize}px ${ink.fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = rgbToCss(ink.color);
  ctx.globalAlpha = ink.opacity;
  for (const placement of placements) {
    const nx = (pos.x + placement.x) * pageW;
    const ny = (pos.y + placement.y) * pageH;
    ctx.save();
    ctx.translate(nx + textW / 2, ny + textH / 2);
    ctx.rotate((ink.rotation * Math.PI) / 180);
    ctx.fillText(ink.content, -textW / 2, textH / 2);
    ctx.restore();
  }
}

async function drawImage(
  ctx: CanvasRenderingContextLike,
  ink: ImageInk,
  pageW: number,
  pageH: number,
): Promise<void> {
  const decoded = await getBackend().decode(ink.bytes);
  const drawW = decoded.width * ink.scale;
  const drawH = decoded.height * ink.scale;
  const placeholderW = drawW / pageW;
  const placeholderH = drawH / pageH;
  const placements = tilePlacements(ink.tile, placeholderW, placeholderH);
  const pos = resolvePosition(ink.position, pageW, pageH, placeholderW, placeholderH, 0);
  for (const placement of placements) {
    const nx = (pos.x + placement.x) * pageW;
    const ny = (pos.y + placement.y) * pageH;
    ctx.save();
    ctx.globalAlpha = ink.opacity;
    ctx.translate(nx + drawW / 2, ny + drawH / 2);
    ctx.rotate((ink.rotation * Math.PI) / 180);
    ctx.drawImage(decoded.bitmap, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function rgbToCss({ r, g, b }: { r: number; g: number; b: number }): string {
  return `rgb(${r}, ${g}, ${b})`;
}