import { useState } from 'react';
import { Dropzone } from '../Dropzone.tsx';
import { FileList } from '../FileList.tsx';
import { useToolkitWorker } from '../../lib/useToolkitWorker.ts';
import { downloadFile } from '../../lib/format.ts';
import type { Ink, ImageInk, TextInk } from '../../modules/types.ts';
import { hexToRgb } from '../../modules/types.ts';

type InkKind = 'text' | 'image';

const COMMON: Omit<TextInk, 'kind'> = {
  content: 'CONFIDENTIAL',
  fontFamily: 'Arial',
  fontWeight: 700,
  fontSize: 36,
  color: { r: 204, g: 34, b: 34 },
  opacity: 0.5,
  rotation: -45,
  position: { kind: 'preset', preset: 'center' },
  padding: 24,
  tile: 'none',
};

export function WatermarkPdfWorkbench() {
  const [file, setFile] = useState<File | null>(null);
  const [inkKind, setInkKind] = useState<InkKind>('text');
  const [content, setContent] = useState(COMMON.content);
  const [fontFamily, setFontFamily] = useState(COMMON.fontFamily);
  const [fontSize, setFontSize] = useState(COMMON.fontSize);
  const [color, setColor] = useState('#cc2222');
  const [opacity, setOpacity] = useState(COMMON.opacity);
  const [rotation, setRotation] = useState(COMMON.rotation);
  const [tile, setTile] = useState<'none' | 'diagonalRepeat' | 'gridRepeat'>('none');
  const [imageBytes, setImageBytes] = useState<Uint8Array | null>(null);
  const [imageMime, setImageMime] = useState<'image/png' | 'image/jpeg'>('image/png');

  const toolkit = useToolkitWorker();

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
            <select value={inkKind} onChange={(e) => setInkKind(e.target.value as InkKind)}>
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
                  <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)}>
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
                    onChange={(e) => setFontSize(parseInt(e.target.value, 10) || 36)}
                  />
                </div>
                <div className="row">
                  <label>Color</label>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  />
                </div>
                <div className="row">
                  <label>Tile</label>
                  <select value={tile} onChange={(e) => setTile(e.target.value as typeof tile)}>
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
                onChange={(e) => setOpacity(parseFloat(e.target.value))}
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
                onChange={(e) => setRotation(parseInt(e.target.value, 10))}
              />
            </div>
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