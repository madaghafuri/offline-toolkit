// FontRegistry — internal seam (ADR-0009).
//
// Maps an Ink's `fontFamily` name to the per-adapter font handle.
// pdf-lib's StandardFonts are built into every PDF viewer and embed
// zero bytes in the output (unlike a custom TTF, which pdf-lib does
// not subset and would bloat every output by ~300KB). The Canvas and
// docx adapters use the family name directly (browser font / VML).
//
// Future increment: bundle Inter as a TTF and embed it via
// doc.embedFont(ttfBytes) when the user explicitly picks Inter,
// accepting the output-size tradeoff. For v1 the StandardFont mapping
// covers the common families without Bundle/output bloat.

import { StandardFonts } from 'pdf-lib';
import type { PDFDocument } from 'pdf-lib';

// Maps common family names to pdf-lib StandardFonts. Lookups are
// case-insensitive. Unknown families fall back to HelveticaBold.
const FAMILY_TO_STANDARD: Record<string, StandardFonts> = {
  arial: StandardFonts.HelveticaBold,
  helvetica: StandardFonts.HelveticaBold,
  inter: StandardFonts.HelveticaBold,
  'sans-serif': StandardFonts.HelveticaBold,
  system: StandardFonts.HelveticaBold,
  'times new roman': StandardFonts.TimesRomanBold,
  times: StandardFonts.TimesRomanBold,
  serif: StandardFonts.TimesRomanBold,
  'courier new': StandardFonts.CourierBold,
  courier: StandardFonts.CourierBold,
  monospace: StandardFonts.CourierBold,
};

export function standardFontForFamily(fontFamily: string): StandardFonts {
  const key = fontFamily.trim().toLowerCase();
  return FAMILY_TO_STANDARD[key] ?? StandardFonts.HelveticaBold;
}

export async function embedFont(doc: PDFDocument, fontFamily: string, fontWeight: number): Promise<ReturnType<typeof doc.embedFont>> {
  let font = standardFontForFamily(fontFamily);
  // Normal weight prefers non-bold variants where the family maps to
  // a bold StandardFont; we don't have non-bold variants in the map
  // for Arial/Inter (HelveticaBold only), so keep it simple: use the
  // mapped font. pdf-lib's Helvetica regular is a separate enum.
  if (fontWeight < 600) {
    // De-bold to the regular variant for the common sans family.
    if (font === StandardFonts.HelveticaBold) font = StandardFonts.Helvetica;
    else if (font === StandardFonts.TimesRomanBold) font = StandardFonts.TimesRoman;
    else if (font === StandardFonts.CourierBold) font = StandardFonts.Courier;
  }
  return doc.embedFont(font);
}