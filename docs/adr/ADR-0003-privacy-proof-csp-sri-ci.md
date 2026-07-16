# ADR-0003 · Privacy-proof: strict CSP + bundled deps + SRI + CI guard

Date: 2026-07-16
Status: Accepted
Tags: privacy, security, build

## Context

ADR-0002 makes the no-egress promise. Users (and we) need a way to
*verify* it, not just trust it. The risk is twofold: an accidental
runtime request (analytics, telemetry, a library phoning home) or a
compromised dependency silently attempting egress.

## Decision

Layered enforcement:

1. **Strict Content-Security-Policy**, shipped as a `<meta>` tag in
   `index.html` (works on any static host, no server header needed):

   ```
   default-src 'none';
   script-src  'self';
   worker-src  'self';
   style-src   'self' 'unsafe-inline';
   img-src     'self' blob: data:;
   font-src    'self';
   connect-src 'none';
   manifest-src 'self';
   ```

   `connect-src 'none'` is the load-bearing directive — the browser
   itself blocks any runtime network egress of user data.

2. **Bundled dependencies.** No CDN at runtime. Every library is
   vendored into the build. (Drives Q5.)

3. **Subresource Integrity (SRI)** on any subresource the build emits.

4. **CI guard** — a build-time test that fails if any produced artifact
   references an external `http(s)://` URL. Implemented as a regex
   scan over built JS/HTML; runs in CI before deploy.

## Consequences

- A library that quietly tries to phone home is blocked at two layers:
  by CSP at runtime, by the CI guard before it ever ships.
- `style-src 'unsafe-inline'` is required for many component libraries'
  scoped styles; trade-off documented here. If we pick a CSS-in-JS
  runtime that injects via `<style>`, this stands; if we go with
  zero-runtime CSS (vanilla-extract, plain CSS modules), we can tighten
  to `style-src 'self'`.
- `connect-src 'none'` rules out any future feature that needs
  network access. If we ever add an optional cloud sync (we won't, per
  ADR-0002 scope), CSP would have to relax — by design makes that a
  deliberate decision, not a drift.
- WASM instantiation needs `script-src 'self'` (covered) and an
  equivalent `wasm-unsafe-eval` if any lib uses `eval`-style wasm —
  Checked per library in Q5.