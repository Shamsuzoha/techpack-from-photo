import { describe, expect, it } from 'vitest';
import { blankPack, examplePack } from '@/lib/build';
import { WASTE, averageFabric, fabricPerPiece, packFabric } from '@/lib/fabric';
import { defaultFeatures, standardDims } from '@/lib/presets';

const day = new Date('2027-01-02T10:00:00Z');

describe('fabric for one piece', () => {
  it('follows the rule of thumb for a T-shirt', () => {
    const f = defaultFeatures('tee');
    const d = standardDims('tee', 'men', 'regular', f);
    const use = fabricPerPiece('tee', f, d, 180)!;
    const expected = ((d.length + d.sleeve + 10) * (d.chest + 4) * 2) / 10000 * 0.18 * (1 + WASTE);
    expect(use.kg).toBeCloseTo(expected, 6);
    expect(use.kg).toBeGreaterThan(0.2);
    expect(use.kg).toBeLessThan(0.35);
    expect(use.note).toMatch(/body length \+ sleeve length/);
  });

  it('counts the hood and the pocket of a hoodie, and a second layer in a lined hood', () => {
    const f = defaultFeatures('hoodie');
    const d = standardDims('hoodie', 'men', 'regular', f);
    const plain = fabricPerPiece('hoodie', { ...f, neck: 'crew', pocket: 'none' }, d, 320)!;
    const hooded = fabricPerPiece('hoodie', f, d, 320)!;
    const lined = fabricPerPiece('hoodie', f, d, 320, true)!;
    expect(hooded.kg).toBeGreaterThan(plain.kg);
    expect(lined.kg).toBeGreaterThan(hooded.kg);
    expect(lined.kg).toBeGreaterThan(0.6);
    expect(lined.kg).toBeLessThan(1.2);
  });

  it('uses the leg for trousers', () => {
    const f = defaultFeatures('joggers');
    const d = standardDims('joggers', 'men', 'regular', f);
    const use = fabricPerPiece('joggers', f, d, 300)!;
    expect(use.kg).toBeCloseTo(((d.outseam + 8) * (d.thigh + 4) * 4) / 10000 * 0.3 * (1 + WASTE), 6);
    expect(use.note).toMatch(/outseam/);
  });

  it('takes less for a sleeveless top and more for a heavier fabric', () => {
    const f = defaultFeatures('tee');
    const d = standardDims('tee', 'men', 'regular', f);
    expect(fabricPerPiece('tee', { ...f, sleeve: 'sleeveless' }, d, 180)!.kg).toBeLessThan(fabricPerPiece('tee', f, d, 180)!.kg);
    expect(fabricPerPiece('tee', f, d, 240)!.kg).toBeCloseTo(fabricPerPiece('tee', f, d, 180)!.kg * (240 / 180), 6);
  });

  it('gives nothing without a weight, or for a garment it does not know', () => {
    const f = defaultFeatures('tee');
    const d = standardDims('tee', 'men', 'regular', f);
    expect(fabricPerPiece('tee', f, d, 0)).toBeNull();
    expect(fabricPerPiece('tee', f, d, Number.NaN)).toBeNull();
    expect(fabricPerPiece('other', f, d, 180)).toBeNull();
  });

  it('averages over sizes', () => {
    expect(averageFabric([{ kg: 1, note: '' }, null, { kg: 3, note: '' }])).toBe(2);
    expect(averageFabric([null])).toBeNull();
  });
});

describe('fabric for a tech pack', () => {
  it('averages evenly until quantities are filled in, then by quantity', () => {
    const pack = blankPack('tee', day);
    const even = packFabric(pack)!;
    expect(even.weighted).toBe(false);
    pack.colours[0].qty = { S: 0, M: 0, L: 0, XL: 0, XXL: 100 };
    const big = packFabric(pack)!;
    expect(big.weighted).toBe(true);
    expect(big.kg).toBeGreaterThan(even.kg);
    pack.colours[0].qty = { S: 100, M: 0, L: 0, XL: 0, XXL: 0 };
    expect(packFabric(pack)!.kg).toBeLessThan(even.kg);
  });

  it('matches the example shown on the page', () => {
    expect(packFabric(examplePack(day))!.kg).toBeCloseTo(0.96, 1);
  });

  it('gives nothing without a fabric weight or for an unknown garment', () => {
    const pack = blankPack('tee', day);
    pack.fabric.gsm = null;
    expect(packFabric(pack)).toBeNull();
    const other = blankPack('other', day);
    other.fabric.gsm = 200;
    expect(packFabric(other)).toBeNull();
  });
});
