import { NavLink, Route, Routes } from 'react-router-dom';
import { Hub } from './Hub.tsx';
import { WatermarkImageWorkbench } from './workbenches/WatermarkImage.tsx';
import { SplitPdfWorkbench } from './workbenches/SplitPdf.tsx';
import { MergePdfWorkbench } from './workbenches/MergePdf.tsx';
import { ImageToPdfWorkbench } from './workbenches/ImageToPdf.tsx';
import { WatermarkPdfWorkbench } from './workbenches/WatermarkPdf.tsx';
import { WatermarkDocxWorkbench } from './workbenches/WatermarkDocx.tsx';

const LINKS = [
  { to: '/', label: 'All tools' },
  { to: '/watermark-image', label: 'Image watermark' },
  { to: '/split-pdf', label: 'Split PDF' },
  { to: '/merge-pdf', label: 'Merge PDF' },
  { to: '/image-to-pdf', label: 'Image → PDF' },
  { to: '/watermark-pdf', label: 'PDF watermark' },
  { to: '/watermark-docx', label: 'docx watermark' },
];

export function App() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <span className="brand">
          offline<span className="accent">toolkit</span>
        </span>
        <nav>
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'}>
              {({ isActive }) => <span className={isActive ? 'active' : ''}>{l.label}</span>}
            </NavLink>
          ))}
        </nav>
        <span className="badge" title="Your files never leave this device.">
          100% offline
        </span>
      </header>
      <Routes>
        <Route path="/" element={<Hub />} />
        <Route path="/watermark-image" element={<WatermarkImageWorkbench />} />
        <Route path="/split-pdf" element={<SplitPdfWorkbench />} />
        <Route path="/merge-pdf" element={<MergePdfWorkbench />} />
        <Route path="/image-to-pdf" element={<ImageToPdfWorkbench />} />
        <Route path="/watermark-pdf" element={<WatermarkPdfWorkbench />} />
        <Route path="/watermark-docx" element={<WatermarkDocxWorkbench />} />
        <Route path="*" element={<Hub />} />
      </Routes>
    </div>
  );
}