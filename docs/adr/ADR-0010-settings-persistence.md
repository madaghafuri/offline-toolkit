# ADR-0010 · Settings persistence: tool params only, opt-in, localStorage

Date: 2026-07-16
Status: Accepted
Tags: persistence, privacy, local-storage

## Context

No auth, no server (ADR-0002). Anything persisted lives in the user's
browser. We must balance convenience (reuse last watermark style, last
split ranges) with privacy-by-default for a privacy-messaging app.

## Decision

- **Persist tool parameter presets only.** Per-tool shape, e.g.
  `{ kind: 'text', fontFamily: 'Inter', opacity: 0.5, rotation: -45,
     position: {preset: 'center'}, tile: 'none' }` for the watermark
  tools; split ranges *pattern* (not the specific page count);
  image→PDF page spec.
- **Never persist:**
  - file bytes (input or output)
  - file names
  - watermark *content text* for text ink (the actual content string
    is sanitised out of the stored record; only the styling/sizing
    survives)
- **Off by default.** Each workbench has a "Remember my choices on
  this device" checkbox. Unchecked by default. When unchecked, no
  writes to localStorage.
- **Storage medium:** `localStorage`. Allowed under ADR-0003 CSP
  (`default-src 'none'` does not block Web Storage). Survives browser
  restart. Same-origin isolation is sufficient given static-only
  deploy (ADR-0002/0004).
- **Reset/clear:** Provide a "Clear remembered settings" affordance in
  the hub. Trivial given small surface.

## Consequences

- A user who closes the checkbox experiences a fully amnesiac app —
  the strongest privacy posture. A user who opts in gets convenience
  without leaking their document content.
- We document the toggle prominently because the entire app's value
  proposition (ADR-0002) is about *not tracking* — confidentiality
  extends to the settings artifact.
- Storing watermark *content text* could surprise users sensitive about
  emails/names that they put in watermarking text. Excluding it from
  persistence is defensive.
- Resistant to future scope creep: if a feature wants to persist more
  (e.g. signed-in user's history), it has to reconsider this ADR.