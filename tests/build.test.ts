import { describe, expect, it } from 'vitest';
import type { Analysis } from '@/lib/analysis';
import { MAX_SIZES, blankPack, examplePack, garmentLine, mainFabricRow, missingMaterials, packFromAnalysis, parseSizes, rebase, reshape, resetChart, setSizes, totalPieces } from '@/lib/build';
import { EXAMPLE_ANALYSIS } from '@/lib/example';
import { ADULT_SIZES, KIDS_SIZES, defaultFeatures, sizeValue } from '@/lib/presets';
import type { TechPack } from '@/lib/types';
import { KINDS } from '@/lib/types';

const day = new Date('2027-01-02T10:00:00Z');
const reading = (change: Partial<Analysis> = {}): Analysis => ({ ...EXAMPLE_ANALYSIS, ...change });
const row = (pack: TechPack, key: string) => pack.measures.find((r) => r.key === key)!;
/** Every size of every point, so two packs can be compared whatever size they are measured at. */
const table = (pack: TechPack) => pack.measures.map((r) => pack.sizes.map((s) => sizeValue(r, pack.sizes, pack.baseSize, s)));

describe('a tech pack from a photo reading', () => {
  const pack = packFromAnalysis(reading(), day);

  it('takes the garment, fabric and artwork from the reading', () => {
    expect(pack.source).toBe('photo');
    expect(pack.kind).toBe('hoodie');
    expect(pack.fit).toBe('relaxed');
    expect(pack.style.name).toBe('Heavy fleece hoodie');
    expect(pack.style.garment).toBe('Pullover hoodie with kangaroo pocket');
    expect(pack.style.version).toBe('v1, 2 January 2027');
    expect(pack.fabric).toMatchObject({ name: 'Brushed fleece', composition: '80% cotton, 20% polyester', gsm: 320, fibre: 'cotton', lined: true });
    expect(pack.artwork).toHaveLength(2);
    expect(pack.artwork[0]).toMatchObject({ placement: 'front-centre', method: 'Screen print', width: 28, height: 9, file: '' });
    expect(pack.construction.map((n) => n.text)).toEqual(EXAMPLE_ANALYSIS.construction);
  });

  it('never takes measurements from the photo: they are the standard chart, and it says so', () => {
    expect(pack.sizes).toEqual(ADULT_SIZES);
    expect(pack.baseSize).toBe('M');
    expect(pack.measures.length).toBeGreaterThan(8);
    expect(pack.measures.every((r) => r.base !== null && !r.edited)).toBe(true);
    expect(pack.checks[0].text).toMatch(/standard starting chart \(unisex relaxed fit, size M\), not taken from your photo/);
  });

  it('leaves the price, freight and quantities for the person: nothing is invented', () => {
    expect(pack.cost).toMatchObject({ product: 'auto', qty: null, price: null, freight: null, sell: null });
    expect(totalPieces(pack)).toBe(0);
  });

  it('lists what the photo showed and adds the usual parts it could not show', () => {
    const parts = pack.materials.map((m) => m.part);
    expect(parts.slice(0, 3)).toEqual(['Rib', 'Drawcord', 'Eyelets']);
    expect(parts).toEqual(expect.arrayContaining(['Sewing thread', 'Neck tape', 'Main label', 'Care label', 'Bag']));
    expect(parts.filter((p) => /rib/i.test(p))).toHaveLength(1); // the rib from the photo is not doubled
    expect(parts.filter((p) => /cord/i.test(p))).toHaveLength(1);
  });

  it('asks the person to confirm what a photo cannot settle', () => {
    const texts = pack.checks.map((c) => c.text);
    expect(texts.some((t) => /guess from how the fabric looks/.test(t))).toBe(true);
    expect(texts.some((t) => /Pantone/.test(t))).toBe(true);
    expect(texts.some((t) => /Print sizes are judged by eye/.test(t))).toBe(true);
    expect(texts).toEqual(expect.arrayContaining(EXAMPLE_ANALYSIS.checks));
    expect(pack.checks.every((c) => !c.done)).toBe(true);
  });

  it('makes one colourway from the main colour, and a materials line from a second fabric colour', () => {
    const two = packFromAnalysis(reading({ colours: [{ name: 'Navy', hex: '#1b2a4a', where: 'Body' }, { name: 'Ecru', hex: '#efe8d8', where: 'Sleeves' }] }), day);
    expect(two.colours).toHaveLength(1);
    expect(two.colours[0]).toMatchObject({ name: 'Navy', hex: '#1b2a4a', pantone: '' });
    expect(Object.keys(two.colours[0].qty)).toEqual(two.sizes);
    const contrast = two.materials.find((m) => m.part === 'Contrast fabric')!;
    expect(contrast).toMatchObject({ colour: 'Ecru', placement: 'Sleeves' });
    expect(mainFabricRow(two).colour).toBe('Navy');
  });

  it('still gives a colour row when the reading has none', () => {
    const none = packFromAnalysis(reading({ colours: [] }), day);
    expect(none.colours).toHaveLength(1);
    expect(none.colours[0].name).toBe('');
  });

  it('ignores top-only details on trousers', () => {
    const joggers = packFromAnalysis(reading({ kind: 'joggers', garment_name: '', features: { ...EXAMPLE_ANALYSIS.features, neck: 'hood', pocket: 'kangaroo', cuff: 'rib', drawcord: true } }), day);
    expect(joggers.features).toMatchObject({ neck: 'crew', sleeve: 'short', pocket: 'side', cuff: 'rib', drawcord: true });
    expect(joggers.style.garment).toBe('Joggers, rib cuffs, drawcord waist');
    expect(joggers.materials.map((m) => m.part)).toContain('Elastic');
    expect(joggers.materials.map((m) => m.part)).not.toContain('Neck tape');
  });

  it('gives a garment outside the list an empty chart and says why', () => {
    const other = packFromAnalysis(reading({ kind: 'other' }), day);
    expect(other.measures.every((r) => r.base === null)).toBe(true);
    expect(other.checks[0].text).toMatch(/no standard size chart/);
  });
});

describe('a tech pack started by hand', () => {
  it('can be started for every garment type', () => {
    for (const kind of KINDS) {
      const pack = blankPack(kind, day);
      expect(pack.source).toBe('blank');
      expect(pack.features).toEqual(defaultFeatures(kind));
      expect(pack.colours).toHaveLength(1);
      expect(pack.labels.length).toBeGreaterThan(5);
      expect(pack.checks.length).toBe(3);
      expect(pack.cost.price).toBeNull();
      if (kind !== 'other') expect(pack.fabric.gsm, kind).toBeGreaterThan(100);
    }
  });

  it('writes the garment in one line', () => {
    expect(garmentLine('tee', defaultFeatures('tee'))).toBe('T-shirt, short sleeves, crew neck');
    expect(garmentLine('hoodie', defaultFeatures('hoodie'))).toBe('Hoodie, long sleeves');
    expect(garmentLine('tank', defaultFeatures('tank'))).toBe('Tank top, scoop neck');
    expect(garmentLine('tee', { ...defaultFeatures('tee'), shoulder: 'raglan', neck: 'v' })).toBe('T-shirt, short sleeves, v-neck, raglan sleeves');
    expect(garmentLine('shorts', defaultFeatures('shorts'))).toBe('Shorts, open hem, drawcord waist');
  });

  it('the example is a full pack with quantities', () => {
    const pack = examplePack(day);
    expect(pack.source).toBe('example');
    expect(totalPieces(pack)).toBe(75);
    expect(pack.cost.to).toBe('uk');
  });
});

describe('usual parts', () => {
  it('offers only what the list does not have yet', () => {
    const pack = blankPack('hoodie', day);
    expect(missingMaterials(pack, pack.materials)).toEqual([]);
    const without = pack.materials.filter((m) => m.part !== 'Drawcord' && m.part !== 'Care label');
    expect(missingMaterials(pack, without).map((m) => m.part)).toEqual(['Drawcord', 'Care label']);
  });

  it('follows the features: a zip for a zip hoodie, buttons for a polo, elastic for joggers', () => {
    expect(blankPack('zip-hoodie', day).materials.map((m) => m.part)).toContain('Zip');
    expect(blankPack('polo', day).materials.map((m) => m.part)).toContain('Buttons');
    expect(blankPack('joggers', day).materials.map((m) => m.part)).toContain('Elastic');
    expect(blankPack('tee', day).materials.map((m) => m.part)).not.toContain('Zip');
  });

  it('suggests nothing for a garment it does not know', () => {
    expect(missingMaterials(blankPack('other', day), [])).toEqual([]);
  });
});

describe('changing the shape', () => {
  it('rebuilds the chart when the fit changes', () => {
    const pack = blankPack('tee', day);
    const wider = reshape(pack, { fit: 'oversized' });
    expect(row(wider, 'chest').base).toBeGreaterThan(row(pack, 'chest').base!);
    expect(wider.fit).toBe('oversized');
    expect(pack.fit).toBe('regular'); // the old pack is untouched
  });

  it('keeps the numbers the person typed, and the points they added', () => {
    const pack = blankPack('tee', day);
    pack.measures = pack.measures.map((r) => (r.key === 'chest' ? { ...r, base: 61, edited: true } : r));
    pack.measures.push({ id: 'own', key: '', label: 'Pocket height', base: 12, grade: 0, tol: 0.5 });
    const next = reshape(pack, { fit: 'relaxed' });
    expect(row(next, 'chest').base).toBe(61);
    expect(row(next, 'length').base).not.toBe(row(pack, 'length').base);
    expect(next.measures.at(-1)).toMatchObject({ id: 'own', label: 'Pocket height', base: 12 });
    const reset = resetChart(next);
    expect(row(reset, 'chest').base).not.toBe(61);
    expect(reset.measures.at(-1)!.id).toBe('own');
  });

  it('adds and removes points of measure with the details', () => {
    const pack = blankPack('tee', day);
    const raglan = reshape(pack, { features: { shoulder: 'raglan' } });
    expect(raglan.measures.map((r) => r.key)).not.toContain('shoulder');
    const rib = reshape(pack, { features: { cuff: 'rib' } });
    expect(rib.measures.map((r) => r.key)).toEqual(expect.arrayContaining(['cuffWidth', 'cuffHeight']));
    expect(rib.features.neck).toBe('crew'); // the other details stay
  });

  it('starts from the usual details when the garment changes, and updates the one-line name', () => {
    const pack = blankPack('tee', day);
    const hoodie = reshape(pack, { kind: 'hoodie' });
    expect(hoodie.features).toEqual(defaultFeatures('hoodie'));
    expect(hoodie.style.garment).toBe('Hoodie, long sleeves');
    expect(hoodie.measures.map((r) => r.key)).toContain('hoodHeight');
  });

  it('leaves a garment name the person wrote themselves', () => {
    const pack = blankPack('tee', day);
    pack.style.garment = 'Boxy festival tee';
    expect(reshape(pack, { features: { neck: 'v' } }).style.garment).toBe('Boxy festival tee');
  });

  it('switches to children’s sizes and back, carrying quantities across by position', () => {
    const pack = blankPack('tee', day);
    pack.colours[0].qty = { S: 1, M: 2, L: 3, XL: 4, XXL: 5 };
    const kids = reshape(pack, { gender: 'kids' });
    expect(kids.sizes).toEqual(KIDS_SIZES);
    expect(kids.baseSize).toBe('8Y');
    expect(kids.colours[0].qty).toEqual({ '4Y': 1, '6Y': 2, '8Y': 3, '10Y': 4, '12Y': 5 });
    expect(totalPieces(kids)).toBe(15);
    const back = reshape(kids, { gender: 'women' });
    expect(back.sizes).toEqual(ADULT_SIZES);
    expect(totalPieces(back)).toBe(15);
  });

  it('keeps the person’s own sizes when only the fit changes', () => {
    const pack = setSizes(blankPack('tee', day), ['XS', 'S', 'M', 'L']);
    const next = reshape(pack, { fit: 'slim' });
    expect(next.sizes).toEqual(['XS', 'S', 'M', 'L']);
    expect(next.baseSize).toBe('M');
  });
});

describe('sizes', () => {
  it('reads a typed list of sizes', () => {
    expect(parseSizes('XS, S , M,,M; L\nXL')).toEqual(['XS', 'S', 'M', 'L', 'XL']);
    expect(parseSizes('')).toEqual([]);
    expect(parseSizes(Array.from({ length: 30 }, (_, i) => `s${i}`).join(','))).toHaveLength(MAX_SIZES);
    expect(parseSizes('ExtraExtraLarge')).toEqual(['ExtraExt']);
  });

  it('keeps measurements and quantities of the sizes that stay', () => {
    const pack = blankPack('tee', day);
    pack.colours[0].qty = { S: 5, M: 10, L: 10, XL: 5, XXL: 2 };
    const next = setSizes(pack, ['XS', 'S', 'M', 'L']);
    expect(next.baseSize).toBe('M');
    expect(next.colours[0].qty).toEqual({ XS: 0, S: 5, M: 10, L: 10 });
    expect(sizeValue(row(next, 'chest'), next.sizes, next.baseSize, 'L')).toBe(sizeValue(row(pack, 'chest'), pack.sizes, pack.baseSize, 'L'));
  });

  it('measures the nearest size that is left when the measured one is removed', () => {
    const pack = blankPack('tee', day);
    const next = setSizes(pack, ['L', 'XL', 'XXL']);
    expect(next.baseSize).toBe('L');
    expect(row(next, 'chest').base).toBe(sizeValue(row(pack, 'chest'), pack.sizes, 'M', 'L'));
    expect(sizeValue(row(next, 'chest'), next.sizes, next.baseSize, 'XXL')).toBe(sizeValue(row(pack, 'chest'), pack.sizes, 'M', 'XXL'));
  });

  it('copes with a run of sizes that shares nothing with the old one', () => {
    const next = setSizes(blankPack('tee', day), ['36', '38', '40']);
    expect(next.sizes).toEqual(['36', '38', '40']);
    expect(next.sizes).toContain(next.baseSize);
    expect(totalPieces(next)).toBe(0);
  });

  it('does nothing for an empty or unchanged list', () => {
    const pack = blankPack('tee', day);
    expect(setSizes(pack, [])).toBe(pack);
    expect(setSizes(pack, [...pack.sizes])).toBe(pack);
  });

  it('measures another size without changing any size', () => {
    const pack = blankPack('hoodie', day);
    const next = rebase(pack, 'XL');
    expect(next.baseSize).toBe('XL');
    expect(table(next)).toEqual(table(pack));
    expect(rebase(pack, 'M')).toBe(pack);
    expect(rebase(pack, '5XL')).toBe(pack);
  });

  it('adds up the size breakdown over every colour', () => {
    const pack = blankPack('tee', day);
    pack.colours = [{ ...pack.colours[0], qty: { S: 1, M: 2 } }, { ...pack.colours[0], id: 'b', qty: { M: 3, ZZ: 99 } }];
    expect(totalPieces(pack)).toBe(6); // a quantity for a size that is not in the run is not counted
  });
});
