// Standard starting size charts.
//
// A photo cannot tell us how big a garment is, so the measurements in a new
// tech pack come from here: a typical chart for the garment, the wearer and
// the fit. They are a starting point to correct, and the screen says so.
// All values are centimetres, measured flat, for the base size.
import type { DimKey, Dims, Features, Fit, Gender, Kind, MeasureRow } from './types';
import { GENDER_NAMES, isBottom, uid } from './types';

export const ADULT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
export const KIDS_SIZES = ['4Y', '6Y', '8Y', '10Y', '12Y'];

export const DIM_LABELS: Record<DimKey, string> = {
  chest: 'Half chest, 2.5 cm below armhole',
  length: 'Body length, from high point of shoulder',
  shoulder: 'Shoulder width, seam to seam',
  sleeve: 'Sleeve length, from shoulder seam',
  sleeveOpening: 'Sleeve opening, half',
  cuffWidth: 'Cuff width, half, relaxed',
  cuffHeight: 'Cuff rib height',
  armhole: 'Armhole, straight',
  hem: 'Hem width, half',
  hemRib: 'Hem rib height',
  neckWidth: 'Neck width, seam to seam',
  neckRib: 'Neck rib height',
  neckDrop: 'Front neck drop',
  hoodHeight: 'Hood height, neck seam to top',
  hoodWidth: 'Hood width, at the widest point',
  collar: 'Collar height, at centre back',
  placket: 'Placket length',
  waist: 'Waist, half, relaxed',
  hip: 'Hip, half, at the widest point',
  thigh: 'Thigh, half, 2.5 cm below crotch',
  legOpening: 'Leg opening, half',
  inseam: 'Inseam, crotch to hem',
  outseam: 'Outseam, top of waistband to hem',
  frontRise: 'Front rise, with waistband',
  backRise: 'Back rise, with waistband',
  waistband: 'Waistband height',
};

// Step between sizes, and how far a finished piece may be off.
const GRADE: Record<DimKey, number> = {
  chest: 2.5, length: 2, shoulder: 2, sleeve: 1, sleeveOpening: 0.75, cuffWidth: 0.5, cuffHeight: 0, armhole: 1, hem: 2.5, hemRib: 0,
  neckWidth: 0.5, neckRib: 0, neckDrop: 0.25, hoodHeight: 0.5, hoodWidth: 0.5, collar: 0, placket: 0,
  waist: 2.5, hip: 2.5, thigh: 1.5, legOpening: 0.5, inseam: 1, outseam: 1.5, frontRise: 0.75, backRise: 0.75, waistband: 0,
};
const KIDS_GRADE: Partial<Record<DimKey, number>> = {
  chest: 2, hem: 2, length: 4, shoulder: 2, sleeve: 4, sleeveOpening: 0.5, armhole: 1, hoodHeight: 1, hoodWidth: 1,
  waist: 1.5, hip: 2, thigh: 1, inseam: 5, outseam: 6, frontRise: 1, backRise: 1,
};
const TOLERANCE: Record<DimKey, number> = {
  chest: 1, length: 1, shoulder: 1, sleeve: 1, sleeveOpening: 0.5, cuffWidth: 0.5, cuffHeight: 0.3, armhole: 0.5, hem: 1, hemRib: 0.3,
  neckWidth: 0.5, neckRib: 0.2, neckDrop: 0.5, hoodHeight: 1, hoodWidth: 1, collar: 0.3, placket: 0.5,
  waist: 1, hip: 1, thigh: 0.5, legOpening: 0.5, inseam: 1, outseam: 1, frontRise: 0.5, backRise: 0.5, waistband: 0.3,
};

type TopKind = Exclude<Kind, 'joggers' | 'shorts'>;
interface TopBase { chest: number; length: number; shoulder: number; armhole: number; short: number; long: number; neckWidth: number; neckRib: number; neckDrop: number; fleece: boolean }

// Men's and unisex, regular fit, size M.
const TEE: TopBase = { chest: 53, length: 72, shoulder: 46, armhole: 23.5, short: 21.5, long: 62, neckWidth: 18.5, neckRib: 2, neckDrop: 9.5, fleece: false };
const HOODIE: TopBase = { chest: 58, length: 70, shoulder: 52, armhole: 26.5, short: 24, long: 63, neckWidth: 21, neckRib: 2.5, neckDrop: 10, fleece: true };
const TOPS: Record<TopKind, TopBase> = {
  tee: TEE,
  longsleeve: TEE,
  other: TEE,
  polo: { ...TEE, chest: 54, length: 73, armhole: 24, short: 22, neckWidth: 17.5, neckDrop: 9 },
  tank: { ...TEE, chest: 50, length: 71, shoulder: 33, armhole: 26, neckWidth: 19.5, neckRib: 1.5, neckDrop: 13 },
  sweatshirt: { ...HOODIE, length: 69, armhole: 26, long: 62, neckWidth: 20, neckDrop: 9 },
  hoodie: HOODIE,
  'zip-hoodie': HOODIE,
};

const round = (n: number, step = 0.5) => Math.round(n / step) * step;

/** The features a garment of this kind usually has. */
export function defaultFeatures(kind: Kind): Features {
  const base: Features = { neck: 'crew', sleeve: 'short', shoulder: 'set-in', cuff: 'hemmed', hem: 'hemmed', opening: 'none', pocket: 'none', drawcord: false };
  switch (kind) {
    case 'longsleeve': return { ...base, sleeve: 'long' };
    case 'polo': return { ...base, neck: 'polo', opening: 'buttons', cuff: 'rib' };
    case 'sweatshirt': return { ...base, sleeve: 'long', cuff: 'rib', hem: 'rib' };
    case 'hoodie': return { ...base, neck: 'hood', sleeve: 'long', cuff: 'rib', hem: 'rib', pocket: 'kangaroo', drawcord: true };
    case 'zip-hoodie': return { ...base, neck: 'hood', sleeve: 'long', cuff: 'rib', hem: 'rib', opening: 'full-zip', pocket: 'kangaroo', drawcord: true };
    case 'tank': return { ...base, sleeve: 'sleeveless', neck: 'scoop' };
    case 'joggers': return { ...base, cuff: 'rib', pocket: 'side', drawcord: true };
    case 'shorts': return { ...base, pocket: 'side', drawcord: true };
    default: return base;
  }
}

/** Every dimension the drawing may need, for the base size. */
export function standardDims(kind: Kind, gender: Gender, fit: Fit, f: Features): Dims {
  const d = {} as Dims;
  const women = gender === 'women';

  // --- tops ---
  const t = TOPS[isBottom(kind) ? 'tee' : (kind as TopKind)];
  const long = f.sleeve === 'long';
  d.chest = t.chest + (women ? -5 : 0);
  d.length = t.length + (women ? (t.fleece ? -7 : -8) : 0);
  d.shoulder = t.shoulder + (women ? (kind === 'tank' ? -4 : -7) : 0);
  d.armhole = t.armhole + (women ? -2.5 : 0);
  d.sleeve = (long ? t.long : t.short) + (women ? (long ? -4 : -5) : 0);
  d.sleeveOpening = long ? (t.fleece ? 12.5 : 11) : (kind === 'polo' ? 17 : t.fleece ? 19.5 : 18) + (women ? -2.5 : 0);
  d.cuffWidth = long ? (t.fleece ? 9.5 : 9) + (women ? -1 : 0) : d.sleeveOpening - 1.5;
  d.cuffHeight = long ? (t.fleece ? 6.5 : 5) : 2.5;
  d.hemRib = t.fleece ? 6.5 : 5;
  d.neckWidth = t.neckWidth;
  d.neckRib = t.neckRib;
  d.neckDrop = t.neckDrop + (women ? 1 : 0);
  if (f.neck === 'v') d.neckDrop += 6.5;
  if (f.neck === 'scoop' && kind !== 'tank') { d.neckDrop += 3.5; d.neckWidth += 2.5; }
  if (f.neck === 'mock') { d.neckDrop = 4; d.neckWidth = Math.min(d.neckWidth, 18.5); }
  d.hoodHeight = 36 + (women ? -1 : 0);
  d.hoodWidth = 27 + (women ? -1 : 0);
  d.collar = f.neck === 'mock' ? 5 : 7.5;
  d.placket = f.opening === 'half-zip' ? 20 : 15;

  const topFit = {
    slim: { chest: -2, shoulder: -1.5, armhole: -1, length: 0, short: 0, long: 0, opening: -1 },
    regular: { chest: 0, shoulder: 0, armhole: 0, length: 0, short: 0, long: 0, opening: 0 },
    relaxed: { chest: 3, shoulder: 2, armhole: 1, length: 1, short: 0.5, long: -1, opening: 1 },
    oversized: { chest: 6, shoulder: 6, armhole: 2, length: 2, short: 2, long: -3, opening: 1.5 },
  }[fit];
  d.chest += topFit.chest;
  d.shoulder += topFit.shoulder;
  d.armhole += topFit.armhole;
  d.length += topFit.length;
  d.sleeve += long ? topFit.long : topFit.short;
  if (!long) { d.sleeveOpening += topFit.opening; d.cuffWidth += topFit.opening; }
  // A dropped shoulder seam sits further down the arm, so the seam-to-seam width grows and the sleeve shrinks.
  if (f.shoulder === 'drop' && fit !== 'oversized') { d.shoulder += 4; d.sleeve += long ? -2 : 1.5; }
  if (kind === 'tank') d.shoulder = Math.min(d.shoulder, d.chest - 12);
  // With a raglan sleeve there is no shoulder seam, so the sleeve is measured from the neck.
  if (f.shoulder === 'raglan' && f.sleeve !== 'sleeveless') d.sleeve += (d.shoulder - d.neckWidth) / 2;
  d.hem = f.hem === 'rib' ? d.chest - 8 : d.chest;

  // --- bottoms ---
  const shorts = kind === 'shorts';
  d.waist = 37 + (women ? -4 : 0);
  d.hip = (shorts ? 56 : 54) + (women ? -2 : 0);
  d.thigh = (shorts ? 33 : 32) + (women ? -1 : 0);
  d.inseam = shorts ? 18 + (women ? -6 : 0) : 76 + (women ? -3 : 0);
  d.frontRise = 31;
  d.backRise = 40;
  d.waistband = 5;
  d.legOpening = shorts ? 29 : f.cuff === 'rib' ? 12 : 17;
  if (women) d.legOpening -= 1;
  const bottomFit = { slim: [-2, -1.5, -1], regular: [0, 0, 0], relaxed: [2, 1.5, 1], oversized: [4, 3, 2] }[fit];
  d.hip += bottomFit[0];
  d.thigh += bottomFit[1];
  d.legOpening += bottomFit[2];
  d.outseam = d.inseam + d.frontRise - (shorts ? 2 : 4);

  if (isBottom(kind)) d.cuffHeight = 6;

  if (gender === 'kids') {
    const small: DimKey[] = ['cuffHeight', 'hemRib', 'collar', 'placket', 'waistband'];
    for (const key of Object.keys(d) as DimKey[]) d[key] *= small.includes(key) ? 0.8 : key === 'neckRib' ? 0.75 : key === 'neckWidth' ? 0.84 : 0.74;
  }
  for (const key of Object.keys(d) as DimKey[]) d[key] = round(d[key], key === 'neckRib' || key === 'neckDrop' ? 0.25 : 0.5);
  return d;
}

/** Which points of measure a garment with these features needs, in the order a factory reads them. */
export function chartKeys(kind: Kind, f: Features): DimKey[] {
  if (isBottom(kind)) {
    const keys: DimKey[] = ['waist', 'hip', 'thigh', 'legOpening', 'inseam', 'outseam', 'frontRise', 'backRise', 'waistband'];
    if (f.cuff === 'rib') keys.push('cuffHeight');
    return keys;
  }
  const keys: DimKey[] = ['chest', 'length'];
  if (f.shoulder !== 'raglan') keys.push('shoulder');
  if (f.sleeve !== 'sleeveless') {
    keys.push('sleeve');
    if (f.cuff === 'rib') keys.push('cuffWidth', 'cuffHeight');
    else keys.push('sleeveOpening');
  }
  keys.push('armhole', 'hem');
  if (f.hem === 'rib') keys.push('hemRib');
  if (f.neck === 'hood') keys.push('hoodHeight', 'hoodWidth');
  else if (f.neck === 'polo') keys.push('neckWidth', 'collar');
  else if (f.neck === 'mock') keys.push('neckWidth', 'collar');
  else keys.push('neckWidth', 'neckRib', 'neckDrop');
  if (f.opening === 'buttons' || f.opening === 'half-zip') keys.push('placket');
  return keys;
}

function labelFor(key: DimKey, kind: Kind, f: Features): string {
  if (key === 'sleeve' && f.shoulder === 'raglan') return 'Sleeve length, from neck seam';
  if (key === 'hem' && f.hem === 'rib') return 'Hem width, half, relaxed';
  if (key === 'legOpening' && f.cuff === 'rib' && kind === 'joggers') return 'Leg opening, half, relaxed';
  if (key === 'cuffHeight' && isBottom(kind)) return 'Leg cuff rib height';
  if (key === 'placket' && f.opening === 'half-zip') return 'Zip length';
  return DIM_LABELS[key];
}

export interface Chart { sizes: string[]; baseSize: string; rows: MeasureRow[]; key: string; name: string }

export const chartKey = (kind: Kind, gender: Gender, fit: Fit, f: Features) =>
  [kind, gender, fit, f.neck, f.sleeve, f.shoulder, f.cuff, f.hem, f.opening].join('|');

/** A short name for the chart, as shown to the person: "men's regular fit, size M". */
export function chartName(gender: Gender, fit: Fit, baseSize: string) {
  return `${GENDER_NAMES[gender].toLowerCase()} ${fit} fit, size ${baseSize}`;
}

/** The standard starting chart for a garment. "Other" garments get the points with nothing filled in. */
export function buildChart(kind: Kind, gender: Gender, fit: Fit, f: Features): Chart {
  const kids = gender === 'kids';
  const sizes = kids ? KIDS_SIZES : ADULT_SIZES;
  const baseSize = kids ? '8Y' : 'M';
  const dims = standardDims(kind, gender, fit, f);
  const rows: MeasureRow[] = chartKeys(kind, f).map((key) => {
    let grade = (kids ? KIDS_GRADE[key] : undefined) ?? GRADE[key];
    if (key === 'sleeve' && f.sleeve === 'short') grade = kids ? 1 : 0.5;
    if (key === 'legOpening' && f.cuff !== 'rib') grade = 1;
    if (key === 'inseam' && kind === 'shorts') grade = kids ? 1 : 0.5;
    if (key === 'outseam' && kind === 'shorts') grade = kids ? 2 : 1;
    return { id: uid(), key, label: labelFor(key, kind, f), base: kind === 'other' ? null : dims[key], grade, tol: TOLERANCE[key] };
  });
  return { sizes, baseSize, rows, key: chartKey(kind, gender, fit, f), name: chartName(gender, fit, baseSize) };
}

/** The value of one point of measure for one size, or null when it cannot be worked out. */
export function sizeValue(row: MeasureRow, sizes: string[], baseSize: string, size: string): number | null {
  if (row.base === null) return null;
  const steps = sizes.indexOf(size) - sizes.indexOf(baseSize);
  if (sizes.indexOf(size) < 0 || sizes.indexOf(baseSize) < 0) return null;
  return row.base + steps * (row.grade ?? 0);
}

/** The measurements the drawing should use: the chart's own numbers where they are sensible, the standard ones elsewhere. */
export function drawingDims(kind: Kind, gender: Gender, fit: Fit, f: Features, rows: MeasureRow[]): Dims {
  const dims = standardDims(kind === 'other' ? 'tee' : kind, gender, fit, f);
  for (const row of rows) {
    if (!row.key || row.base === null || !Number.isFinite(row.base)) continue;
    const standard = dims[row.key];
    // A typing slip should not turn the drawing inside out.
    dims[row.key] = Math.min(Math.max(row.base, standard * 0.5), standard * 1.8);
  }
  return dims;
}
