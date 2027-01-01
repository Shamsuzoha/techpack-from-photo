import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildChart, defaultFeatures, drawingDims } from '@/lib/presets';
import { PAPER, letter, renderView, sketch } from '@/lib/sketch';
import type { ArtworkRow, DimKey, Features, Fit, Gender, Kind } from '@/lib/types';
import { FITS, GENDERS, KINDS, NECKS, OPENINGS, POCKETS, SHOULDERS, SLEEVES } from '@/lib/types';

// Set FLATS_OUT to a folder to get every drawing written there as an SVG file.
const out = process.env.FLATS_OUT;

function draw(kind: Kind, gender: Gender, fit: Fit, f: Features, art: ArtworkRow[] = []) {
  const chart = buildChart(kind, gender, fit, f);
  const dims = drawingDims(kind, gender, fit, f, chart.rows);
  const s = sketch(kind, f, dims, art);
  if (!s) return null;
  const letters: Partial<Record<DimKey, string>> = {};
  chart.rows.forEach((row, i) => { if (row.key) letters[row.key] = letter(i); });
  return { chart, front: renderView(s.front, s.box, PAPER, letters), back: renderView(s.back, s.box, PAPER, letters), s };
}

const art = (placement: ArtworkRow['placement'], width: number | null = null, height: number | null = null): ArtworkRow =>
  ({ id: placement, placement, description: '', method: 'Screen print', width, height, position: '', colours: '', file: '' });

describe('flat drawings', () => {
  it('draws every garment type with its usual features', () => {
    for (const kind of KINDS) {
      const result = draw(kind, 'unisex', 'regular', defaultFeatures(kind), [art('front-centre', 28, 12), art('back-centre'), art('left-sleeve'), art('left-leg')]);
      if (kind === 'other') { expect(result).toBeNull(); continue; }
      expect(result).not.toBeNull();
      for (const view of [result!.front, result!.back]) {
        expect(view.svg).not.toMatch(/NaN|undefined|Infinity/);
        expect(view.height).toBeGreaterThan(150);
        expect(view.height).toBeLessThan(1400);
      }
      if (out) {
        mkdirSync(out, { recursive: true });
        writeFileSync(`${out}/${kind}-front.svg`, result!.front.svg);
        writeFileSync(`${out}/${kind}-back.svg`, result!.back.svg);
      }
    }
    if (out) {
      const extra: [string, Kind, Gender, Fit, Partial<Features>][] = [
        ['x1-hoodie-relaxed-drop', 'hoodie', 'unisex', 'relaxed', { shoulder: 'drop' }],
        ['x2-sweatshirt-raglan', 'sweatshirt', 'men', 'regular', { shoulder: 'raglan' }],
        ['x3-tee-v-women', 'tee', 'women', 'slim', { neck: 'v' }],
        ['x4-sweatshirt-mock-halfzip', 'sweatshirt', 'men', 'regular', { neck: 'mock', opening: 'half-zip' }],
        ['x5-hoodie-kids', 'hoodie', 'kids', 'regular', {}],
        ['x6-tee-oversized-pocket', 'tee', 'men', 'oversized', { shoulder: 'drop', pocket: 'chest' }],
        ['x7-joggers-open', 'joggers', 'women', 'relaxed', { cuff: 'hemmed' }],
        ['x8-tee-raglan', 'tee', 'men', 'regular', { shoulder: 'raglan' }],
      ];
      for (const [name, kind, gender, fit, change] of extra) {
        const result = draw(kind, gender, fit, { ...defaultFeatures(kind), ...change }, [art('front-centre', 26, 10)])!;
        writeFileSync(`${out}/${name}-front.svg`, result.front.svg);
        writeFileSync(`${out}/${name}-back.svg`, result.back.svg);
      }
    }
  });

  it('never produces a broken drawing, whatever the mix of features', () => {
    let count = 0;
    for (const kind of ['tee', 'hoodie', 'polo', 'sweatshirt', 'tank'] as Kind[])
      for (const neck of NECKS) for (const sleeve of SLEEVES) for (const shoulder of SHOULDERS) for (const opening of OPENINGS) for (const pocket of POCKETS)
        for (const edge of ['hemmed', 'rib'] as const) {
          const f: Features = { neck, sleeve, shoulder, cuff: edge, hem: edge, opening, pocket, drawcord: true };
          const result = draw(kind, 'unisex', 'regular', f)!;
          expect(result.front.svg + result.back.svg).not.toMatch(/NaN|undefined|Infinity/);
          count++;
        }
    expect(count).toBeGreaterThan(2000);
  });

  it('copes with every wearer and fit', () => {
    for (const kind of KINDS) for (const gender of GENDERS) for (const fit of FITS) {
      const result = draw(kind, gender, fit, defaultFeatures(kind));
      if (result) expect(result.front.svg + result.back.svg).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it('marks each point of measure in the chart on the drawing', () => {
    for (const kind of KINDS) {
      const result = draw(kind, 'men', 'regular', defaultFeatures(kind));
      if (!result) continue;
      const drawn = new Set([...result.s.front.dims, ...result.s.back.dims].map((d) => d.key));
      for (const row of result.chart.rows) expect(drawn.has(row.key as DimKey), `${kind}: ${row.key}`).toBe(true);
    }
  });

  it('keeps a typing slip from wrecking the drawing', () => {
    const f = defaultFeatures('tee');
    const chart = buildChart('tee', 'men', 'regular', f);
    chart.rows[0].base = 5000;
    chart.rows[1].base = 0.01;
    const dims = drawingDims('tee', 'men', 'regular', f, chart.rows);
    expect(dims.chest).toBeLessThan(100);
    expect(dims.length).toBeGreaterThan(30);
    expect(sketch('tee', f, dims)!.box.w).toBeLessThan(250);
  });
});
