# ADR-0012 · Hub hero + system-following light/dark theme

Date: 2026-07-16
Status: Accepted
Tags: ux, theme, css-only

## Context

The Hub (`src/ui/Hub.tsx`) currently opens with a one-line `.notice`
privacy reminder followed by the tool cards. The user requested a hero
section "to make it look nice", plus a light-mode theme defaulting to
the system theme. Both are additions layered on ADRs 0001–0011; neither
requires revising any prior decision.

## Decisions

### 12a · Hero (Addition to ADR-0008 UX surface)

- **Shape:** headline + sub-headline + inline animated SVG illustration
  to the right (or below on narrow viewports). No CTA button; users
  arrive at the hub to browse the cards already.
- **Placement:** Hub-only (`/`, the All Tools page). Workbenches keep
  their existing focused headers. Layout change localized to `Hub.tsx`.
- **Notice dedupe:** the existing `.notice` privacy reminder is removed
  from the Hub. The hero's sub-headline becomes the single source of
  the privacy promise (Collinesque deduplication; the `.notice` CSS
  class stays for other surfaces).
- **Copy accuracy:** the prior notice claimed "via WebAssembly" — factually
  wrong per ADR-0005 (v1 has zero WASM; pdf-lib is pure JS, Canvas is
  platform). The hero sub-headline says "Canvas + pdf-lib, in your
  browser" instead. If a future increment adds WASM (e.g. mupdf-wasm for
  PDF compress per ADR-0005 deferred alternatives), the copy is updated
  then — never ship a present-tense claim about a present-tense feature
  that doesn't match reality.
- **Illustration:** a horizontal strip of three inline SVG glyphs —
  document → padlock → document — connected by a thin dashed line.
  The padlock gently "breathes" (opacity pulses 100% ↔ 70% over ~4s
  ease-in-out infinite). Total animation footprint: one CSS keyframe.
  The animation is gated by
  `@media (prefers-reduced-motion: no-preference)` so
  reduced-motion users see the static frames. All SVG strokes use
  `currentColor`, `--accent`, and `--fg-dim` so the illustration
  inherits the active theme automatically.
- **A11y:** the SVG is decorative; `aria-hidden="true"` and no role;
  the headline carries the meaning for screen readers.

### 12b · Light/dark theme (Addition to ADR-0003 privacy / ADR-0004 stack)

- **Mechanism:** **CSS-only.** A second `@media (prefers-color-scheme:
  light)` block overrides the `:root` CSS variables. No JS, no React
  state, no `data-theme` attribute, no topbar toggle, no service-worker
  involvement.
- **Default:** the user's OS preference (`prefers-color-scheme`) wins.
  Users who want to flip the app's theme flip their OS; the app never
  overrides their system preference.
- **Persistence:** none. Taboo: nothing is written to localStorage.
  B1's CSS-only decision means there is nothing to persist; this neatly
  sidesteps the ADR-0010 tension (which is opt-in and off-by-default
  for tool params) without weakening that ADR.
- **FOUC:** impossible. The browser matches `prefers-color-scheme` and
  applies the matching `:root` variables before first paint. No
  pre-hydration inline script is needed, and no flash of wrong theme
  can occur.
- **Palette (locked per B5):**
  ```
  Light (soft paper):
    --bg:           #f6f5f1
    --bg-elev:      #ffffff
    --bg-elev-2:    #ecebe6
    --fg:           #18222f
    --fg-dim:       #5a6677
    --accent:       #0e6dd1
    --accent-warm:  #b45309
    --danger:       #b91c1c
    --border:       #d6d3cb
  ```
  Dark (as shipped in ADR-0004): unchanged.
- **Hardcoded hex literals:** the previous `index.css` contained hex
  literals outside `:root` (button hover `#243456`, primary text
  `#06223a`, primary hover `#a3dcfd`). These are replaced by semantic
  variables `--button-hover`, `--button-primary-text`,
  `--button-primary-hover`, defined in both `:root` (dark) and the
  light `@media` block. After this change, `index.css` contains zero
  hex colour literals outside `:root` — every colour flows through a
  variable, so theme swaps are complete by construction rather than
  by discipline.
- **Illustration in light mode:** the padlock uses an opacity pulse,
  not a glow filter (B7). One code path for both themes; no
  theme-specific CSS for the hero illustration.

## Consequences

- **ADR-0002/0003 compatibility:** the hero+theme changes ship zero
  additional JS, zero new network calls, zero new localStorage writes,
  and zero new dependencies. The strict CSP in ADR-0003 is unaffected:
  CSS variables and inline `<style>` (if any) are covered by
  `style-src 'self' 'unsafe-inline'`, the existing allowance.
- **ADR-0005 unaffected:** no wasm, no new engine.
- **ADR-0011 unaffected:** no new module seams; the hero and theme are
  pure UI/Vendored CSS, not deep modules. No new tests required; the
  existing test suite remains green.
- **Future flexibility:** if user testing later shows people want a
  manual override, the CSS-only `:root` swap can be promoted to a
  `data-theme="auto|dark|light"` plus inline pre-paint script in a
  follow-up ADR — the variable plumbing introduced here will not need
  to change.
- **Reduced-motion users:** get a coherent static hero in both themes.
- **No-toggle is the privacy-friendly default:** a theme toggle would
  persist a user choice in storage; CSS-only means the privacy segment
  of ADR-0002/0010 extends to "we persist nothing for theme either".