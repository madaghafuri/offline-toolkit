import { useEffect, useRef, useState } from 'react';
import { hexToRgb } from '../modules/types.ts';
import { bytesToArrayBuffer } from '../lib/bytes.ts';

// Live single-page preview for the image-watermark workbench (ADR-0008).
//
// This is a SEPARATE, lighter render from the deep Watermark module's
// internal Raster adapter. The Watermark module is internal to the
// worker (ADR-0006/0007) — calling it from the UI would pull pdf-lib
// onto the main thread. So the preview re-implements just enough of
// the ink rendering on a <canvas> for tuning-before-run feedback.
//
// Limitations (accepted by ADR-0008's "preview is lighter"):
//  - Only renders text ink (image-stamp ink shows a placeholder note).
//  - Supports center position + rotation + opacity; tile mode is
//    approximated by drawing the text once (not repeated). The actual
//    run honours the full ink spec via the worker.

interface PreviewTextParams {
  kind: 'text';
  content: string;
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
  color: string;
  opacity: number;
  rotation: number;
}

interface PreviewImageParams {
  kind: 'image';
  bytes: Uint8Array | null;
  opacity: number;
  rotation: number;
  scale: number;
}

export type PreviewParams = PreviewTextParams | PreviewImageParams;

interface Props {
  file: File | null;
  params: PreviewParams;
  maxCanvasWidth?: number;
}

export function WatermarkImagePreview({ file, params, maxCanvasWidth = 600 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Decode the input file on change.
  useEffect(() => {
    let cancelled = false;
    if (!file) {
      setBitmap(null);
      return;
    }
    file.arrayBuffer().then((buf) => {
      if (cancelled) return;
      createImageBitmap(new Blob([buf], { type: file.type || 'image/png' }))
        .then((bm) => {
          if (cancelled) {
            bm.close();
            return;
          }
          setBitmap(bm);
          setError(null);
        })
        .catch((e) => setError(String(e)));
    });
    return () => {
      cancelled = true;
    };
  }, [file]);

  // Re-render whenever the bitmap or the ink params change.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bitmap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scale = Math.min(1, maxCanvasWidth / bitmap.width);
    const cw = Math.round(bitmap.width * scale);
    const ch = Math.round(bitmap.height * scale);
    canvas.width = cw;
    canvas.height = ch;

    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(bitmap, 0, 0, cw, ch);

    if (params.kind === 'text' && params.content) {
      const { r, g, b } = hexToRgb(params.color);
      ctx.save();
      ctx.globalAlpha = params.opacity;
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      const fontSize = params.fontSize * scale;
      ctx.font = `${params.fontWeight} ${fontSize}px ${params.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate((params.rotation * Math.PI) / 180);
      ctx.fillText(params.content, 0, 0);
      ctx.restore();
    } else if (params.kind === 'image' && params.bytes) {
      // Image-stamp preview: decode and draw centered with rotation.
      createImageBitmap(new Blob([bytesToArrayBuffer(params.bytes)], { type: 'image/png' }))
        .then((stamp) => {
          ctx.save();
          ctx.globalAlpha = params.opacity;
          ctx.translate(cw / 2, ch / 2);
          ctx.rotate((params.rotation * Math.PI) / 180);
          const sw = stamp.width * params.scale * scale;
          const sh = stamp.height * params.scale * scale;
          ctx.drawImage(stamp, -sw / 2, -sh / 2, sw, sh);
          ctx.restore();
          stamp.close();
        })
        .catch(() => {});
    }
  }, [bitmap, params, maxCanvasWidth]);

  if (error) return <div className="preview"><span className="placeholder">Preview error: {error}</span></div>;
  if (!file) return null;
  if (!bitmap) return <div className="preview"><span className="placeholder">Decoding…</span></div>;
  return (
    <div className="preview">
      <canvas ref={canvasRef} aria-label="Live watermark preview" />
    </div>
  );
}