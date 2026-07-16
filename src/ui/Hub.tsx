import { Link } from 'react-router-dom';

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

export function Hub() {
  return (
    <main>
      <div className="notice" style={{ marginBottom: '1.2rem' }}>
        <strong>Your files never leave this browser.</strong> All processing happens locally
        via WebAssembly / Canvas / pdf-lib. No server, no analytics, no upload.
      </div>
      <div className="hub-grid">
        {TOOLS.map((t) => (
          <Link to={t.to} className="hub-card" key={t.to}>
            <span className="icon">{t.icon}</span>
            <span className="title">{t.title}</span>
            <span className="desc">{t.desc}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}