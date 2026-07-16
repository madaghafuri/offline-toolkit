import { useCallback, useState } from 'react';

interface Props {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  hint?: string;
}

const MIMES_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

const FALLBACK_LABEL: Record<string, string> = {
  'application/pdf': 'PDF files',
  'image/*': 'Image files',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx files',
};

export function Dropzone({ accept, multiple, onFiles, hint }: Props) {
  const [dragOver, setDragOver] = useState(false);

  const handleFiles = useCallback(
    (list: FileList | null) => {
      if (!list) return;
      const files = Array.from(list);
      if (files.length) onFiles(files);
      setDragOver(false);
    },
    [onFiles],
  );

  const label = FALLBACK_LABEL[accept] ?? accept;

  return (
    <label
      className={`dropzone ${dragOver ? 'dragover' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        handleFiles(e.dataTransfer.files);
      }}
    >
      <input
        type="file"
        accept={accept + (MIMES_EXT[accept] ? `, ${MIMES_EXT[accept]}` : '')}
        multiple={multiple}
        onChange={(e) => handleFiles(e.target.files)}
      />
      <div>
        <div style={{ fontSize: '1.1rem', marginBottom: '0.4rem' }}>Drop {label} here</div>
        <div style={{ fontSize: '0.85rem' }}>
          {hint ?? 'or click to choose — files stay on your device.'}
        </div>
      </div>
    </label>
  );
}