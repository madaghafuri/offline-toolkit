// MIME helpers — used to dispatch Watermark to the correct adapter (ADR-0006).
// No external deps; pure string handling.

export type TargetKind = 'image' | 'pdf' | 'docx' | 'unknown';

export function sniffTarget(mime: string): TargetKind {
  const m = mime.toLowerCase();
  if (m === 'application/pdf' || m.endsWith('+pdf')) return 'pdf';
  if (m.startsWith('image/')) return 'image';
  if (
    m === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    m === 'application/msword' ||
    m.endsWith('wordprocessingml.document')
  ) {
    return 'docx';
  }
  // Also accept '' or 'octet-stream' as unknown — caller can hint via filename.
  return 'unknown';
}

export function sniffByFilename(name: string): TargetKind {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx')) return 'docx';
  if (/\.(png|jpe?g|webp|gif|bmp)$/.test(lower)) return 'image';
  return 'unknown';
}

export function sniff(file: File): TargetKind {
  const byMime = sniffTarget(file.type);
  if (byMime !== 'unknown') return byMime;
  return sniffByFilename(file.name);
}