import { Link } from 'react-router-dom';
import { clearAll, getSettings } from '../lib/settings.ts';

// "Clear remembered settings" affordance (ADR-0010). Only shown when
// the user has previously opted in, so the hub stays quiet by default.
function ClearSettingsButton() {
  const enabled = getSettings().enabled;
  if (!enabled) return null;
  return (
    <button
      className="danger"
      type="button"
      onClick={() => {
        clearAll();
        window.location.reload();
      }}
      style={{ marginTop: '1.2rem' }}
    >
      Clear remembered settings
    </button>
  );
}

interface Tool {
  to: string;
  icon: string;
  title: string;
  desc: string;
}

const TOOLS: Tool[] = [
  {
    to: '/watermark-image',
    icon: '🖼️',
    title: 'Watermark image',
    desc: 'Stamp text or an image onto PNG / JPEG / WEBP.',
  },
  {
    to: '/split-pdf',
    icon: '✂️',
    title: 'Split PDF',
    desc: 'Slice a PDF into separate files by page ranges.',
  },
  {
    to: '/merge-pdf',
    icon: '📑',
    title: 'Merge PDF',
    desc: 'Combine multiple PDFs into one, reorder pages.',
  },
  {
    to: '/image-to-pdf',
    icon: '📄',
    title: 'Image → PDF',
    desc: 'Combine multiple images into a single PDF, one per page.',
  },
  {
    to: '/watermark-pdf',
    icon: '🛡️',
    title: 'Watermark PDF',
    desc: 'Overlay text or an image onto every page of a PDF.',
  },
  {
    to: '/watermark-docx',
    icon: '📝',
    title: 'Watermark .docx',
    desc: 'Inject a text watermark into a Word document header.',
  },
];

// Hero headline + sub-headline. Privacy copy corrected per ADR-0012 A4
// (no false 'via WebAssembly' claim; v1 ships zero WASM per ADR-0005).
export function Hub() {
  return (
    <main>
      <section className="hero" aria-labelledby="hero-title">
        <div>
          <h1 id="hero-title">
            Your documents. <span className="accent">Processed locally.</span>
          </h1>
          <p>
            Watermark, split, and convert images &amp; PDFs in your browser with
            Canvas + pdf-lib. No server, no analytics, no upload — your files
            never leave this device.
          </p>
        </div>
        {/* Decorative animated SVG illustration (ADR-0012 A5 / B7).
            Inline so no asset is bundled; aria-hidden because the
            headline carries the meaning for screen readers. */}
        <div className="hero-illustration" aria-hidden="true">
          <svg
            className="hero-svg"
            viewBox="0 0 320 96"
            role="img"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Left document */}
            <g className="file">
              <path d="M8 12 h28 l10 10 v54 a4 4 0 0 1 -4 4 h-34 a4 4 0 0 1 -4 -4 v-60 a4 4 0 0 1 4 -4 z" />
              <path d="M36 12 v10 h10" className="file-fold" />
              <line x1="14" y1="38" x2="40" y2="38" />
              <line x1="14" y1="48" x2="40" y2="48" />
              <line x1="14" y1="58" x2="32" y2="58" />
            </g>
            {/* Connector → padlock */}
            <line className="connector" x1="58" y1="48" x2="128" y2="48" />
            {/* Padlock (breathes via CSS keyframe, reduced-motion aware) */}
            <g className="padlock">
              <path
                className="padlock-shackle"
                d="M132 50 v-6 a20 20 0 0 1 40 0 v6"
              />
              <rect
                className="padlock-body"
                x="124"
                y="50"
                width="56"
                height="36"
                rx="4"
              />
              <circle className="padlock-keyhole" cx="152" cy="66" r="3.5" />
            </g>
            {/* Connector → right document */}
            <line className="connector" x1="190" y1="48" x2="260" y2="48" />
            {/* Right document (mirror) */}
            <g className="file">
              <path d="M262 12 h28 l10 10 v54 a4 4 0 0 1 -4 4 h-34 a4 4 0 0 1 -4 -4 v-60 a4 4 0 0 1 4 -4 z" />
              <path d="M290 12 v10 h10" className="file-fold" />
              <line x1="268" y1="38" x2="294" y2="38" />
              <line x1="268" y1="48" x2="294" y2="48" />
              <line x1="268" y1="58" x2="286" y2="58" />
            </g>
          </svg>
        </div>
      </section>

      <div className="hub-grid">
        {TOOLS.map((t) => (
          <Link to={t.to} className="hub-card" key={t.to}>
            <span className="icon">{t.icon}</span>
            <span className="title">{t.title}</span>
            <span className="desc">{t.desc}</span>
          </Link>
        ))}
      </div>

      <ClearSettingsButton />
    </main>
  );
}