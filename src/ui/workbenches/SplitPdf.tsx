import { useState } from 'react';
import { Dropzone } from '../Dropzone.tsx';
import { FileList } from '../FileList.tsx';
import { RememberToggle } from '../RememberToggle.tsx';
import { useToolkitWorker } from '../../lib/useToolkitWorker.ts';
import { usePersistedParams } from '../../lib/useSettings.ts';
import { downloadFile } from '../../lib/format.ts';
import type { SplitSpec } from '../../modules/types.ts';

// Persisted: the ranges template string (ADR-0010 calls this a "ranges
// pattern"; it's just the user's reusable text, not file content).
const DEFAULT_RANGES = '1-1';

export function SplitPdfWorkbench() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [rangesText, setRangesText] = usePersistedParams<string>('split-pdf', DEFAULT_RANGES);
  const [outputs, setOutputs] = useState<File[]>([]);

  const toolkit = useToolkitWorker();

  function onLoad(f: File) {
    setFile(f);
    setOutputs([]);
    toolkit.pdfPageCount(f, {
      onDone: (n) => {
        setPages(n);
        // If the persisted template references more pages than exist,
        // fall back to a sane default for this document.
        if (!rangesText.trim()) setRangesText(`1-${Math.min(n, 1)}`);
      },
    });
  }

  function parseRanges(s: string): string[] {
    return s
      .split(/[,\n]+/)
      .map((x) => x.trim())
      .filter(Boolean);
  }

  const spec: SplitSpec = { ranges: parseRanges(rangesText) };

  function onRun() {
    if (!file) return;
    toolkit.run(
      { kind: 'split', input: file, spec },
      {
        onDone: (r) => {
          if (r.kind === 'split') {
            setOutputs(r.outputs);
            for (const o of r.outputs) downloadFile(o, o.name);
          }
        },
      },
    );
  }

  return (
    <main>
      <header className="workbench" style={{ marginBottom: '0' }}>
        <h1>Split PDF</h1>
        <p>Produce one output PDF per page-range. Each range downloads to your device.</p>
      </header>
      <div className="workbench" style={{ marginTop: '1.2rem' }}>
        <Dropzone accept="application/pdf" onFiles={(fs) => fs[0] && onLoad(fs[0])} multiple={false} />
        {file && (
          <FileList files={[file]} removable={false} onRemove={() => {}} />
        )}
        {pages > 0 && (
          <div className="panel">
            <h2>Ranges</h2>
            <div className="row">
              <label>
                Source has <strong>{pages}</strong> pages. Enter ranges separated by commas or newlines (e.g. 1-3, 5, 8-10).
              </label>
              <textarea
                value={rangesText}
                onChange={(e) => setRangesText(e.target.value)}
                rows={3}
                style={{ width: '100%', fontFamily: 'ui-monospace, monospace' }}
              />
            </div>
            <div className="row">
              <RememberToggle />
            </div>
          </div>
        )}

        <div className="actions">
          <button className="primary" disabled={!file || toolkit.running} onClick={onRun}>
            {toolkit.running ? 'Splitting…' : 'Split'}
          </button>
          {toolkit.progress && (
            <span className="result">{toolkit.progress.done}/{toolkit.progress.total} ranges</span>
          )}
          {toolkit.error && <span className="error">Error: {toolkit.error}</span>}
        </div>

        {outputs.length > 0 && (
          <FileList files={outputs} removable={false} onRemove={() => {}} />
        )}
      </div>
    </main>
  );
}