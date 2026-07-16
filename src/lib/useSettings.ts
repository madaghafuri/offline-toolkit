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

const SETTINGS_EVENT = 'offline-toolkit:settings-changed';

// Reflects the global toggle; persists on flip. Renders the same
// value across every workbench because they share one storage key.
export function useRememberToggle() {
  const [enabled, setEnabledState] = useState<boolean>(() => getSettings().enabled);

  // Cross-component sync: when one workbench flips the global toggle,
  // every other mounted useRememberToggle + usePersistedParams sees it.
  useEffect(() => {
    const handler = () => setEnabledState(getSettings().enabled);
    window.addEventListener(SETTINGS_EVENT, handler);
    return () => window.removeEventListener(SETTINGS_EVENT, handler);
  }, []);

  const toggle = useCallback((next: boolean) => {
    setEnabled(next);
    setEnabledState(next);
    window.dispatchEvent(new Event(SETTINGS_EVENT));
  }, []);

  return { enabled, toggle };
}

// Load a tool's saved param shape on mount, persist on change while
// enabled. Caller chooses what counts as "params" — see ADR-0010's
// "never persist" list (file bytes / output content / watermark text
// content are excluded by the caller, not in this hook). When the
// global toggle is flipped on, the hook re-reads any previously saved
// params so the workbench reflects them immediately.
export function usePersistedParams<T>(tool: string, initial: T): [T, (next: T) => void] {
  const [params, setParams] = useState<T>(() => {
    const stored = loadToolParams<T>(tool);
    return stored ?? initial;
  });

  // Reload when the global toggle is flipped on (either in this
  // workbench or another mounted one) — restores previously saved
  // params so the workbench reflects them without a remount.
  useEffect(() => {
    const handler = () => {
      if (getSettings().enabled) {
        const stored = loadToolParams<T>(tool);
        if (stored) setParams(stored);
      }
    };
    window.addEventListener(SETTINGS_EVENT, handler);
    return () => window.removeEventListener(SETTINGS_EVENT, handler);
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