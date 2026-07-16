// React hook layer over lib/settings.ts (ADR-0010).
//
// Per-tool parameter persistence is OFF by default. Each workbench
// renders a "Remember my choices on this device" checkbox bound to
// useRememberToggle(); when checked, usePersistedParams(tool, ...)
// saves/loads a param shape (sanitised of file bytes and watermark
// content text per ADR-0010).

import { useCallback, useEffect, useState } from 'react';
import {
  getSettings,
  setEnabled,
  saveToolParams,
  loadToolParams,
} from './settings.ts';

// Reflects the global toggle; persists on flip. Renders the same
// value across every workbench because they share one storage key.
export function useRememberToggle() {
  const [enabled, setEnabledState] = useState<boolean>(() => getSettings().enabled);

  const toggle = useCallback((next: boolean) => {
    setEnabled(next);
    setEnabledState(next);
  }, []);

  return { enabled, toggle };
}

// Load a tool's saved param shape on mount, persist on change while
// enabled. Caller chooses what counts as "params" — see ADR-0010's
// "never persist" list (file bytes / output content / watermark text
// content are excluded by the caller, not in this hook).
export function usePersistedParams<T>(tool: string, initial: T): [T, (next: T) => void] {
  const [params, setParams] = useState<T>(() => {
    const stored = loadToolParams<T>(tool);
    return stored ?? initial;
  });

  // Reload when the global toggle is flipped on — the workbench should
  // immediately reflect any previously saved params.
  useEffect(() => {
    const stored = loadToolParams<T>(tool);
    if (stored) setParams(stored);
  }, [tool]);

  const persist = useCallback(
    (next: T) => {
      setParams(next);
      saveToolParams(tool, next as unknown as Record<string, unknown>);
    },
    [tool],
  );

  return [params, persist];
}