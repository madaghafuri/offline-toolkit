import { useMemo, useState } from 'react';
import { Dropzone } from '../Dropzone.tsx';
import { FileList } from '../FileList.tsx';
import { RememberToggle } from '../RememberToggle.tsx';
import { useToolkitWorker } from '../../lib/useToolkitWorker.ts';
import { usePersistedParams } from '../../lib/useSettings.ts';
import { downloadFile } from '../../lib/format.ts';
import { zipFiles } from '../../lib/zip.ts';
import type { SplitSpec } from '../../modules/types.ts';

// Persisted: the ranges template string (ADR-0010 "ranges pattern").
const DEFAULT_RANGES = '1-1';

// Derive range strings from a set of 1-indexed page numbers by collapsing
// consecutive runs: {1,2,3,5,8,9,10} -> ["1-3", "5", "8-10"].
function runsFromSortedPages(sorted: number[]): string[] {
  const ranges: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    ranges.push(sorted[i] === sorted[j] ? `${sorted[i]}` : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return ranges;
}

function parsePagesFromRanges(text: string): Set<number> {
  const out = new Set<number>();
  for (const part of text.split(/[,\n]+/)) {
    const s = part.trim();
    if (!s) continue;
    if (s.includes('-')) {
      const [a, b] = s.split('-');
      const start = parseInt(a.trim(), 10);
      const end = parseInt(b.trim(), 10);
      if (Number.isFinite(start) && Number.isFinite(end)) {
        for (let n = start; n <= end; n++) if (n > 0) out.add(n);
      }
    } else {
      const n = parseInt(s, 10);
      if (Number.isFinite(n) && n > 0) out.add(n);
    }
  }
  return out;
}

export function SplitPdfWorkbench() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [rangesText, setRangesText] = usePersistedParams<string>('split-pdf', DEFAULT_RANGES);
  const [outputs, setOutputs] = useState<File[]>([]);
  const [lastClick, setLastClick] = useState<number | null>(null);

  const toolkit = useToolkitWorker();

  // The clickable grid (ADR-0008) and the textarea share state via
  // rangesText; the grid writes back to the text on toggle.
  const selected = useMemo(() => parsePagesFromRanges(rangesText), [rangesText]);

  function onLoad(f: File) {
    setFile(f);
    setOutputs([]);
    toolkit.pdfPageCount(f, {
      onDone: (n) => setPages(n),
    });
  }

  function togglePage(n: number, shiftKey: boolean) {
    let next = new Set(selected);
    if (shiftKey && lastClick !== null) {
      const lo = Math.min(lastClick, n);
      const hi = Math.max(lastClick, n);
      const allSelected = Array.from({ length: hi - lo + 1 }, (_, k) => lo + k).every((p) => selected.has(p));
      for (let p = lo; p <= hi; p++) {
        if (allSelected) next.delete(p); else next.add(p);
      }
    } else {
      if (next.has(n)) next.delete(n); else next.add(n);
    }
    setLastClick(n);
    const sorted = Array.from(next).sort((a, b) => a - b);
    setRangesText(runsFromSortedPages(sorted).join(', ') || '');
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
            // ADR-0007: multi-file output -> single streamed zip;
            // single output downloads directly.
            if (r.outputs.length > 1) {
              zipFiles(r.outputs).then((zip) => downloadFile(zip, zip.name));
            } else if (r.outputs.length === 1) {
              downloadFile(r.outputs[0], r.outputs[0].name);
            }
          }
        },
      },
    );
  }

  return (
    <main>
      <header className="workbench" style={{ marginBottom: '0' }}>
        <h1>Split PDF</h1>
        <p>Click page numbers to select them; consecutive selections become ranges. Or type ranges directly.</p>
      </header>
      <div className="workbench" style={{ marginTop: '1.2rem' }}>
        <Dropzone accept="application/pdf" onFiles={(fs) => fs[0] && onLoad(fs[0])} multiple={false} />
        {file && (
          <FileList files={[file]} removable={false} onRemove={() => {}} />
        )}
        {pages > 0 && (
          <div className="panel">
            <h2>Pages</h2>
            <div className="row">
              <label>
                Source has <strong>{pages}</strong> pages. Click to select; shift-click for a range.
              </label>
              <div className="page-grid" role="group" aria-label="Select pages to split">
                {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`page-chip${selected.has(n) ? ' selected' : ''}`}
                    onClick={(e) => togglePage(n, e.shiftKey)}
                    aria-pressed={selected.has(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="row">
              <label>Ranges (editable)</label>
              <textarea
                value={rangesText}
                onChange={(e) => setRangesText(e.target.value)}
                rows={2}
                style={{ width: '100%', fontFamily: 'ui-monospace, monospace' }}
                placeholder="e.g. 1-3, 5, 8-10"
              />
            </div>
            <div className="row">
              <RememberToggle />
            </div>
          </div>
        )}

        <div className="actions">
          <button className="primary" disabled={!file || toolkit.running || spec.ranges.length === 0} onClick={onRun}>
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