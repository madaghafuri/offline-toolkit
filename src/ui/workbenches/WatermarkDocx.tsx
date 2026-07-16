import { useState } from 'react';
import { Dropzone } from '../Dropzone.tsx';
import { FileList } from '../FileList.tsx';
import { RememberToggle } from '../RememberToggle.tsx';
import { useToolkitWorker } from '../../lib/useToolkitWorker.ts';
import { usePersistedParams } from '../../lib/useSettings.ts';
import { downloadFile } from '../../lib/format.ts';
import type { Ink, TextInk, ImageInk } from '../../modules/types.ts';
import { hexToRgb } from '../../modules/types.ts';

type InkKind = 'text' | 'image';

// Persisted styling knobs (ADR-0010). Per ADR-0010, watermark
// *content text* is deliberately excluded.
interface PersistedParams {
  inkKind: InkKind;
  color: string;
  opacity: number;
  rotation: number;
  fontSize: number;
  scale: number;
}

const DEFAULT_PARAMS: PersistedParams = {
  inkKind: 'text',
  color: '#cccccc',
  opacity: 0.5,
  rotation: -45,
  fontSize: 48,
  scale: 1,
};

export function WatermarkDocxWorkbench() {
  const [file, setFile] = useState<File | null>(null);
  const [params, setParams] = usePersistedParams<PersistedParams>('watermark-docx', DEFAULT_PARAMS);
  const { inkKind, color, opacity, rotation, fontSize, scale } = params;
  // content is NOT persisted (ADR-0010).
  const [content, setContent] = useState('CONFIDENTIAL');
  const [imageBytes, setImageBytes] = useState<Uint8Array | null>(null);
  const [imageMime, setImageMime] = useState<'image/png' | 'image/jpeg'>('image/png');

  const toolkit = useToolkitWorker();

  const set = (patch: Partial<PersistedParams>) => setParams({ ...params, ...patch });

  async function pickStampImage(f: File) {
    setImageBytes(new Uint8Array(await f.arrayBuffer()));
    setImageMime(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png');
  }

  function buildInk(): Ink {
    if (inkKind === 'text') {
      const ink: TextInk = {
        kind: 'text',
        content,
        fontFamily: 'Arial',
        fontWeight: 700,
        fontSize,
        color: hexToRgb(color),
        opacity,
        rotation,
        position: { kind: 'preset', preset: 'center' },
        padding: 0,
        tile: 'none',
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
      scale,
      tile: 'none',
    };
    return ink;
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
        <h1>Watermark .docx</h1>
        <p>Inject a text or image watermark into the document header.</p>
      </header>
      <div className="workbench" style={{ marginTop: '1.2rem' }}>
        <Dropzone
          accept="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          multiple={false}
          onFiles={(fs) => fs[0] && setFile(fs[0])}
          hint=".docx only — pick your Word document."
        />
        {file && <FileList files={[file]} removable={false} onRemove={() => {}} />}

        <div className="panel">
          <h2>Watermark</h2>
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
                  <label>Color</label>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => set({ color: e.target.value })}
                  />
                </div>
                <div className="row">
                  <label>Size</label>
                  <input
                    type="number"
                    value={fontSize}
                    min={8}
                    max={200}
                    onChange={(e) => set({ fontSize: parseInt(e.target.value, 10) || 48 })}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="row">
                <label>Stamp image</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => e.target.files?.[0] && pickStampImage(e.target.files[0])}
                />
              </div>
              <div className="row">
                <label>Scale: {scale.toFixed(2)}×</label>
                <input
                  type="range"
                  min={0.05}
                  max={3}
                  step={0.05}
                  value={scale}
                  onChange={(e) => set({ scale: parseFloat(e.target.value) })}
                />
              </div>
            </>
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