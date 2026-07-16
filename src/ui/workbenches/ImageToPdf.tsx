import { useState } from 'react';
import { Dropzone } from '../Dropzone.tsx';
import { FileList } from '../FileList.tsx';
import { useToolkitWorker } from '../../lib/useToolkitWorker.ts';
import { downloadFile } from '../../lib/format.ts';
import type { PageSpec } from '../../modules/types.ts';

export function ImageToPdfWorkbench() {
  const [files, setFiles] = useState<File[]>([]);
  const [page, setPage] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape' | 'auto'>('auto');
  const [margin, setMargin] = useState(20);
  const [output, setOutput] = useState<File | null>(null);

  const toolkit = useToolkitWorker();

  const spec: PageSpec = { page, orientation, margin };

  function onRun() {
    if (!files.length) return;
    toolkit.run(
      { kind: 'imageToPdf', input: files, spec },
      {
        onDone: (r) => {
          if (r.kind === 'imageToPdf') {
            setOutput(r.output);
            downloadFile(r.output, r.output.name);
          }
        },
      },
    );
  }

  return (
    <main>
      <header className="workbench" style={{ marginBottom: '0' }}>
        <h1>Image → PDF</h1>
        <p>Combine multiple images into a single PDF, one image per page.</p>
      </header>
      <div className="workbench" style={{ marginTop: '1.2rem' }}>
        <Dropzone
          accept="image/png,image/jpeg"
          multiple
          onFiles={(fs) => setFiles([...files, ...fs])}
          hint="PNG or JPEG — you can pick multiple."
        />
        <FileList files={files} onRemove={(i) => setFiles(files.filter((_, j) => j !== i))} />

        <div className="panel">
          <h2>Page layout</h2>
          <div className="grid2">
            <div className="row">
              <label>Page size</label>
              <select value={page} onChange={(e) => setPage(e.target.value as typeof page)}>
                <option value="a4">A4</option>
                <option value="letter">Letter</option>
                <option value="fit">Fit to image</option>
              </select>
            </div>
            <div className="row">
              <label>Orientation</label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as typeof orientation)}
                disabled={page === 'fit'}
              >
                <option value="auto">Auto (match image)</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
          </div>
          <div className="row">
            <label>Margin: {margin}px</label>
            <input
              type="range"
              min={0}
              max={80}
              value={margin}
              onChange={(e) => setMargin(parseInt(e.target.value, 10))}
              disabled={page === 'fit'}
            />
          </div>
        </div>

        <div className="actions">
          <button
            className="primary"
            disabled={!files.length || toolkit.running}
            onClick={onRun}
          >
            {toolkit.running ? 'Building PDF…' : 'Build PDF'}
          </button>
          {toolkit.progress && (
            <span className="result">{toolkit.progress.done}/{toolkit.progress.total} images</span>
          )}
          {toolkit.error && <span className="error">Error: {toolkit.error}</span>}
        </div>

        {output && <FileList files={[output]} removable={false} onRemove={() => {}} />}
      </div>
    </main>
  );
}