// Turns a photo reading (or nothing at all) into a full tech pack to edit.
import type { Analysis } from './analysis';
import { EXAMPLE_ANALYSIS } from './example';
import { buildChart, chartName, defaultFeatures } from './presets';
import type { Chart } from './presets';
import type { ArtworkRow, CheckRow, ColourRow, Features, Fit, Gender, Kind, LabelRow, MaterialRow, MeasureRow, NoteRow, TechPack } from './types';
import { GENDER_NAMES, KIND_NAMES, NECK_NAMES, PLACEMENT_NAMES, isBottom, uid } from './types';

const longDate = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export const material = (part = '', description = '', colour = '', size = '', placement = '', note = ''): MaterialRow =>
  ({ id: uid(), part, description, colour, size, placement, note });
export const colour = (name = '', hex = '#8a8a8a', sizes: string[] = []): ColourRow =>
  ({ id: uid(), name, hex, pantone: '', qty: Object.fromEntries(sizes.map((s) => [s, 0])) });
export const artwork = (): ArtworkRow =>
  ({ id: uid(), placement: 'front-centre', description: '', method: 'Screen print', width: null, height: null, position: '', colours: '', file: '' });
export const note = (text = ''): NoteRow => ({ id: uid(), text });
export const label = (item = '', instruction = ''): LabelRow => ({ id: uid(), item, instruction });
export const check = (text = ''): CheckRow => ({ id: uid(), text, done: false });

/** "T-shirt, short sleeves, crew neck": the one-line garment description a factory expects. */
export function garmentLine(kind: Kind, f: Features): string {
  if (isBottom(kind)) {
    const parts = [KIND_NAMES[kind], f.cuff === 'rib' ? 'rib cuffs' : 'open hem'];
    if (f.drawcord) parts.push('drawcord waist');
    return parts.join(', ');
  }
  const parts: string[] = [kind === 'other' ? 'Garment' : KIND_NAMES[kind]];
  if (kind !== 'longsleeve' && kind !== 'tank') parts.push(f.sleeve === 'sleeveless' ? 'sleeveless' : f.sleeve === 'long' ? 'long sleeves' : 'short sleeves');
  if (f.neck !== 'hood' || (kind !== 'hoodie' && kind !== 'zip-hoodie')) parts.push(NECK_NAMES[f.neck].toLowerCase());
  if (f.shoulder === 'drop') parts.push('drop shoulder');
  if (f.shoulder === 'raglan') parts.push('raglan sleeves');
  return parts.join(', ');
}

const SHRINKAGE = 'Shrinkage after wash 5% or less';
export const fabricLine = (p: TechPack['fabric']) => [p.name, p.composition, p.gsm ? `${p.gsm} gsm` : ''].filter(Boolean).join(', ');

/** The main fabric as the first line of the materials list. It is built from the fabric fields, so the two never disagree. */
export const mainFabricRow = (pack: TechPack): MaterialRow => ({
  id: 'main-fabric',
  part: 'Main fabric',
  description: [pack.fabric.name, pack.fabric.composition].filter(Boolean).join(', '),
  colour: pack.colours.map((c) => c.name).filter(Boolean).join(', '),
  size: pack.fabric.gsm ? `${pack.fabric.gsm} gsm` : '',
  placement: isBottom(pack.kind) ? 'Legs and waistband' : 'Body and sleeves',
  note: pack.fabric.note,
});

/** The parts a garment of this kind needs, each with the words that show a list already has it. */
function usualParts(pack: Pick<TechPack, 'kind' | 'features'>): { has: RegExp; first?: boolean; row: () => MaterialRow }[] {
  const { kind, features: f } = pack;
  const bottom = isBottom(kind);
  const parts: { has: RegExp; first?: boolean; row: () => MaterialRow }[] = [];
  const ribbed = f.cuff === 'rib' || (!bottom && (f.hem === 'rib' || f.neck === 'crew' || f.neck === 'v' || f.neck === 'scoop' || f.neck === 'mock'));
  if (ribbed) {
    const where = bottom ? 'Leg cuffs' : [f.neck !== 'hood' && f.neck !== 'polo' ? 'neck' : '', f.sleeve !== 'sleeveless' && f.cuff === 'rib' ? 'cuffs' : '', f.hem === 'rib' ? 'hem' : ''].filter(Boolean).join(', ');
    parts.push({ has: /rib/i, first: true, row: () => material('Rib', '1x1 rib with elastane', 'Match body', '', where.charAt(0).toUpperCase() + where.slice(1), 'Must spring back flat') });
  }
  if (f.drawcord) parts.push({ has: /cord|drawstring/i, row: () => material('Drawcord', 'Flat cotton cord', 'Match body', '', bottom ? 'Waistband' : 'Hood') });
  if (!bottom && (f.opening === 'full-zip' || f.opening === 'half-zip')) parts.push({ has: /zip/i, row: () => material('Zip', f.opening === 'full-zip' ? 'Open-end zip, size 5' : 'Closed-end zip, size 3', 'Match body', '', 'Centre front') });
  if (!bottom && (f.opening === 'buttons' || f.neck === 'polo')) parts.push({ has: /button/i, row: () => material('Buttons', 'Four-hole buttons', 'Match body', '11 mm', 'Placket') });
  if (bottom) parts.push({ has: /elastic/i, row: () => material('Elastic', 'Waistband elastic', '', '4 cm wide', 'Inside the waistband') });
  parts.push({ has: /thread/i, row: () => material('Sewing thread', 'Polyester', 'Match body', '', 'All seams') });
  if (!bottom) parts.push({ has: /tape/i, row: () => material('Neck tape', 'Same fabric as body', 'Match body', '1 cm', 'Back neck, shoulder to shoulder') });
  parts.push(
    { has: /main label|brand label|neck label/i, row: () => material('Main label', 'Woven, folded at the sides', '', '5 x 2 cm', bottom ? 'Centre back, inside the waistband' : 'Centre back neck') },
    { has: /care/i, row: () => material('Care label', 'Printed satin', 'Black on white', '3 x 7 cm', bottom ? 'Inside the waistband, left side' : 'Left side seam, 10 cm above hem', 'Text is in Labels and packing') },
    { has: /bag/i, row: () => material('Bag', 'Clear bag with size sticker', 'Clear', '30 x 40 cm', 'One piece per bag') },
  );
  return parts;
}

/** Usual parts that a materials list does not have yet. */
export function missingMaterials(pack: Pick<TechPack, 'kind' | 'features'>, rows: MaterialRow[]): MaterialRow[] {
  if (pack.kind === 'other') return [];
  return usualParts(pack).filter((part) => !rows.some((row) => part.has.test(row.part))).map((part) => part.row());
}

/** The full starting list: what the photo showed, plus the usual parts it could not show. */
function standardMaterials(pack: Pick<TechPack, 'kind' | 'features'>, seen: MaterialRow[]): MaterialRow[] {
  const missing = usualParts(pack).filter((part) => !seen.some((row) => part.has.test(row.part)));
  return [...missing.filter((p) => p.first).map((p) => p.row()), ...seen, ...missing.filter((p) => !p.first).map((p) => p.row())];
}

function standardLabels(composition: string): LabelRow[] {
  return [
    label('Main label', 'Brand, size and "Made in Bangladesh"'),
    label('Care label text', `${composition || 'Fibre content'}. Wash at 30 degrees with similar colours. Do not tumble dry. Iron inside out. Made in Bangladesh.`),
    label('Company details on label', 'Your company name and address, and RN or CA number if you have one'),
    label('Hang tag', 'None on the first run'),
    label('Barcode', 'None, or one per size and colour'),
    label('Folding', 'Fold to 25 x 35 cm with the print facing up'),
    label('Bag', 'One piece per bag, size sticker at the top right'),
    label('Carton', 'Maximum 15 kg. Mark each carton with style, colour, sizes and quantity.'),
  ];
}

function emptyPack(kind: Kind, today: Date): TechPack {
  const features = defaultFeatures(kind);
  const chart = buildChart(kind, 'unisex', 'regular', features);
  return {
    v: 1,
    source: 'blank',
    style: { name: '', number: '', brand: '', version: `v1, ${longDate(today)}`, garment: garmentLine(kind, features), description: '', destination: '', neededBy: '', contact: '' },
    kind,
    gender: 'unisex',
    fit: 'regular',
    features,
    fabric: { name: '', composition: '', gsm: null, fibre: 'cotton', lined: false, note: SHRINKAGE },
    unit: 'cm',
    sizes: chart.sizes,
    baseSize: chart.baseSize,
    measures: chart.rows,
    materials: [],
    colours: [],
    artwork: [],
    construction: [],
    labels: [],
    checks: [],
    cost: { to: 'us', product: 'auto', qty: null, price: null, freight: null, mode: 'sea', origin: true, sell: null },
  };
}

const BLANK_FABRICS: Partial<Record<Kind, [string, string, number]>> = {
  tee: ['Single jersey', '100% combed cotton', 180],
  longsleeve: ['Single jersey', '100% combed cotton', 180],
  tank: ['Single jersey', '100% combed cotton', 160],
  polo: ['Pique', '100% cotton', 200],
  sweatshirt: ['Brushed fleece', '80% cotton, 20% polyester', 300],
  hoodie: ['Brushed fleece', '80% cotton, 20% polyester', 320],
  'zip-hoodie': ['Brushed fleece', '80% cotton, 20% polyester', 320],
  joggers: ['French terry', '80% cotton, 20% polyester', 300],
  shorts: ['French terry', '100% cotton', 260],
};

/** A tech pack with the usual parts of a garment filled in and everything else left for the person. */
export function blankPack(kind: Kind, today = new Date()): TechPack {
  const pack = emptyPack(kind, today);
  const fabric = BLANK_FABRICS[kind];
  if (fabric) pack.fabric = { ...pack.fabric, name: fabric[0], composition: fabric[1], gsm: fabric[2] };
  pack.colours = [colour('', '#24221f', pack.sizes)];
  pack.materials = standardMaterials(pack, []);
  pack.labels = standardLabels(pack.fabric.composition);
  pack.checks = [
    check(kind === 'other'
      ? 'There is no standard size chart for this garment. Measure one you like and type the numbers in.'
      : `The measurements are a standard starting chart (${chartName(pack.gender, pack.fit, pack.baseSize)}). Measure a garment that fits the way you want and correct them.`),
    check('The fabric is a common choice for this garment, not a recommendation. Change it to the one you want.'),
    check('Pick Pantone colours from a Pantone book or a fabric swatch. A screen cannot show the exact shade.'),
  ];
  return pack;
}

/** The tech pack a photo reading turns into. Measurements never come from the photo: they are a standard chart. */
export function packFromAnalysis(a: Analysis, today = new Date(), source: TechPack['source'] = 'photo'): TechPack {
  const pack = emptyPack(a.kind, today);
  pack.source = source;
  pack.gender = a.gender;
  pack.fit = a.fit;
  pack.features = { ...a.features };
  if (isBottom(a.kind)) pack.features = { ...defaultFeatures(a.kind), cuff: a.features.cuff, pocket: a.features.pocket === 'none' ? 'none' : 'side', drawcord: a.features.drawcord };
  const chart = buildChart(a.kind, a.gender, a.fit, pack.features);
  pack.sizes = chart.sizes;
  pack.baseSize = chart.baseSize;
  pack.measures = chart.rows;
  pack.fabric = { name: a.fabric.name, composition: a.fabric.composition, gsm: a.fabric.weight_gsm, fibre: a.fabric.mostly, lined: a.fabric.lined_hood, note: SHRINKAGE };
  pack.style.name = a.style_name;
  pack.style.garment = a.garment_name || garmentLine(a.kind, pack.features);
  pack.style.description = a.description;

  // A photo shows one colourway. Its main colour names the row; panels in a second colour become parts of the garment.
  const [main, ...contrast] = a.colours;
  pack.colours = [main ? colour(main.name, main.hex, pack.sizes) : colour('', '#8a8a8a', pack.sizes)];
  const seen = [
    ...contrast.map((c) => material('Contrast fabric', fabricLine(pack.fabric), c.name, '', c.where, 'Same fabric as the body unless you say otherwise')),
    ...a.trims.map((t) => material(t.part, t.description, t.colour, t.size, t.placement)),
  ];
  pack.materials = standardMaterials(pack, seen);
  pack.artwork = a.artwork.map((w) => ({
    id: uid(), placement: w.placement, description: w.description, method: w.method, width: w.width_cm, height: w.height_cm,
    position: w.position || PLACEMENT_NAMES[w.placement], colours: w.colours, file: '',
  }));
  pack.construction = a.construction.map((line) => note(line));
  pack.labels = standardLabels(a.fabric.composition);

  const who = a.kind === 'other' ? '' : chartName(a.gender, a.fit, pack.baseSize);
  pack.checks = [
    check(a.kind === 'other'
      ? 'There is no standard size chart for this garment. Measure one you like and type the numbers in.'
      : `The measurements are a standard starting chart (${who}), not taken from your photo. Measure a garment that fits the way you want and correct them.`),
    check(`Fabric weight and fibre are a guess from how the fabric looks (${fabricLine(pack.fabric)}). Check the label of the garment, or ask for swatches.`),
    check('Pick Pantone colours from a Pantone book or a fabric swatch. A screen cannot show the exact shade.'),
    ...(a.artwork.length ? [check('Print sizes are judged by eye. Measure the artwork, and send it as a vector file (AI, SVG or PDF).')] : []),
    ...a.checks.map((line) => check(line)),
  ];
  return pack;
}

export const examplePack = (today = new Date()): TechPack => {
  const pack = packFromAnalysis(EXAMPLE_ANALYSIS, today, 'example');
  pack.style.brand = 'Your brand';
  pack.style.number = 'HD-01';
  pack.style.destination = 'United Kingdom';
  pack.cost = { ...pack.cost, to: 'uk' };
  const split = [10, 20, 25, 15, 5];
  pack.colours[0].qty = Object.fromEntries(pack.sizes.map((s, i) => [s, split[i] ?? 0]));
  return pack;
};

/** The words for the chart a pack is using, for the note above the measurement table. */
export const packChartName = (pack: TechPack) => `${GENDER_NAMES[pack.gender].toLowerCase()} ${pack.fit} fit`;

/** Total pieces in the size breakdown. */
export const totalPieces = (pack: TechPack) =>
  pack.colours.reduce((sum, c) => sum + pack.sizes.reduce((s, size) => s + (Number(c.qty[size]) || 0), 0), 0);

// ---------------------------------------------------------------- changing a tech pack

/**
 * A standard chart moved onto a pack's own sizes. The chart is written for size M
 * (8Y for children); when the pack measures another size, each number is stepped across.
 */
function chartFor(chart: Chart, sizes: string[], baseSize: string): MeasureRow[] {
  const anchor = sizes.includes(chart.baseSize) ? chart.baseSize : baseSize;
  const shift = sizes.indexOf(baseSize) - sizes.indexOf(anchor);
  return chart.rows.map((row) => ({ ...row, base: row.base === null ? null : row.base + shift * (row.grade ?? 0) }));
}

/** A new standard chart that keeps the rows the person changed, and the ones they added. */
function mergeRows(old: MeasureRow[], fresh: MeasureRow[]): MeasureRow[] {
  const kept = new Map(old.filter((row) => row.key && row.edited).map((row) => [row.key, row]));
  return [...fresh.map((row) => kept.get(row.key) ?? row), ...old.filter((row) => !row.key)];
}

export interface Reshape { kind?: Kind; gender?: Gender; fit?: Fit; features?: Partial<Features> }

/** The pack with a different garment, wearer, fit or detail. The size chart follows, except where the person has typed their own numbers. */
export function reshape(pack: TechPack, change: Reshape): TechPack {
  const kind = change.kind ?? pack.kind;
  const gender = change.gender ?? pack.gender;
  const fit = change.fit ?? pack.fit;
  const features = kind !== pack.kind ? defaultFeatures(kind) : { ...pack.features, ...change.features };
  const chart = buildChart(kind, gender, fit, features);
  const next: TechPack = { ...pack, kind, gender, fit, features, style: { ...pack.style } };
  // The one-line garment name follows along until the person writes their own.
  if (pack.style.garment === garmentLine(pack.kind, pack.features) || !pack.style.garment) next.style.garment = garmentLine(kind, features);

  const sizeSystemChanged = (gender === 'kids') !== (pack.gender === 'kids');
  if (sizeSystemChanged) {
    // Children's sizes are a different run: start the chart again and carry quantities across by position.
    next.sizes = chart.sizes;
    next.baseSize = chart.baseSize;
    next.measures = [...chart.rows, ...pack.measures.filter((row) => !row.key)];
    next.colours = pack.colours.map((c) => ({ ...c, qty: Object.fromEntries(chart.sizes.map((size, i) => [size, Number(c.qty[pack.sizes[i]]) || 0])) }));
  } else {
    const fresh = chartFor(chart, pack.sizes, pack.baseSize);
    next.measures = kind !== pack.kind ? [...fresh, ...pack.measures.filter((row) => !row.key)] : mergeRows(pack.measures, fresh);
  }
  return next;
}

/** Puts the standard chart back, dropping the person's own numbers. Rows they added stay. */
export function resetChart(pack: TechPack): TechPack {
  const fresh = chartFor(buildChart(pack.kind, pack.gender, pack.fit, pack.features), pack.sizes, pack.baseSize);
  return { ...pack, measures: [...fresh, ...pack.measures.filter((row) => !row.key)] };
}

export const MAX_SIZES = 12;
/** "XS, S, M" as a list: trimmed, no repeats, no blanks. */
export const parseSizes = (text: string) => [...new Set(text.split(/[,;\n]+/).map((s) => s.trim().slice(0, 8)).filter(Boolean))].slice(0, MAX_SIZES);

/** The pack with a new run of sizes. Every size that stays keeps its measurements and quantities. */
export function setSizes(pack: TechPack, sizes: string[]): TechPack {
  if (!sizes.length || sizes.join('|') === pack.sizes.join('|')) return pack;
  const oldIndex = pack.sizes.indexOf(pack.baseSize);
  // Keep measuring the same size if it is still there; otherwise the nearest one that is.
  let baseSize = pack.baseSize;
  let shift = 0;
  if (!sizes.includes(baseSize)) {
    const survivors = pack.sizes.map((size, i) => ({ size, i })).filter(({ size }) => sizes.includes(size));
    const nearest = survivors.sort((a, b) => Math.abs(a.i - oldIndex) - Math.abs(b.i - oldIndex))[0];
    baseSize = nearest ? nearest.size : sizes[Math.min(Math.floor(sizes.length / 2), sizes.length - 1)];
    shift = nearest ? nearest.i - oldIndex : 0;
  }
  return {
    ...pack,
    sizes,
    baseSize,
    measures: shift ? pack.measures.map((row) => ({ ...row, base: row.base === null ? null : row.base + shift * (row.grade ?? 0) })) : pack.measures,
    colours: pack.colours.map((c) => ({ ...c, qty: Object.fromEntries(sizes.map((size) => [size, Number(c.qty[size]) || 0])) })),
  };
}

/** Measure a different size: every number is stepped across so that no size changes. */
export function rebase(pack: TechPack, baseSize: string): TechPack {
  const shift = pack.sizes.indexOf(baseSize) - pack.sizes.indexOf(pack.baseSize);
  if (!shift || !pack.sizes.includes(baseSize)) return pack;
  return { ...pack, baseSize, measures: pack.measures.map((row) => ({ ...row, base: row.base === null ? null : row.base + shift * (row.grade ?? 0) })) };
}
