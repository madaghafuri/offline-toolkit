// Zip-streaming for multi-file outputs (ADR-0007).
//
// When a tool produces N files (e.g. PdfSplit with multiple ranges),
// ADR-0007 specifies delivering them as a single streamed zip via a
// `blob:` URL, not N separate downloads. Uses `fflate` — a tiny pure-
// JS zip encoder (no WASM, no CDN — ADR-0003/0005 compatible).
import { zipSync } from 'fflate';

export function zipFiles(files: File[]): Promise<File> {
  return new Promise((resolve, reject) => {
    const pending = files.map(async (f) => {
      const bytes = new Uint8Array(await f.arrayBuffer());
      return [f.name, bytes] as const;
    });
    Promise.all(pending).then((entries) => {
      try {
        const tree: Record<string, Uint8Array> = {};
        const seen = new Map<string, number>();
        for (const [name, bytes] of entries) {
          // De-duplicate names by suffixing _2, _3, ...
          let unique = name;
          if (seen.has(name)) {
            const n = seen.get(name)! + 1;
            seen.set(name, n);
            const dot = name.lastIndexOf('.');
            unique = dot > 0
              ? `${name.slice(0, dot)}_${n}${name.slice(dot)}`
              : `${name}_${n}`;
          } else {
            seen.set(name, 1);
          }
          tree[unique] = bytes;
        }
        const zipped = zipSync(tree);
        resolve(new File([zipped.buffer], 'offline-toolkit-output.zip', { type: 'application/zip' }));
      } catch (err) {
        reject(err);
      }
    }, reject);
  });
}