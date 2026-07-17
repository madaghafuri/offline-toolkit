// Zip for multi-file outputs (ADR-0007).
//
// When a tool produces N files (e.g. PdfSplit with multiple ranges),
// ADR-0007 specifies delivering them as a single streamed zip via a
// `blob:` URL, not N separate downloads. Uses `fflate` — a tiny pure-
// JS zip encoder (no WASM, no CDN — ADR-0003/0005 compatible).
//
// Uses fflate's async `zip` (not `zipSync`) so the zip is produced in
// a worker-like async context; the API still buffers into a single
// Uint8Array returned at completion (fflate doesn't support true
// streaming to a stream target, but the async path avoids blocking the
// main thread and yields control between entries). A future increment
// could use a streaming zip writer (e.g. `_zip` with a central-directory
// approach) to avoid holding the full output in memory.
import { zip } from 'fflate';
import { bytesToArrayBuffer } from './bytes.ts';

export function zipFiles(files: File[]): Promise<File> {
  return new Promise((resolve, reject) => {
    // Read all entries first (they're already in memory from the worker
    // postMessage, so no additional IO here).
    const pending = files.map(async (f) => {
      const bytes = new Uint8Array(await f.arrayBuffer());
      return [f.name, bytes] as const;
    });
    Promise.all(pending).then((entries) => {
      const tree: Record<string, Uint8Array> = {};
      const seen = new Map<string, number>();
      for (const [name, bytes] of entries) {
        let unique = name;
        if (seen.has(name)) {
          const n = (seen.get(name) ?? 1) + 1;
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
      zip(tree, { level: 5 }, (err, zipped) => {
        if (err) return reject(err);
        resolve(
          new File([bytesToArrayBuffer(zipped)], 'offline-toolkit-output.zip', {
            type: 'application/zip',
          }),
        );
      });
    }, reject);
  });
}