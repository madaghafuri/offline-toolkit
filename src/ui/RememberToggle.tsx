import { useRememberToggle } from '../lib/useSettings.ts';

// Reusable "Remember my choices on this device" checkbox (ADR-0010).
// One global toggle shared across all workbenches; off by default.
// Persists only UI param shapes via usePersistedParams — never file
// bytes or watermark content text (caller's responsibility).
export function RememberToggle() {
  const { enabled, toggle } = useRememberToggle();

  return (
    <label style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center', color: 'var(--fg-dim)', fontSize: '0.88rem' }}>
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => toggle(e.target.checked)}
      />
      Remember my choices on this device
    </label>
  );
}