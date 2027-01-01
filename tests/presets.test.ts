import { describe, expect, it } from 'vitest';
import { ADULT_SIZES, KIDS_SIZES, buildChart, chartKeys, chartName, defaultFeatures, drawingDims, sizeValue, standardDims } from '@/lib/presets';
import { DIM_KEYS, FITS, GENDERS, KINDS } from '@/lib/types';

describe('standard size charts', () => {
  it('gives adults S to XXL measured at M, and children 4Y to 12Y measured at 8Y', () => {
    const adult = buildChart('tee', 'men', 'regular', defaultFeatures('tee'));
    expect(adult.sizes).toEqual(ADULT_SIZES);
    expect(adult.baseSize).toBe('M');
    const kids = buildChart('tee', 'kids', 'regular', defaultFeatures('tee'));
    expect(kids.sizes).toEqual(KIDS_SIZES);
    expect(kids.baseSize).toBe('8Y');
  });

  it('fills every point with a sensible number, for every garment, wearer and fit', () => {
    for (const kind of KINDS) for (const gender of GENDERS) for (const fit of FITS) {
      const f = defaultFeatures(kind);
      const chart = buildChart(kind, gender, fit, f);
      expect(chart.rows.map((r) => r.key)).toEqual(chartKeys(kind, f));
      expect(new Set(chart.rows.map((r) => r.id)).size).toBe(chart.rows.length);
      for (const row of chart.rows) {
        const where = `${kind} ${gender} ${fit} ${row.key}`;
        expect(row.label, where).toBeTruthy();
        expect(row.tol, where).toBeGreaterThan(0);
        expect(row.grade, where).toBeGreaterThanOrEqual(0);
        if (kind === 'other') { expect(row.base, where).toBeNull(); continue; }
        expect(row.base, where).toBeGreaterThan(0);
        expect(row.base, where).toBeLessThan(120);
        // Whole or half centimetres (quarter for the two small neck measurements).
        expect((row.base! * 4) % 1, where).toBe(0);
      }
    }
  });

  it('keeps every size positive across the whole run', () => {
    for (const kind of KINDS) for (const gender of GENDERS) {
      if (kind === 'other') continue;
      const chart = buildChart(kind, gender, 'slim', defaultFeatures(kind));
      for (const row of chart.rows) for (const size of chart.sizes) expect(sizeValue(row, chart.sizes, chart.baseSize, size), `${kind} ${gender} ${row.key} ${size}`).toBeGreaterThan(0);
    }
  });

  it('makes sizes grow, fits widen and the cuts differ the way they should', () => {
    const f = defaultFeatures('tee');
    const chest = (gender: Parameters<typeof standardDims>[1], fit: Parameters<typeof standardDims>[2]) => standardDims('tee', gender, fit, f).chest;
    expect(chest('men', 'slim')).toBeLessThan(chest('men', 'regular'));
    expect(chest('men', 'regular')).toBeLessThan(chest('men', 'relaxed'));
    expect(chest('men', 'relaxed')).toBeLessThan(chest('men', 'oversized'));
    expect(chest('women', 'regular')).toBeLessThan(chest('men', 'regular'));
    expect(chest('kids', 'regular')).toBeLessThan(chest('women', 'regular'));
    expect(chest('unisex', 'regular')).toBe(chest('men', 'regular'));
    const hoodie = standardDims('hoodie', 'men', 'regular', defaultFeatures('hoodie'));
    expect(hoodie.chest).toBeGreaterThan(chest('men', 'regular'));
    expect(hoodie.hem).toBeLessThan(hoodie.chest); // a rib hem pulls in
    const long = standardDims('longsleeve', 'men', 'regular', defaultFeatures('longsleeve'));
    expect(long.sleeve).toBeGreaterThan(standardDims('tee', 'men', 'regular', f).sleeve * 2);
  });

  it('steps a measurement from the base size, and gives nothing for a size that is not in the run', () => {
    const chart = buildChart('tee', 'men', 'regular', defaultFeatures('tee'));
    const chest = chart.rows.find((r) => r.key === 'chest')!;
    expect(sizeValue(chest, chart.sizes, 'M', 'M')).toBe(chest.base);
    expect(sizeValue(chest, chart.sizes, 'M', 'L')).toBe(chest.base! + chest.grade!);
    expect(sizeValue(chest, chart.sizes, 'M', 'S')).toBe(chest.base! - chest.grade!);
    expect(sizeValue(chest, chart.sizes, 'M', 'XXL')).toBe(chest.base! + 3 * chest.grade!);
    expect(sizeValue(chest, chart.sizes, 'M', '3XL')).toBeNull();
    expect(sizeValue({ ...chest, base: null }, chart.sizes, 'M', 'L')).toBeNull();
    expect(sizeValue({ ...chest, grade: null }, chart.sizes, 'M', 'L')).toBe(chest.base);
  });

  it('lists the points a garment needs and no others', () => {
    expect(chartKeys('tee', defaultFeatures('tee'))).toEqual(['chest', 'length', 'shoulder', 'sleeve', 'sleeveOpening', 'armhole', 'hem', 'neckWidth', 'neckRib', 'neckDrop']);
    expect(chartKeys('hoodie', defaultFeatures('hoodie'))).toEqual(['chest', 'length', 'shoulder', 'sleeve', 'cuffWidth', 'cuffHeight', 'armhole', 'hem', 'hemRib', 'hoodHeight', 'hoodWidth']);
    expect(chartKeys('tank', defaultFeatures('tank'))).not.toContain('sleeve');
    expect(chartKeys('tee', { ...defaultFeatures('tee'), shoulder: 'raglan' })).not.toContain('shoulder');
    expect(chartKeys('polo', defaultFeatures('polo'))).toContain('placket');
    expect(chartKeys('joggers', defaultFeatures('joggers'))).toEqual(['waist', 'hip', 'thigh', 'legOpening', 'inseam', 'outseam', 'frontRise', 'backRise', 'waistband', 'cuffHeight']);
    expect(chartKeys('shorts', defaultFeatures('shorts'))).not.toContain('cuffHeight');
  });

  it('names the measuring point to match the cut', () => {
    const label = (kind: Parameters<typeof buildChart>[0], change: Partial<ReturnType<typeof defaultFeatures>>, key: string) =>
      buildChart(kind, 'men', 'regular', { ...defaultFeatures(kind), ...change }).rows.find((r) => r.key === key)!.label;
    expect(label('tee', { shoulder: 'raglan' }, 'sleeve')).toBe('Sleeve length, from neck seam');
    expect(label('tee', {}, 'sleeve')).toBe('Sleeve length, from shoulder seam');
    expect(label('hoodie', {}, 'hem')).toBe('Hem width, half, relaxed');
    expect(label('sweatshirt', { opening: 'half-zip' }, 'placket')).toBe('Zip length');
    expect(label('joggers', {}, 'cuffHeight')).toBe('Leg cuff rib height');
  });

  it('gives the drawing every dimension, whatever the chart holds', () => {
    for (const kind of KINDS) {
      const f = defaultFeatures(kind);
      const dims = drawingDims(kind, 'men', 'regular', f, buildChart(kind, 'men', 'regular', f).rows);
      for (const key of DIM_KEYS) expect(dims[key], `${kind} ${key}`).toBeGreaterThan(0);
    }
  });

  it('says which chart it is in plain words', () => {
    expect(chartName('men', 'regular', 'M')).toBe("men's regular fit, size M");
    expect(chartName('kids', 'relaxed', '8Y')).toBe("kids' relaxed fit, size 8Y");
  });
});
