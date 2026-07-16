// Settings persistence (ADR-0010). Off by default; tool param shapes only.
// Never persisted: file bytes, output content, watermark *content text*.

const STORAGE_KEY = 'offline-toolkit:settings-v1';

export interface Settings {
  enabled: boolean;
  perTool: Record<string, unknown>;
}

const EMPTY: Settings = { enabled: false, perTool: {} };

function safeRead(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Settings;
    if (typeof parsed !== 'object' || !parsed || typeof parsed.enabled !== 'boolean') {
      return EMPTY;
    }
    return { enabled: parsed.enabled, perTool: parsed.perTool ?? {} };
  } catch {
    return EMPTY;
  }
}

function safeWrite(s: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // localStorage not available or full; silently no-op (ADR-0010).
  }
}

export function getSettings(): Settings {
  return safeRead();
}

export function setEnabled(enabled: boolean): void {
  const s = safeRead();
  s.enabled = enabled;
  safeWrite(s);
}

export function saveToolParams(tool: string, params: Record<string, unknown>): void {
  const s = safeRead();
  if (!s.enabled) return;
  s.perTool[tool] = params;
  safeWrite(s);
}

export function loadToolParams<T = unknown>(tool: string): T | null {
  const s = safeRead();
  if (!s.enabled) return null;
  return (s.perTool[tool] as T) ?? null;
}

export function clearAll(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}