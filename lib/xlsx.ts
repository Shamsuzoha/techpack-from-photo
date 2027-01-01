// A small .xlsx writer: styled cells, formulas, merged cells and pictures.
// It writes only what this app needs, which keeps a whole spreadsheet library
// out of the page. An .xlsx file is a zip of XML files; fflate makes the zip.
import { strToU8, zipSync } from 'fflate';

export const STYLES = ['plain', 'title', 'note', 'head', 'input', 'inputNumber', 'label', 'fixed', 'fixedNumber', 'section', 'money', 'moneyTotal', 'wrap'] as const;
export type Style = (typeof STYLES)[number];
export interface Cell { v?: string | number | null; f?: string; s?: Style }
export type CellValue = string | number | null | undefined | Cell;
export interface Picture { data: Uint8Array; type: 'png' | 'jpeg'; col: number; row: number; width: number; height: number; name: string }
export interface Sheet { name: string; cols: number[]; rows: CellValue[][]; merges?: string[]; heights?: Record<number, number>; pictures?: Picture[]; landscape?: boolean; onePage?: boolean }

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';

/** Text made safe for XML: the five special characters, and no control characters (they are not allowed at all). */
export const esc = (text: string) =>
  // eslint-disable-next-line no-control-regex
  text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 0 is A, 25 is Z, 26 is AA. */
export function colName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}
export const ref = (col: number, row: number) => `${colName(col)}${row + 1}`;

const STYLE_XML = `${XML}<styleSheet xmlns="${MAIN}">
<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts>
<fonts count="6">
<font><sz val="10"/><color rgb="FF1A1813"/><name val="Arial"/></font>
<font><b/><sz val="18"/><color rgb="FF161410"/><name val="Arial"/></font>
<font><sz val="10"/><color rgb="FF565044"/><name val="Arial"/></font>
<font><b/><sz val="10"/><color rgb="FF1A1813"/><name val="Arial"/></font>
<font><b/><sz val="12"/><color rgb="FF1A1813"/><name val="Arial"/></font>
<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFF6D6"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF161410"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFCFC6B2"/></left><right style="thin"><color rgb="FFCFC6B2"/></right><top style="thin"><color rgb="FFCFC6B2"/></top><bottom style="thin"><color rgb="FFCFC6B2"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${STYLES.length}">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="5" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="49" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="164" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function cellXml(value: CellValue, col: number, row: number): string {
  if (value === null || value === undefined || value === '') return '';
  const cell: Cell = typeof value === 'object' ? value : { v: value };
  const r = ref(col, row);
  const s = cell.s ? ` s="${STYLES.indexOf(cell.s)}"` : '';
  const v = cell.v;
  if (cell.f !== undefined) {
    const f = `<f>${esc(cell.f)}</f>`;
    if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${r}"${s}>${f}<v>${v}</v></c>`;
    return `<c r="${r}"${s} t="str">${f}<v>${esc(String(v ?? ''))}</v></c>`;
  }
  if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${r}"${s}><v>${v}</v></c>`;
  if (v === null || v === undefined || v === '' || typeof v === 'number') return s ? `<c r="${r}"${s}/>` : '';
  return `<c r="${r}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

function sheetXml(sheet: Sheet, drawing: boolean): string {
  const cols = sheet.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const rows = sheet.rows.map((row, r) => {
    const cells = row.map((value, c) => cellXml(value, c, r)).join('');
    const height = sheet.heights?.[r];
    if (!cells && !height) return '';
    return `<row r="${r + 1}"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells}</row>`;
  }).join('');
  const merges = sheet.merges?.length ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
  return `${XML}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`
    + `<sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
    + `${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rows}</sheetData>${merges}`
    + `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>`
    + `<pageSetup paperSize="9" orientation="${sheet.landscape === false ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="${sheet.onePage ? 1 : 0}"/>`
    + `${drawing ? '<drawing r:id="rId1"/>' : ''}</worksheet>`;
}

const EMU = 9525; // English Metric Units in one pixel

function drawingXml(pictures: Picture[]): string {
  const anchors = pictures.map((p, i) => {
    const cx = Math.round(p.width * EMU), cy = Math.round(p.height * EMU);
    return `<xdr:oneCellAnchor><xdr:from><xdr:col>${p.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${p.row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/>`
      + `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${i + 2}" name="${esc(p.name)}" descr="${esc(p.name)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>`
      + `<xdr:blipFill><a:blip r:embed="rId${i + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>`
      + `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
  }).join('');
  return `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}">${anchors}</xdr:wsDr>`;
}

const rels = (items: [string, string][]) =>
  `${XML}<Relationships xmlns="${PKG}/relationships">${items.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

/** Sheet names may not be longer than 31 characters or hold any of \ / ? * [ ] : */
const sheetName = (name: string) => name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);

export function workbook(sheets: Sheet[], meta: { title: string; creator: string; created: Date }): Uint8Array {
  // The list of content types must be the first file in the package, so its place is kept from the start.
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = { '[Content_Types].xml': new Uint8Array() };
  const put = (path: string, text: string) => { files[path] = strToU8(text); };
  const overrides: string[] = [];
  let media = 0;
  let drawings = 0;

  sheets.forEach((sheet, i) => {
    const pictures = sheet.pictures ?? [];
    put(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet, pictures.length > 0));
    overrides.push(`<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    if (!pictures.length) return;
    drawings++;
    put(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, rels([['drawing', `../drawings/drawing${drawings}.xml`]]));
    put(`xl/drawings/drawing${drawings}.xml`, drawingXml(pictures));
    overrides.push(`<Override PartName="/xl/drawings/drawing${drawings}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    const targets: [string, string][] = pictures.map((p) => {
      media++;
      const file = `image${media}.${p.type}`;
      files[`xl/media/${file}`] = [p.data, { level: 0 }]; // pictures are already compressed
      return ['image', `../media/${file}`];
    });
    put(`xl/drawings/_rels/drawing${drawings}.xml.rels`, rels(targets));
  });

  put('[Content_Types].xml', `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>`
    + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
    + `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${overrides.join('')}</Types>`);
  put('_rels/.rels', `${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="${PKG}/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  put('xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(sheetName(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
  put('xl/_rels/workbook.xml.rels', rels([...sheets.map((_, i): [string, string] => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml']]));
  put('xl/styles.xml', STYLE_XML);
  const when = meta.created.toISOString().replace(/\.\d+Z$/, 'Z');
  put('docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="${PKG}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(meta.title)}</dc:title><dc:creator>${esc(meta.creator)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${when}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${when}</dcterms:modified></cp:coreProperties>`);
  put('docProps/app.xml', `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>${esc(meta.creator)}</Application></Properties>`);
  return zipSync(files, { level: 6 });
}
