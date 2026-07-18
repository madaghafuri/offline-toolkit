import { useCallback, useEffect, useRef, useState } from 'react';
import ToolkitWorker from '../workers/toolkit.worker.ts?worker';
import type { Ink, SplitSpec, PageSpec } from '../modules/types.ts';

type Progress = { done: number; total: number };

type Request =
  | { kind: 'split'; input: File; spec: SplitSpec }
  | { kind: 'merge'; input: File[] }
  | { kind: 'imageToPdf'; input: File[]; spec: PageSpec }
  | { kind: 'watermark'; input: File; ink: Ink };

type Result =
  | { kind: 'split'; outputs: File[] }
  | { kind: 'merge'; output: File }
  | { kind: 'imageToPdf'; output: File }
  | { kind: 'watermark'; output: File };

export interface ToolkitRunState {
  running: boolean;
  progress: Progress | null;
  result: Result | null;
  error: string | null;
}

export function useToolkitWorker() {
  const workerRef = useRef<Worker | null>(null);
  const idRef = useRef(1);
  const pendingRef = useRef<{
    id: number;
    cb: (r: Result) => void;
    err: (e: string) => void;
    progress: (p: Progress) => void;
  } | null>(null);
  // Separate slot for the page-count probe so it never collides with a
  // concurrent `run` (ADR-0005/0007: keep pdf-lib off the main thread).
  const probeRef = useRef<{ id: number; cb: (n: number) => void; err: (e: string) => void } | null>(null);

  const [state, setState] = useState<ToolkitRunState>({
    running: false,
    progress: null,
    result: null,
    error: null,
  });

  useEffect(() => {
    workerRef.current = new ToolkitWorker();
    workerRef.current.onmessage = (e: MessageEvent) => {
      const data = e.data;

      // Page-count probe path (separate from `run`).
      if (data.ok && data.kind === 'pdfPageCount') {
        const probe = probeRef.current;
        if (probe && data.id === probe.id) {
          probe.cb(data.pageCount);
          probeRef.current = null;
        }
        return;
      }
      if (!data.ok && probeRef.current && data.id === probeRef.current.id) {
        probeRef.current.err(data.error);
        probeRef.current = null;
        return;
      }

      const pending = pendingRef.current;
      if (!pending || data.id !== pending.id) return;

      if (data.ok && data.kind === 'progress') {
        pending.progress(data.p);
        return;
      }
      if (data.ok) {
        let result: Result;
        if (data.kind === 'split') result = { kind: 'split', outputs: data.outputs };
        else if (data.kind === 'merge') result = { kind: 'merge', output: data.outputs };
        else if (data.kind === 'imageToPdf') result = { kind: 'imageToPdf', output: data.output };
        else result = { kind: 'watermark', output: data.output };
        setState({ running: false, progress: null, result, error: null });
        pending.cb(result);
        pendingRef.current = null;
      } else {
        setState({ running: false, progress: null, result: null, error: data.error });
        pending.err(data.error);
        pendingRef.current = null;
      }
    };
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const run = useCallback(
    (
      request: Request,
      handlers: {
        onDone: (r: Result) => void;
        onProgress?: (p: Progress) => void;
        onError?: (e: string) => void;
      },
    ) => {
      if (!workerRef.current) return;
      if (pendingRef.current) {
        const e = 'busy';
        handlers.onError?.(e);
        setState({ running: false, progress: null, result: null, error: e });
        return;
      }
      const id = idRef.current++;
      pendingRef.current = {
        id,
        cb: handlers.onDone,
        err: handlers.onError ?? (() => {}),
        progress: handlers.onProgress ?? (() => {}),
      };
      setState({ running: true, progress: null, result: null, error: null });
      const port = workerRef.current as unknown as Worker & { postMessage(m: unknown): void };
      port?.postMessage({ id, ...request });
    },
    [],
  );

  const reset = useCallback(() => {
    setState({ running: false, progress: null, result: null, error: null });
  }, []);

  // One-shot page-count probe (routed through the worker so pdf-lib
  // stays off the main thread — ADR-0005/0007 review gap).
  const pdfPageCount = useCallback(
    (input: File, handlers: { onDone: (n: number) => void; onError?: (e: string) => void }) => {
      if (!workerRef.current) return;
      const id = idRef.current++;
      probeRef.current = { id, cb: handlers.onDone, err: handlers.onError ?? (() => {}) };
      const port = workerRef.current as unknown as Worker & { postMessage(m: unknown): void };
      port?.postMessage({ id, kind: 'pdfPageCount', input });
    },
    [],
  );

  return { ...state, run, reset, pdfPageCount };
}