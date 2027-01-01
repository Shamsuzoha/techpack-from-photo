import { describe, expect, it } from 'vitest';
import { blankPack, examplePack } from '@/lib/build';
import { contactHash, quoteMessage } from '@/lib/message';
import { bundledRates, parseRates } from '@/lib/rates';
import { CB, aiEnabled, cb } from '@/lib/site';
import { PAPER, SCREEN, renderView } from '@/lib/sketch';
import { drawn, lettersOf, sheetPicture, views } from '@/lib/views';
import { xmlProblem } from './helpers/xml';

const day = new Date('2027-01-02T10:00:00Z');

describe('the rates file', () => {
  const rates = bundledRates();

  it('ships with a valid copy', () => {
    expect(rates.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(rates.products)).toEqual(expect.arrayContaining(['cotton-tee', 'synthetic-tee', 'cotton-hoodie', 'synthetic-hoodie', 'cotton-polo']));
    expect(Object.keys(rates.eu.vat)).toHaveLength(27);
  });

  it('refuses a file that is damaged or does not look like rates', () => {
    expect(parseRates(null)).toBeNull();
    expect(parseRates('<html>Not found</html>')).toBeNull();
    expect(parseRates({ ...rates, products: {} })).toBeNull();
    expect(parseRates({ ...rates, checked: 'yesterday' })).toBeNull();
    expect(parseRates({ ...rates, uk: { ...rates.uk, vat: 2000 } })).toBeNull();
    expect(parseRates({ ...rates, us: { ...rates.us, extra: -5 } })).toBeNull();
    expect(parseRates({ ...rates, eu: { ...rates.eu, vat: {} } })).toBeNull();
    const { au: _au, ...withoutAustralia } = rates;
    expect(parseRates(withoutAustralia)).toBeNull();
  });

  it('accepts the file it ships with, and one with a new product', () => {
    expect(parseRates(JSON.parse(JSON.stringify(rates)))).toEqual(rates);
    const more = { ...rates, products: { ...rates.products, 'cotton-joggers': { name: 'Joggers, mostly cotton', hs: '6103.42', us: 16.1 } } };
    expect(parseRates(more)!.products['cotton-joggers'].us).toBe(16.1);
  });
});

describe('switching the photo reader on', () => {
  it('is on with any way to reach the reader, and off without one', () => {
    expect(aiEnabled({})).toBe(false);
    expect(aiEnabled({ ANTHROPIC_API_KEY: 'k' })).toBe(true);
    expect(aiEnabled({ AI_GATEWAY_API_KEY: 'k' })).toBe(true);
    expect(aiEnabled({ ANTHROPIC_PROFILE: 'default' })).toBe(true);
    expect(aiEnabled({ TECHPACK_AI: 'anthropic' })).toBe(true);
    expect(aiEnabled({ VERCEL: '1' })).toBe(true);
    expect(aiEnabled({ TECHPACK_MOCK: '1' })).toBe(true);
  });

  it('can be switched off whatever else is set', () => {
    expect(aiEnabled({ ANTHROPIC_API_KEY: 'k', VERCEL: '1', TECHPACK_AI: 'off' })).toBe(false);
  });
});

describe('links to the business behind the tool', () => {
  it('builds addresses on its site', () => {
    expect(cb('/landed-cost-calculator/')).toBe('https://clothingbangladesh.com/landed-cost-calculator/');
    expect(CB.whatsapp).toMatch(/^https:\/\/wa\.me\/\d+$/);
    expect(CB.minimum).toBe(50);
  });

  it('writes a short note to go with a request for a quote', () => {
    const pack = examplePack(day);
    const note = quoteMessage(pack, 75, 'United Kingdom');
    expect(note).toContain('Style: Heavy fleece hoodie - Pullover hoodie with kangaroo pocket');
    expect(note).toContain('Fabric: Brushed fleece, 80% cotton, 20% polyester, 320 gsm');
    expect(note).toContain('Colours: Washed black');
    expect(note).toContain('Quantity: 75 pieces');
    expect(note).toContain('Prints or embroidery: 2');
    expect(note).toContain('Ships to: United Kingdom');
    expect(note).not.toMatch(/\n\n\n/);
    expect(note).not.toMatch(/\$|price/i); // it never quotes a price
  });

  it('leaves out what has not been filled in', () => {
    const bare = blankPack('other', day);
    bare.colours = [];
    bare.style.garment = '';
    const note = quoteMessage(bare, null, '');
    expect(note).toContain('Style: not named yet');
    expect(note).not.toMatch(/Fabric:|Colours:|Quantity:|Ships to:|Needed by:|Prints/);
    expect(note.split('\n').filter((line) => line === '')).toHaveLength(2);
  });

  it('points at the matching part of the contact page', () => {
    expect(contactHash(blankPack('tee', day))).toBe('#t-shirts');
    expect(contactHash(blankPack('polo', day))).toBe('#t-shirts');
    expect(contactHash(blankPack('zip-hoodie', day))).toBe('#hoodies');
    expect(contactHash(blankPack('joggers', day))).toBe('');
  });
});

describe('the drawing of a tech pack', () => {
  const pack = examplePack(day);

  it('gives each point of measure the letter of its row', () => {
    const letters = lettersOf(pack);
    expect(letters.chest).toBe('A');
    expect(letters.length).toBe('B');
    expect(Object.keys(letters)).toHaveLength(pack.measures.length);
    const withOwn = { ...pack, measures: [{ id: 'own', key: '' as const, label: 'Own', base: 1, grade: 0, tol: 0 }, ...pack.measures] };
    expect(lettersOf(withOwn).chest).toBe('B'); // a row the person added takes a letter too
  });

  it('draws front and back as valid SVG at any width', () => {
    const shapes = drawn(pack)!;
    for (const width of [96, 200, 340, 620, 760]) {
      for (const side of [shapes.front, shapes.back]) {
        const picture = renderView(side, shapes.box, PAPER, lettersOf(pack), width);
        expect(xmlProblem(picture.svg), `width ${width}`).toBe('');
        expect(picture.svg).not.toMatch(/NaN|undefined|Infinity/);
        expect(picture.width).toBe(width);
        expect(picture.height).toBeGreaterThan(width * 0.5);
        expect(picture.height).toBeLessThan(width * 1.6);
      }
    }
  });

  it('keeps the letters readable however small the drawing', () => {
    const shapes = drawn(pack)!;
    for (const width of [200, 340, 620]) {
      const svg = renderView(shapes.front, shapes.box, PAPER, lettersOf(pack), width).svg;
      const sizes = [...svg.matchAll(/font:600 ([\d.]+)px/g)].map((m) => Number(m[1]));
      expect(sizes.length).toBeGreaterThan(5);
      expect(Math.min(...sizes), `width ${width}`).toBeGreaterThanOrEqual(7.5);
      expect(Math.max(...sizes), `width ${width}`).toBeLessThanOrEqual(13);
    }
  });

  it('shows letters only when asked, and numbers for the artwork either way', () => {
    const lettered = views(pack, SCREEN, true, 400)!;
    const plain = views(pack, SCREEN, false, 400)!;
    expect(lettered.front.svg).toContain('>A</text>');
    expect(plain.front.svg).not.toContain('>A</text>');
    expect(plain.front.svg).toContain('>1</text>');
    expect(plain.front.svg).toContain('>2</text>');
    expect(plain.back.svg).not.toContain('>1</text>'); // both prints are on the front
  });

  it('makes one picture of both sides for the spreadsheet', () => {
    const picture = sheetPicture(pack, 520)!;
    expect(picture.width).toBe(1060);
    expect(xmlProblem(picture.svg)).toBe('');
    expect(picture.svg).toContain('>FRONT</text>');
    expect(picture.svg).toContain('>BACK</text>');
    expect(picture.svg).toContain('<svg x="540" y="0"');
    expect(picture.svg).not.toContain('var(--'); // no page colours: it is drawn outside the page
  });

  it('draws nothing for a garment it does not know', () => {
    const other = blankPack('other', day);
    expect(drawn(other)).toBeNull();
    expect(views(other, PAPER)).toBeNull();
    expect(sheetPicture(other)).toBeNull();
  });
});
