import { useState } from 'react';
import { Dropzone } from '../Dropzone.tsx';
import { FileList } from '../FileList.tsx';
import { RememberToggle } from '../RememberToggle.tsx';
import { useToolkitWorker } from '../../lib/useToolkitWorker.ts';
import { usePersistedParams } from '../../lib/useSettings.ts';
import { downloadFile } from '../../lib/format.ts';
import type { Ink, ImageInk, TextInk } from '../../modules/types.ts';
import { hexToRgb } from '../../modules/types.ts';

type InkKind = 'text' | 'image';

// Persisted styling knobs (ADR-0010). Per ADR-0010, the watermark
// *content text* is deliberately excluded.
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
  fontSize: 36,
  color: '#cc2222',
  opacity: 0.5,
  rotation: -45,
  tile: 'none',
};

export function WatermarkPdfWorkbench() {
  const [file, setFile] = useState<File | null>(null);
  const [params, setParams] = usePersistedParams<PersistedParams>('watermark-pdf', DEFAULT_PARAMS);
  const { inkKind, fontFamily, fontSize, color, opacity, rotation, tile } = params;
  // content is NOT persisted (ADR-0010).
  const [content, setContent] = useState('CONFIDENTIAL');
  const [imageBytes, setImageBytes] = useState<Uint8Array | null>(null);
  const [imageMime, setImageMime] = useState<'image/png' | 'image/jpeg'>('image/png');

  const toolkit = useToolkitWorker();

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
    if (!imageBytes) throw new Error('Pick a stamp image first');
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
    setImageBytes(new Uint8Array(await f.arrayBuffer()));
    setImageMime(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png');
  }

  function onRun() {
    if (!file) return;
    let ink: Ink;
    try {
      ink = buildInk();
    } catch {
      toolkit.reset();
      return;
    }
    toolkit.run(
      { kind: 'watermark', input: file, ink },
      {
        onDone: (r) => {
          if (r.kind === 'watermark') downloadFile(r.output, r.output.name);
        },
      },
    );
  }

  return (
    <main>
      <header className="workbench" style={{ marginBottom: '0' }}>
        <h1>Watermark PDF</h1>
        <p>Overlay text or an image onto every page of a PDF. Output downloads to your device.</p>
      </header>
      <div className="workbench" style={{ marginTop: '1.2rem' }}>
        <Dropzone
          accept="application/pdf"
          multiple={false}
          onFiles={(fs) => fs[0] && setFile(fs[0])}
        />
        {file && <FileList files={[file]} removable={false} onRemove={() => {}} />}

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
                    <option>Helvetica</option>
                    <option>Times New Roman</option>
                    <option>Courier New</option>
                  </select>
                </div>
                <div className="row">
                  <label>Size</label>
                  <input
                    type="number"
                    value={fontSize}
                    min={4}
                    max={200}
                    onChange={(e) => set({ fontSize: parseInt(e.target.value, 10) || 36 })}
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
                    <option value="diagonalRepeat">Diagonal repeat</option>
                    <option value="gridRepeat">Grid repeat</option>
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
          <button className="primary" disabled={!file || toolkit.running} onClick={onRun}>
            {toolkit.running ? 'Watermarking…' : 'Watermark'}
          </button>
          {toolkit.error && <span className="error">Error: {toolkit.error}</span>}
        </div>
      </div>
    </main>
  );
}