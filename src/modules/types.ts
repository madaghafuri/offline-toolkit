// Shared types used across modules (ADR-0009 ink + specs/tool shapes).

export type RGB = { r: number; g: number; b: number };

export function hexToRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Invalid hex color: ${hex}`);
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export type TileMode = 'none' | 'diagonalRepeat' | 'gridRepeat';

export type Position =
  | { kind: 'absolute'; x: number; y: number }
  | {
      kind: 'preset';
      preset: 'center' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
    };

export type TextInk = {
  kind: 'text';
  content: string;
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
  color: RGB;
  opacity: number;
  rotation: number;
  position: Position;
  padding: number;
  tile: TileMode;
};

export type ImageInk = {
  kind: 'image';
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
  opacity: number;
  rotation: number;
  position: Position;
  scale: number;
  tile: TileMode;
};

export type Ink = TextInk | ImageInk;

export type SplitSpec = {
  ranges: string[];
};

export type PageSize = 'a4' | 'letter' | 'fit';

export type PageSpec = {
  page: PageSize;
  margin: number;
  orientation: 'portrait' | 'landscape' | 'auto';
};

export type Progress = { done: number; total: number };