// The tech pack as a spreadsheet, laid out like the template on clothingbangladesh.com:
// yellow cells are the buyer's, and the size columns and the sample check work themselves out.
import { fabricLine, mainFabricRow, totalPieces } from './build';
import { costing } from './costing';
import type { Rates } from './landed';
import { destinationName, niceDate } from './landed';
import { sizeValue } from './presets';
import { letter } from './sketch';
import type { TechPack } from './types';
import { GENDER_NAMES, PLACEMENT_NAMES } from './types';
import { show } from './units';
import type { Cell, CellValue, Picture, Sheet } from './xlsx';
import { colName, workbook } from './xlsx';

import { SITE_NAME } from './site';

const head = (...names: string[]): Cell[] => names.map((v) => ({ v, s: 'head' }));
const input = (v: string | number | null | undefined): Cell => (typeof v === 'number' ? { v, s: 'inputNumber' } : { v: v ?? '', s: 'input' });
/** A cell for a number. It keeps a number format even when empty, so that what is typed there later still adds up. */
const number = (v: number | null | undefined): Cell => ({ v: typeof v === 'number' && Number.isFinite(v) ? v : null, s: 'inputNumber' });
const label = (v: string): Cell => ({ v, s: 'label' });
const title = (text: string, noteText: string, span: number): { rows: CellValue[][]; merges: string[]; heights: Record<number, number> } => ({
  rows: [[{ v: text, s: 'title' }], [{ v: noteText, s: 'note' }], []],
  merges: [`A2:${colName(span - 1)}2`],
  heights: { 0: 28, 1: 30 },
});

export interface ExportPictures { drawing?: { data: Uint8Array; width: number; height: number }; photo?: { data: Uint8Array; width: number; height: number } }

export function packWorkbook(pack: TechPack, rates: Rates, pictures: ExportPictures = {}, url = '', today = new Date()): Uint8Array {
  const cost = costing(pack, rates);
  const unit = pack.unit;
  const unitName = unit === 'cm' ? 'centimetres' : 'inches';
  const sheets: Sheet[] = [];
  const sizes = pack.sizes;

  // ---- Style
  {
    const t = title('Tech pack: style', `Made with ${SITE_NAME}${url ? ` (${url})` : ''}. Yellow cells are yours to change. Check every line before you send it to a factory.`, 6);
    const rows: CellValue[][] = [
      ...t.rows,
      [label('Style name'), input(pack.style.name)],
      [label('Style number'), input(pack.style.number)],
      [label('Brand'), input(pack.style.brand)],
      [label('Version and date'), input(pack.style.version)],
      [label('Garment'), input(pack.style.garment)],
      [label('Main fabric'), input(fabricLine(pack.fabric))],
      [label('Fit'), input(`${GENDER_NAMES[pack.gender]}, ${pack.fit}`)],
      [label('Destination country'), input(pack.style.destination)],
      [label('Needed by'), input(pack.style.neededBy)],
      [label('Contact'), input(pack.style.contact)],
      [label('Description'), input(pack.style.description)],
      [],
      [{ v: 'Quantity by size', s: 'section' }],
    ];
    const headerRow = rows.length;
    rows.push(head('Colour', 'Pantone', ...sizes, 'Total'));
    const first = colName(2), last = colName(1 + sizes.length), totalCol = 2 + sizes.length;
    const colours = pack.colours.length ? pack.colours : [{ id: '', name: '', hex: '', pantone: '', qty: {} as Record<string, number> }];
    colours.forEach((c) => {
      const r = rows.length + 1;
      const qty = sizes.map((s) => Number(c.qty[s]) || 0);
      rows.push([input(c.name), input(c.pantone), ...qty.map((q) => number(q || null)), { f: `SUM(${first}${r}:${last}${r})`, v: qty.reduce((a, b) => a + b, 0), s: 'fixedNumber' }]);
    });
    const from = headerRow + 2, to = rows.length;
    rows.push([label('Total'), null, ...sizes.map((s, i) => ({ f: `SUM(${colName(2 + i)}${from}:${colName(2 + i)}${to})`, v: colours.reduce((sum, c) => sum + (Number(c.qty[s]) || 0), 0), s: 'fixedNumber' as const })),
      { f: `SUM(${colName(totalCol)}${from}:${colName(totalCol)}${to})`, v: totalPieces(pack), s: 'fixedNumber' }]);
    sheets.push({ name: 'Style', cols: [24, 44, ...sizes.map(() => 9), 10], rows, merges: t.merges, heights: { ...t.heights, 13: 48 }, landscape: false });
  }

  // ---- Drawing
  {
    const t = title('Drawing', 'Letters match the Measurements sheet. Numbers in black squares match the Artwork sheet. The drawing is a guide to where things go, not a pattern.', 12);
    const list: Picture[] = [];
    const rows: CellValue[][] = [...t.rows];
    let row = 3;
    const ROW = 20; // pixels in one row of the sheet
    if (pictures.drawing) {
      list.push({ data: pictures.drawing.data, type: 'png', col: 0, row, width: pictures.drawing.width, height: pictures.drawing.height, name: 'Front and back drawing' });
      row += Math.ceil(pictures.drawing.height / ROW) + 1;
    } else {
      rows.push([{ v: 'Paste the front and back drawing here. A clear photo of a pencil drawing is fine.', s: 'note' }]);
      row += 2;
    }
    if (pictures.photo) {
      while (rows.length < row) rows.push([]);
      rows.push([{ v: 'Reference photo', s: 'section' }]);
      const height = Math.min(pictures.photo.height, 440);
      list.push({ data: pictures.photo.data, type: 'jpeg', col: 0, row: row + 1, width: Math.round((pictures.photo.width * height) / pictures.photo.height), height, name: 'Reference photo' });
    }
    sheets.push({ name: 'Drawing', cols: Array.from({ length: 24 }, () => 9), rows, merges: t.merges, heights: t.heights, pictures: list, onePage: true });
  }

  // ---- Materials
  {
    const t = title('Materials', 'List everything that ends up on the garment or in the bag. If a part is missing here, the factory has to guess.', 6);
    const rows: CellValue[][] = [...t.rows, head('Part', 'Description', 'Colour', 'Size or weight', 'Where it goes', 'Supplier or note')];
    for (const m of [mainFabricRow(pack), ...pack.materials]) rows.push([input(m.part), input(m.description), input(m.colour), input(m.size), input(m.placement), input(m.note)]);
    for (let i = 0; i < 3; i++) rows.push(Array.from({ length: 6 }, () => input('')));
    sheets.push({ name: 'Materials', cols: [22, 40, 20, 18, 30, 34], rows, merges: t.merges, heights: t.heights });
  }

  // ---- Measurements
  const measureFirstRow = 5; // spreadsheet row number of the first point of measure
  const sizeCol = (i: number) => colName(5 + i);
  {
    const t = title(`Measurements, in ${unitName}`, `Measure the garment flat, without stretching it. Change size ${pack.baseSize}, the step between sizes and the tolerance: the other sizes work themselves out.`, 5 + sizes.length);
    const rows: CellValue[][] = [...t.rows, head('Ref', 'Point of measure', `Size ${pack.baseSize}`, 'Step per size', 'Tolerance, plus or minus', ...sizes)];
    const baseIndex = sizes.indexOf(pack.baseSize);
    const line = (i: number, m: TechPack['measures'][number] | null) => {
      const r = measureFirstRow + i;
      rows.push([
        { v: letter(i), s: 'fixed' }, input(m?.label ?? ''), number(m ? show(m.base, unit) : null), number(m ? show(m.grade, unit) : null), number(m ? show(m.tol, unit) : null),
        ...sizes.map((s, j) => {
          const value = m ? show(sizeValue(m, sizes, pack.baseSize, s), unit) : null;
          return { f: `IF($C${r}="","",$C${r}+(${j - baseIndex})*$D${r})`, v: value ?? '', s: 'fixedNumber' as const };
        }),
      ]);
    };
    pack.measures.forEach((m, i) => line(i, m));
    for (let i = 0; i < 4; i++) line(pack.measures.length + i, null);
    sheets.push({ name: 'Measurements', cols: [6, 40, 11, 11, 13, ...sizes.map(() => 9)], rows, merges: t.merges, heights: t.heights });
  }

  // ---- Artwork
  {
    const t = title('Artwork', 'One row for each print or embroidery. Send the artwork files separately, in vector format (AI, SVG or PDF).', 9);
    const rows: CellValue[][] = [...t.rows, head('No.', 'Where', 'What', 'Method', `Width, ${unit}`, `Height, ${unit}`, 'Position', 'Colours (Pantone)', 'File name')];
    pack.artwork.forEach((a, i) => rows.push([{ v: i + 1, s: 'fixedNumber' }, input(PLACEMENT_NAMES[a.placement]), input(a.description), input(a.method), number(show(a.width, unit)), number(show(a.height, unit)), input(a.position), input(a.colours), input(a.file)]));
    for (let i = 0; i < 3; i++) rows.push([{ v: pack.artwork.length + i + 1, s: 'fixedNumber' }, input(''), input(''), input(''), number(null), number(null), input(''), input(''), input('')]);
    sheets.push({ name: 'Artwork', cols: [6, 22, 30, 16, 11, 11, 38, 22, 20], rows, merges: t.merges, heights: t.heights });
  }

  // ---- Construction
  {
    const t = title('Construction', 'How it is sewn: seams, stitches and finishes. One detail per row.', 2);
    const rows: CellValue[][] = [...t.rows, head('No.', 'Note')];
    pack.construction.forEach((n, i) => rows.push([{ v: i + 1, s: 'fixedNumber' }, input(n.text)]));
    for (let i = 0; i < 3; i++) rows.push([{ v: pack.construction.length + i + 1, s: 'fixedNumber' }, input('')]);
    sheets.push({ name: 'Construction', cols: [6, 96], rows, merges: t.merges, heights: t.heights, landscape: false });
  }

  // ---- Labels and packing
  {
    const t = title('Labels and packing', 'Label rules depend on the country where you sell. See clothingbangladesh.com/private-label-clothing-bangladesh for a summary with official links.', 2);
    const rows: CellValue[][] = [...t.rows, head('Item', 'Instruction')];
    for (const l of pack.labels) rows.push([input(l.item), input(l.instruction)]);
    sheets.push({ name: 'Labels and packing', cols: [28, 78], rows, merges: t.merges, heights: t.heights, landscape: false });
  }

  // ---- Sample check
  {
    const t = title('Sample check', 'Type the size of your sample, then what you measured. Each point is marked pass or fail against the tolerance on the Measurements sheet.', 7);
    const lastSize = sizeCol(sizes.length - 1);
    const rows: CellValue[][] = [...t.rows, [label('Size of this sample'), input(pack.baseSize)], [], head('Point of measure', `Should be, ${unit}`, `Measured, ${unit}`, `Difference, ${unit}`, `Tolerance, ${unit}`, 'Result', 'Comment')];
    const count = pack.measures.length + 4;
    for (let i = 0; i < count; i++) {
      const m = pack.measures[i];
      const source = measureFirstRow + i;
      const r = rows.length + 1;
      rows.push([
        { f: `IF(Measurements!B${source}="","",Measurements!B${source})`, v: m?.label ?? '', s: 'fixed' },
        { f: `IF(Measurements!C${source}="","",INDEX(Measurements!${sizeCol(0)}${source}:${lastSize}${source},MATCH($B$4,Measurements!$${sizeCol(0)}$4:$${lastSize}$4,0)))`, v: m ? (show(m.base, unit) ?? '') : '', s: 'fixedNumber' },
        number(null),
        { f: `IF(OR(B${r}="",C${r}=""),"",ROUND(C${r}-B${r},2))`, v: '', s: 'fixedNumber' },
        { f: `IF(Measurements!E${source}="","",Measurements!E${source})`, v: m ? (show(m.tol, unit) ?? '') : '', s: 'fixedNumber' },
        { f: `IF(OR(D${r}="",E${r}=""),"",IF(ABS(D${r})<=E${r},"Pass","Fail"))`, v: '', s: 'fixed' },
        input(''),
      ]);
    }
    sheets.push({ name: 'Sample check', cols: [40, 14, 14, 14, 14, 10, 34], rows, merges: t.merges, heights: t.heights });
  }

  // ---- To confirm
  if (pack.checks.length) {
    const t = title('To confirm', 'Things a photo cannot settle. Work through them before the tech pack goes to a factory.', 2);
    const rows: CellValue[][] = [...t.rows, head('Done', 'What to confirm')];
    for (const c of pack.checks) rows.push([input(c.done ? 'Yes' : ''), { v: c.text, s: 'fixed' }]);
    sheets.push({ name: 'To confirm', cols: [8, 100], rows, merges: t.merges, heights: t.heights, landscape: false });
  }

  // ---- Cost estimate
  if (cost.result && cost.pieces && pack.cost.price) {
    const r = cost.result;
    const product = rates.products[cost.product];
    const t = title('Landed cost estimate', `An estimate using rates checked on ${niceDate(rates.checked)}. Your customs broker confirms the final figures. Source: clothingbangladesh.com/landed-cost-calculator`, 2);
    const moneyRow = (name: string, value: number, bold = false): CellValue[] => [bold ? label(name) : { v: name, s: 'fixed' }, { v: Math.round(value * 100) / 100, s: bold ? 'moneyTotal' : 'money' }];
    const rows: CellValue[][] = [
      ...t.rows,
      head('What', 'Amount'),
      [{ v: 'Ships to', s: 'fixed' }, { v: destinationName(rates, cost.to), s: 'fixed' }],
      [{ v: 'Duty class', s: 'fixed' }, { v: product ? `${product.name} (HS ${product.hs})` : '', s: 'fixed' }],
      [{ v: 'Pieces', s: 'fixed' }, { v: cost.pieces, s: 'fixedNumber' }],
      [{ v: 'Price per piece', s: 'fixed' }, { v: pack.cost.price, s: 'money' }],
      [{ v: 'Shipped by', s: 'fixed' }, { v: pack.cost.mode === 'sea' ? 'Sea' : 'Air', s: 'fixed' }],
      [],
      moneyRow('Goods', r.goods),
      moneyRow('Freight and insurance', r.freight),
      moneyRow(`Import duty, ${r.rate}%`, r.duty),
      ...(r.fees ? [moneyRow('US customs fees', r.fees)] : []),
      moneyRow('Landed cost', r.total, true),
      moneyRow('Per piece', r.each, true),
      ...(r.tax ? [[], moneyRow(`${r.taxName} to pay at the border, ${r.taxRate}%`, r.tax), [{ v: `Businesses registered for ${r.taxName} can normally reclaim it, so it is not in the landed cost.`, s: 'note' as const }]] : []),
    ];
    sheets.push({ name: 'Cost estimate', cols: [46, 40], rows, merges: t.merges, heights: t.heights, landscape: false });
  }

  return workbook(sheets, { title: pack.style.name || 'Tech pack', creator: SITE_NAME, created: today });
}

/** A file name from the style name: "heavy-fleece-hoodie-tech-pack". */
export function fileName(pack: TechPack): string {
  // Accents are split off and dropped first, so that "Été" becomes "ete" and not "e-te".
  const slug = (pack.style.name || pack.style.garment || 'garment').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '');
  return `${slug || 'garment'}-tech-pack`;
}
