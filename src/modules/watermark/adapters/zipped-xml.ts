import PizZip from 'pizzip';
import type { Ink, TextInk } from '../../types.ts';
import { validateInk } from '../ink.ts';
import { MalformedInkError } from '../../errors.ts';
import { hexToRgb } from '../../types.ts';
import type { StorageSink } from '../../../lib/storage-sink.ts';
import { MemorySink } from '../../../lib/storage-sink.ts';

export interface DocxWatermarkOptions {
  sink?: StorageSink;
}

// docx Watermark Adapter (ADR-0005c).
//
// A .docx is a ZIP of XML parts. To place a watermark we:
//   1. inject a new header part `word/headerN.xml` containing a VML
//      shape with the watermark text,
//   2. add a relationship in `word/_rels/document.xml.rels`,
//   3. add a content-type override in `[Content_Types].xml`,
//   4. add a <w:headerReference> in every sectPr inside document.xml.
//
// This matches Word's own "Insert Watermark" structure. We only
// implement text ink for v1 (ADR-0001 Office scope: docx only, text-only
// is acceptable because image watermark on docx is a deferred story).
//
// Image ink on docx raises a typed error so callers get a clear signal.

const NS = {
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  ct: 'http://schemas.openxmlformats.org/package/2006/content-types',
  v: 'urn:schemas-microsoft-com:vml',
  o: 'urn:schemas-microsoft-com:office:office',
};

const CONTENT_TYPES = '[Content_Types].xml';
const DOC = 'word/document.xml';
const RELS = 'word/_rels/document.xml.rels';

export async function watermarkDocx(
  input: File,
  ink: Ink,
  opts: DocxWatermarkOptions = {},
): Promise<File> {
  validateInk(ink);
  const sink = opts.sink ?? new MemorySink();

  const rawBytes = await sink.readAll(input);
  const buf = rawBytes as unknown as ArrayBuffer;
  let zip: PizZip;
  try {
    zip = new PizZip(buf);
  } catch (_e) {
    throw new MalformedInkError(`${input.name} is not a valid docx (corrupt zip)`);
  }
  if (!zip.file(DOC)) {
    throw new MalformedInkError(`${input.name} is not a valid docx (missing word/document.xml)`);
  }

  // 1. Determine next header id.
  let headerIdx = 1;
  while (zip.file(`word/header${headerIdx}.xml`)) headerIdx++;
  const headerName = `word/header${headerIdx}.xml`;
  const rId = pickRid(zip);

  let headerXml: string;
  if (ink.kind === 'text') {
    const hex = rgbToHex(ink.color.r, ink.color.g, ink.color.b);
    const opacityPct = Math.round(Math.max(0, Math.min(1, ink.opacity)) * 100);
    headerXml = buildTextHeaderXml(ink, hex, opacityPct);
  } else {
    // Image ink on docx (ADR-0009): embed the image as a media part
    // and reference it from the header VML shape via <v:imagedata>.
    const ext = ink.mimeType === 'image/jpeg' ? 'jpeg' : 'png';
    let mediaIdx = 1;
    while (zip.file(`word/media/image${mediaIdx}.${ext}`)) mediaIdx++;
    const mediaName = `word/media/image${mediaIdx}.${ext}`;
    zip.file(mediaName, ink.bytes);

    // Relationship from the header to the image media part.
    const imgRelType = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
    const imgRid = `rId${parseInt(rId.replace(/^rId/, ''), 10) + 1}`;
    const opacityPct = Math.round(Math.max(0, Math.min(1, ink.opacity)) * 100);
    headerXml = buildImageHeaderXml(imgRid, ext, opacityPct, ink.rotation, ink.scale);

    // Add the image relationship to document.xml.rels.
    const relsFile2 = zip.file(RELS);
    const relsXml2 = relsFile2 ? relsFile2.asText() : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${NS.r}"></Relationships>`;
    const imgRel = `<Relationship Id="${imgRid}" Type="${imgRelType}" Target="media/image${mediaIdx}.${ext}"/>`;
    const updatedRels2 = relsXml2.replace('</Relationships>', `${imgRel}</Relationships>`);
    zip.file(RELS, updatedRels2);

    // Add content-type override for the image extension if missing.
    const ctFile2 = zip.file(CONTENT_TYPES);
    const ctXml2 = ctFile2 ? ctFile2.asText() : '';
    if (ctXml2 && !ctXml2.includes(`Extension="${ext}"`)) {
      const ct = ext === 'png' ? 'image/png' : 'image/jpeg';
      const def = `<Default Extension="${ext}" ContentType="${ct}"/>`;
      zip.file(CONTENT_TYPES, ctXml2.replace('</Types>', `${def}</Types>`));
    }
  }
  zip.file(headerName, headerXml);

  // 2. Wire relationship in document.xml.rels (header reference).
  const relsFile = zip.file(RELS);
  const relsXml = relsFile ? relsFile.asText() : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${NS.r}"></Relationships>`;
  const updatedRels = addRel(relsXml, rId, headerName);
  zip.file(RELS, updatedRels);

  // 3. Add content-type override for the header part.
  const ctFile = zip.file(CONTENT_TYPES);
  const ctXml = ctFile ? ctFile.asText() : '';
  if (!ctXml) throw new MalformedInkError(`${input.name} missing [Content_Types].xml`);
  const updatedCt = addContentTypeOverride(ctXml, `/word/header${headerIdx}.xml`);
  zip.file(CONTENT_TYPES, updatedCt);

  // 4. Inject <w:headerReference> in every sectPr inside document.xml.
  const docFile = zip.file(DOC);
  if (!docFile) throw new MalformedInkError(`${input.name} missing ${DOC} (already checked)`);
  const docXml = docFile.asText();
  const updatedDoc = injectHeaderReferences(docXml, rId);
  zip.file(DOC, updatedDoc);

  const out = zip.generate({ type: 'uint8array', compression: 'DEFLATE' });
  const basename = input.name.replace(/\.docx$/i, '');
  return sink.writeAll(
    out as Uint8Array,
    `${basename}_watermarked.docx`,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  );
}

function pickRid(zip: PizZip): string {
  const relsText = zip.file(RELS)?.asText() ?? '';
  let n = 1;
  const re = /Id="rId(\d+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(relsText))) {
    n = Math.max(n, parseInt(m[1], 10) + 1);
  }
  return `rId${n}`;
}

const REL_OXML_HEADER_TYPE =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/header';

function addRel(relsXml: string, rId: string, _headerPath: string): string {
  const targetName = `header${rId.replace(/^rId/, '')}.xml`;
  const safeRel = `<Relationship Id="${rId}" Type="${REL_OXML_HEADER_TYPE}" Target="${targetName}"/>`;
  return relsXml.replace('</Relationships>', `${safeRel}</Relationships>`);
}

function addContentTypeOverride(ctXml: string, partName: string): string {
  if (ctXml.includes(`PartName="${partName}"`)) return ctXml;
  const override = `<Override PartName="${partName}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`;
  return ctXml.replace('</Types>', `${override}</Types>`);
}

function injectHeaderReferences(docXml: string, rId: string): string {
  const ref = `<w:headerReference w:type="default" r:id="${rId}"/>`;
  if (!docXml.includes('<w:sectPr')) {
    // No sectPr — bail with a minimal wrapped paragraph.
    return docXml.replace('</w:body>', `<w:sectPr>${ref}</w:sectPr></w:body>`);
  }
  // Inject at the start of each <w:sectPr>. Use a regex loop.
  return docXml.replace(/<w:sectPr([^>]*)>/g, (_full, attrs) => {
    if (attrs.includes('w:headerReference')) return _full;
    return `<w:sectPr${attrs}>${ref}`;
  });
}

const HEADER_XML_TEMPLATE = (text: string, hex: string, opacityPct: number, rotation: number, fontFamily: string) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="${NS.w}" xmlns:r="${NS.r}" xmlns:v="${NS.v}" xmlns:o="${NS.o}"><w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr><w:r xmlns:w="${NS.w}"><w:rPr><w:noProof/></w:rPr><w:pict><v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@8,21600e"><v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 3"/><v:f eqn="sum 21600 0 #1"/><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 3"/><v:f eqn="sum 21600 0 #1"/><v:f eqn="sum #1 0 10800"/><v:f eqn="prod #1 2 3"/><v:f eqn="sum 21600 0 #5"/><v:f eqn="sum #1 0 10800"/><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 3"/></v:formulas><v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="custom" o:rect="m@4@0l@6@0l@6@2l@4@2e"/><v:textpath style="font-family:&quot;${escapeXml(fontFamily)}&quot;;font-size:1pt" on="t" fitshape="t"/></v:shapetype><v:shape id="PowerPlusWaterMarkObject${Date.now()}" o:spid="_x0000_s2049" type="#_x0000_t75" fillcolor="#${hex}" stroked="f" style="position:absolute;margin-left:0;margin-top:0;width:480pt;height:120pt;rotation:${rotation};opacity:${opacityPct}%;z-index:-251654144;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin"><v:textpath style="font-family:&quot;${escapeXml(fontFamily)}&quot;;font-size:1pt" string="${escapeXml(text)}"/></v:shape></w:pict></w:r></w:p></w:hdr>`;

function buildTextHeaderXml(ink: TextInk, hex: string, opacityPct: number): string {
  return HEADER_XML_TEMPLATE(ink.content, hex, opacityPct, -ink.rotation, ink.fontFamily);
}

// Image-ink header (ADR-0009): a VML shape with <v:imagedata>
// referencing the embedded image media part via the relationship id.
function buildImageHeaderXml(imgRid: string, _ext: string, opacityPct: number, rotation: number, scale: number): string {
  const widthPt = Math.round(200 * scale);
  const heightPt = Math.round(200 * scale);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="${NS.w}" xmlns:r="${NS.r}" xmlns:v="${NS.v}" xmlns:o="${NS.o}"><w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr><w:r><w:rPr><w:noProof/></w:rPr><w:pict><v:shape id="PowerPlusWaterMarkObject${Date.now()}" o:spid="_x0000_s2050" type="#_x0000_t75" stroked="f" style="position:absolute;margin-left:0;margin-top:0;width:${widthPt}pt;height:${heightPt}pt;rotation:${-rotation};opacity:${opacityPct}%;z-index:-251654144;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin"><v:imagedata r:id="${imgRid}" o:title="watermark"/></v:shape></w:pict></w:r></w:p></w:hdr>`;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function rgbToHex(r: number, g: number, b: number): string {
  return [r, g, b]
    .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'))
    .join('');
}

export { hexToRgb };