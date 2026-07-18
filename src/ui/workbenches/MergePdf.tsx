import { useState, useCallback } from 'react';
import { Dropzone } from '../Dropzone.tsx';
import { FileList } from '../FileList.tsx';
import { RememberToggle } from '../RememberToggle.tsx';
import { useToolkitWorker } from '../../lib/useToolkitWorker.ts';
import { usePersistedParams } from '../../lib/useSettings.ts';
import { downloadFile } from '../../lib/format.ts';

export function MergePdfWorkbench() {
  const [files, setFiles] = useState<File[]>([]);
  const [output, setOutput] = useState<File | null>(null);
  const [outputName, setOutputName] = usePersistedParams<string>('merge-pdf', 'merged.pdf');

  const toolkit = useToolkitWorker();

  const onFiles = useCallback((fs: File[]) => {
    const pdfs = fs.filter((f) => f.type === 'application/pdf');
    setFiles((prev) => [...prev, ...pdfs]);
  }, []);

  const removeFile = useCallback((index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setOutput(null);
  }, []);

  const onRun = useCallback(() => {
    if (files.length < 2) return;
    toolkit.run(
      { kind: 'merge', input: files },
      {
        onDone: (r) => {
          if (r.kind === 'merge') {
            const named = new File([r.output], outputName || 'merged.pdf', { type: 'application/pdf' });
            setOutput(named);
            downloadFile(named, named.name);
          }
        },
      },
    );
  }, [files, toolkit, outputName]);

  return (
    <main>
      <header className="workbench" style={{ marginBottom: '0' }}>
        <h1>Merge PDF</h1>
        <p>Drag multiple PDFs to reorder them, then merge into a single file.</p>
      </header>
      <div className="workbench" style={{ marginTop: '1.2rem' }}>
        <Dropzone accept="application/pdf" onFiles={onFiles} multiple />
        {files.length > 0 && (
          <FileList
            files={files}
            removable
            onRemove={removeFile}
          />
        )}
        <div className="row">
          <label>Output filename</label>
          <input
            type="text"
            value={outputName}
            onChange={(e) => setOutputName(e.target.value || 'merged.pdf')}
            placeholder="merged.pdf"
            style={{ width: '100%' }}
          />
        </div>
        <div className="row">
          <RememberToggle />
        </div>
        <div className="actions">
          <button
            className="primary"
            disabled={files.length < 2 || toolkit.running}
            onClick={onRun}
          >
            {toolkit.running ? 'Merging…' : 'Merge PDFs'}
          </button>
          {toolkit.progress && <span className="result">{toolkit.progress.done}/{toolkit.progress.total} files</span>}
          {toolkit.error && <span className="error">Error: {toolkit.error}</span>}
        </div>
        {output && (
          <FileList files={[output]} removable={false} onRemove={() => {}} />
        )}
      </div>
    </main>
  );
}