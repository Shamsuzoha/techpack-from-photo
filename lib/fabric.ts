// A rough guide to how much fabric one piece takes. Factories quote from the
// real pattern; this is the rule of thumb they start from, so a buyer can see
// why a fabric minimum turns into a piece minimum.
import { drawingDims, sizeValue } from './presets';
import type { Dims, Features, Kind, TechPack } from './types';
import { isBottom } from './types';

export const WASTE = 0.2; // about a fifth is lost between the knitted roll and the cut pieces

export interface FabricUse { kg: number; note: string }

/**
 * Kilograms of main fabric for one piece in the given measurements, waste included.
 * Tops: (body length + sleeve length + 10 cm) x (half chest + 4 cm) x 2 layers x weight.
 * Bottoms: (outseam + 8 cm) x (thigh + 4 cm) x 4 panels x weight.
 */
export function fabricPerPiece(kind: Kind, f: Features, d: Dims, gsm: number, lined = false): FabricUse | null {
  if (kind === 'other' || !(gsm > 0)) return null;
  let cm2: number;
  let note: string;
  if (isBottom(kind)) {
    cm2 = (d.outseam + 8) * (d.thigh + 4) * 4;
    note = '(outseam + 8 cm) × (thigh + 4 cm) × 4 panels × fabric weight';
  } else {
    const sleeve = f.sleeve === 'sleeveless' ? 0 : f.shoulder === 'raglan' ? d.sleeve - (d.shoulder - d.neckWidth) / 2 : d.sleeve;
    cm2 = (d.length + sleeve + 10) * (d.chest + 4) * 2;
    note = '(body length + sleeve length + 10 cm) × (half chest + 4 cm) × 2 × fabric weight';
    if (f.neck === 'hood') cm2 += (d.hoodHeight + 3) * (d.hoodWidth + 3) * 2 * (lined ? 2 : 1);
    if (f.pocket === 'kangaroo') cm2 += d.chest * 0.64 * d.length * 0.33;
  }
  const kg = (cm2 / 10000) * (gsm / 1000) * (1 + WASTE);
  return { kg, note };
}

/** The average over a run of sizes, so that a full order is not judged by its base size alone. */
export function averageFabric(perSize: (FabricUse | null)[]): number | null {
  const values = perSize.filter((v): v is FabricUse => v !== null).map((v) => v.kg);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/**
 * Fabric for one piece of a tech pack, averaged over its sizes. When the size
 * breakdown is filled in, bigger runs of a size count for more.
 */
export function packFabric(pack: TechPack): { kg: number; note: string; weighted: boolean } | null {
  if (!pack.fabric.gsm) return null;
  const base = drawingDims(pack.kind, pack.gender, pack.fit, pack.features, pack.measures);
  const pieces = (size: string) => pack.colours.reduce((sum, c) => sum + (Number(c.qty[size]) || 0), 0);
  const weighted = pack.sizes.some((size) => pieces(size) > 0);
  let total = 0;
  let weight = 0;
  let note = '';
  for (const size of pack.sizes) {
    const dims = { ...base };
    for (const row of pack.measures) {
      if (!row.key) continue;
      const value = sizeValue(row, pack.sizes, pack.baseSize, size);
      if (value !== null && value > 0) dims[row.key] = value;
    }
    const use = fabricPerPiece(pack.kind, pack.features, dims, pack.fabric.gsm, pack.fabric.lined);
    if (!use) return null;
    const w = weighted ? pieces(size) : 1;
    total += use.kg * w;
    weight += w;
    note = use.note;
  }
  return weight ? { kg: total / weight, note, weighted } : null;
}
