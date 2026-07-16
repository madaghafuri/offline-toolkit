import { useState } from 'react';
import { Dropzone } from '../Dropzone.tsx';
import { FileList } from '../FileList.tsx';
import { RememberToggle } from '../RememberToggle.tsx';
import { WatermarkImagePreview } from '../WatermarkImagePreview.tsx';
import { useToolkitWorker } from '../../lib/useToolkitWorker.ts';
import { usePersistedParams } from '../../lib/useSettings.ts';
import { downloadFile } from '../../lib/format.ts';
import type { Ink, ImageInk, TextInk } from '../../modules/types.ts';
import { hexToRgb } from '../../modules/types.ts';

type InkKind = 'text' | 'image';

// Persisted styling knobs (ADR-0010). Per ADR-0010, the watermark
// *content text* is deliberately excluded — only the styling/sizing
// survives so it can be applied to a different file next time.
interface PersistedParams {
  inkKind: InkKind;
  fontFamily: string;
  fontSize: number;
  color: string;
  opacity: number;
  rotation: number;
  tile: 'none' | 'diagonalRepeat' | 'gridRepeat';
}

const DEFAULT_PARAMS: PersistedParams = {
  inkKind: 'text',
  fontFamily: 'Arial',
  fontSize: 48,
  color: '#cc2222',
  opacity: 0.5,
  rotation: -45,
  tile: 'none',
};

export function WatermarkImageWorkbench() {
  const [files, setFiles] = useState<File[]>([]);
  const [params, setParams] = usePersistedParams<PersistedParams>('watermark-image', DEFAULT_PARAMS);
  const { inkKind, fontFamily, fontSize, color, opacity, rotation, tile } = params;
  // content is NOT persisted (ADR-0010).
  const [content, setContent] = useState('CONFIDENTIAL');
  const [imageBytes, setImageBytes] = useState<Uint8Array | null>(null);
  const [imageMime, setImageMime] = useState<'image/png' | 'image/jpeg'>('image/png');

  const toolkit = useToolkitWorker();

  // Local setters that merge into the persisted shape.
  const set = (patch: Partial<PersistedParams>) => setParams({ ...params, ...patch });

  function buildInk(): Ink {
    if (inkKind === 'text') {
      const ink: TextInk = {
        kind: 'text',
        content,
        fontFamily,
        fontWeight: 700,
        fontSize,
        color: hexToRgb(color),
        opacity,
        rotation,
        position: { kind: 'preset', preset: 'center' },
        padding: 24,
        tile,
      };
      return ink;
    }
    if (!imageBytes) throw new Error('Pick an image first.');
    const ink: ImageInk = {
      kind: 'image',
      bytes: imageBytes,
      mimeType: imageMime,
      opacity,
      rotation,
      position: { kind: 'preset', preset: 'center' },
      scale: 0.2,
      tile,
    };
    return ink;
  }

  async function pickStampImage(f: File) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    setImageBytes(bytes);
    setImageMime(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png');
  }

  function onRun() {
    const input = files[0];
    if (!input) return;
    let ink: Ink;
    try {
      ink = buildInk();
    } catch (e) {
      toolkit.reset();
      return;
    }
    toolkit.run(
      { kind: 'watermark', input, ink },
      {
        onDone: (r) => {
          if (r.kind === 'watermark') {
            downloadFile(r.output, r.output.name);
          }
        },
      },
    );
  }

  return (
    <main>
      <header className="workbench" style={{ marginBottom: '0' }}>
        <h1>Watermark image</h1>
        <p>Stamp text or an image onto a single PNG / JPEG. The output stays on your device.</p>
      </header>
      <div className="workbench" style={{ marginTop: '1.2rem' }}>
        <Dropzone
          accept="image/*"
          onFiles={(fs) => setFiles([...files, ...fs])}
          hint="PNG / JPEG / WEBP — pick one image."
          multiple={false}
        />
        <FileList
          files={files.slice(0, 1)}
          onRemove={(i) => setFiles(files.filter((_, j) => j !== i))}
        />

        <div className="panel">
          <h2>Ink</h2>
          <div className="row">
            <label>Kind</label>
            <select value={inkKind} onChange={(e) => set({ inkKind: e.target.value as InkKind })}>
              <option value="text">Text</option>
              <option value="image">Image stamp</option>
            </select>
          </div>
          {inkKind === 'text' ? (
            <>
              <div className="row">
                <label>Content</label>
                <input value={content} onChange={(e) => setContent(e.target.value)} />
              </div>
              <div className="grid2">
                <div className="row">
                  <label>Font</label>
                  <select value={fontFamily} onChange={(e) => set({ fontFamily: e.target.value })}>
                    <option>Arial</option>
                    <option>Inter</option>
                    <option>Helvetica</option>
                    <option>Courier New</option>
                    <option>Georgia</option>
                  </select>
                </div>
                <div className="row">
                  <label>Size (px)</label>
                  <input
                    type="number"
                    value={fontSize}
                    min={4}
                    max={400}
                    onChange={(e) => set({ fontSize: parseInt(e.target.value, 10) || 48 })}
                  />
                </div>
                <div className="row">
                  <label>Color</label>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => set({ color: e.target.value })}
                  />
                </div>
                <div className="row">
                  <label>Tile</label>
                  <select value={tile} onChange={(e) => set({ tile: e.target.value as typeof tile })}>
                    <option value="none">None</option>
                    <option value="diagonalRepeat">Diagonal</option>
                    <option value="gridRepeat">Grid</option>
                  </select>
                </div>
              </div>
            </>
          ) : (
            <div className="row">
              <label>Stamp image</label>
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => e.target.files?.[0] && pickStampImage(e.target.files[0])}
              />
            </div>
          )}
          <div className="grid2">
            <div className="row">
              <label>Opacity: {Math.round(opacity * 100)}%</label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(e) => set({ opacity: parseFloat(e.target.value) })}
              />
            </div>
            <div className="row">
              <label>Rotation: {rotation}°</label>
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={rotation}
                onChange={(e) => set({ rotation: parseInt(e.target.value, 10) })}
              />
            </div>
          </div>
          <div className="row">
            <RememberToggle />
          </div>
        </div>

        <div className="actions">
          <button
            className="primary"
            disabled={!files.length || toolkit.running}
            onClick={onRun}
          >
            {toolkit.running ? 'Working…' : 'Watermark'}
          </button>
          {toolkit.progress && (
            <span className="result">
              {toolkit.progress.done}/{toolkit.progress.total}
            </span>
          )}
          {toolkit.error && <span className="error">Error: {toolkit.error}</span>}
        </div>

        {/* Live single-page preview (ADR-0008): renders the input
            image + current ink params to a <canvas> so the user can
            tune before running. Lighter than the deep Watermark
            module's Raster adapter; tile mode is approximated. */}
        {files[0] && (
          <WatermarkImagePreview
            file={files[0]}
            params={
              inkKind === 'text'
                ? {
                    kind: 'text',
                    content,
                    fontFamily,
                    fontWeight: 700,
                    fontSize,
                    color,
                    opacity,
                    rotation,
                  }
                : {
                    kind: 'image',
                    bytes: imageBytes,
                    opacity,
                    rotation,
                    scale: 0.2,
                  }
            }
          />
        )}
      </div>
    </main>
  );
}