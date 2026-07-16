import { formatBytes } from '../lib/format.ts';

interface Props {
  files: File[];
  onRemove: (index: number) => void;
  removable?: boolean;
}

export function FileList({ files, onRemove, removable = true }: Props) {
  if (!files.length) return null;
  return (
    <div className="filelist">
      {files.map((f, i) => (
        <div className="row" key={`${f.name}-${i}`}>
          <span className="name">{f.name}</span>
          <span className="size">{formatBytes(f.size)}</span>
          {removable && (
            <button
              className="rm"
              type="button"
              aria-label="Remove"
              onClick={() => onRemove(i)}
              title="Remove"
            >
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  );
}