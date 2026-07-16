import { useState } from 'react';
import { Dropzone } from '../Dropzone.tsx';
import { FileList } from '../FileList.tsx';
import { useToolkitWorker } from '../../lib/useToolkitWorker.ts';
import { downloadFile } from '../../lib/format.ts';
import type { Ink, TextInk } from '../../modules/types.ts';
import { hexToRgb } from '../../modules/types.ts';

export function WatermarkDocxWorkbench() {
  const [file, setFile] = useState<File | null>(null);
  const [content, setContent] = useState('CONFIDENTIAL');
  const [color, setColor] = useState('#cccccc');
  const [opacity, setOpacity] = useState(0.5);
  const [rotation, setRotation] = useState(-45);
  const [fontSize, setFontSize] = useState(48);

  const toolkit = useToolkitWorker();

  function buildInk(): Ink {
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

  function onRun() {
    if (!file) return;
    toolkit.run(
      { kind: 'watermark', input: file, ink: buildInk() },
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
        <p>Inject a text watermark into the document header. Image ink on docx is future scope (ADR-0001).</p>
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
          <h2>Watermark text</h2>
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
                onChange={(e) => setColor(e.target.value)}
              />
            </div>
            <div className="row">
              <label>Size</label>
              <input
                type="number"
                value={fontSize}
                min={8}
                max={200}
                onChange={(e) => setFontSize(parseInt(e.target.value, 10) || 48)}
              />
            </div>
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