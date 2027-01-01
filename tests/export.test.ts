import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { blankPack, examplePack } from '@/lib/build';
import { fileName, packWorkbook } from '@/lib/export';
import { bundledRates } from '@/lib/rates';
import type { TechPack } from '@/lib/types';
import { STYLES } from '@/lib/xlsx';
import { xmlProblem } from './helpers/xml';

const rates = bundledRates();
const day = new Date('2027-01-02T10:00:00Z');

function open(pack: TechPack, pictures = {}) {
  const files = unzipSync(packWorkbook(pack, rates, pictures, 'https://example.test', day));
  const book = strFromU8(files['xl/workbook.xml']);
  const names = [...book.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);
  const sheet = (name: string) => strFromU8(files[`xl/worksheets/sheet${names.indexOf(name) + 1}.xml`]);
  /** The cell at an address: its formula and its value. */
  const cell = (name: string, address: string) => {
    const match = new RegExp(`<c r="${address}"[^>]*?(?:/>|>(.*?)</c>)`).exec(sheet(name));
    if (!match) return null;
    const inner = match[1] ?? '';
    return {
      f: /<f>(.*?)<\/f>/.exec(inner)?.[1]?.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') ?? null,
      v: /<v>(.*?)<\/v>/.exec(inner)?.[1] ?? /<t [^>]*>(.*?)<\/t>/.exec(inner)?.[1] ?? null,
      style: STYLES[Number(/ s="(\d+)"/.exec(match[0])?.[1] ?? 0)],
    };
  };
  return { files, names, sheet, cell };
}

describe('the tech pack as a spreadsheet', () => {
  const pack = examplePack(day);
  const book = open(pack);

  it('has a sheet for each part of the tech pack', () => {
    expect(book.names).toEqual(['Style', 'Drawing', 'Materials', 'Measurements', 'Artwork', 'Construction', 'Labels and packing', 'Sample check', 'To confirm']);
  });

  it('writes well-formed XML, whatever the person typed', () => {
    const odd = examplePack(day);
    odd.style.name = 'Tee <script>alert("x")</script> & co \u0001';
    odd.style.description = 'Line one\nLine two';
    odd.materials[0].description = "=HYPERLINK(\"http://x\",\"y\") ' < > &";
    odd.colours[0].name = '"Quoted" & <angled>';
    odd.checks[0].text = ']]> <!-- -->';
    const files = unzipSync(packWorkbook(odd, rates, {}, 'https://example.test/?a=1&b=2', day));
    for (const [name, data] of Object.entries(files)) {
      if (name.endsWith('.xml') || name.endsWith('.rels')) expect(xmlProblem(strFromU8(data)), name).toBe('');
    }
  });

  it('never lets typed text become a formula', () => {
    const odd = examplePack(day);
    odd.style.name = '=1+1';
    odd.materials[0].part = '+cmd|calc';
    const b = open(odd);
    expect(b.cell('Style', 'B4')).toMatchObject({ f: null, v: '=1+1' });
    expect(b.sheet('Style')).toContain('<c r="B4" s="4" t="inlineStr">');
    expect(b.cell('Materials', 'A6')).toMatchObject({ f: null, v: '+cmd|calc' });
  });

  it('adds up the quantities with formulas, and stores the answers too', () => {
    // Row 17 is the header of the size breakdown, row 18 the one colour, row 19 the totals.
    expect(book.cell('Style', 'A18')!.v).toBe('Washed black');
    expect(book.cell('Style', 'C18')).toMatchObject({ v: '10', style: 'inputNumber' });
    expect(book.cell('Style', 'H18')).toMatchObject({ f: 'SUM(C18:G18)', v: '75' });
    expect(book.cell('Style', 'C19')).toMatchObject({ f: 'SUM(C18:C18)', v: '10' });
    expect(book.cell('Style', 'H19')).toMatchObject({ f: 'SUM(H18:H18)', v: '75' });
  });

  it('keeps a number format on empty quantity cells, so typed numbers still add up', () => {
    const empty = open(blankPack('tee', day));
    expect(empty.cell('Style', 'C18')).toMatchObject({ v: null, style: 'inputNumber' });
    expect(empty.cell('Measurements', 'C16')).toMatchObject({ v: null, style: 'inputNumber' }); // a spare row
    expect(empty.cell('Sample check', 'C7')).toMatchObject({ v: null, style: 'inputNumber' });
  });

  it('works every size out from the measured size, the step and nothing else', () => {
    // Columns: A ref, B point, C size M, D step, E tolerance, F to J the sizes S to XXL. Row 5 is the first point.
    expect(book.cell('Measurements', 'F4')!.v).toBe('S');
    expect(book.cell('Measurements', 'J4')!.v).toBe('XXL');
    const chest = pack.measures[0];
    expect(book.cell('Measurements', 'A5')!.v).toBe('A');
    expect(book.cell('Measurements', 'C5')!.v).toBe(String(chest.base));
    expect(book.cell('Measurements', 'F5')).toMatchObject({ f: 'IF($C5="","",$C5+(-1)*$D5)', v: String(chest.base! - chest.grade!) });
    expect(book.cell('Measurements', 'G5')).toMatchObject({ f: 'IF($C5="","",$C5+(0)*$D5)', v: String(chest.base) });
    expect(book.cell('Measurements', 'J5')).toMatchObject({ f: 'IF($C5="","",$C5+(3)*$D5)', v: String(chest.base! + 3 * chest.grade!) });
  });

  it('follows the measured size when it is not M', () => {
    const xl = open({ ...pack, baseSize: 'XL' });
    expect(xl.cell('Measurements', 'C4')!.v).toBe('Size XL');
    expect(xl.cell('Measurements', 'F5')!.f).toBe('IF($C5="","",$C5+(-3)*$D5)');
    expect(xl.cell('Measurements', 'I5')!.f).toBe('IF($C5="","",$C5+(0)*$D5)');
    expect(xl.cell('Sample check', 'B4')!.v).toBe('XL');
  });

  it('checks a sample against the chart', () => {
    expect(book.cell('Sample check', 'B4')).toMatchObject({ v: 'M', style: 'input' });
    expect(book.cell('Sample check', 'A7')!.f).toBe('IF(Measurements!B5="","",Measurements!B5)');
    expect(book.cell('Sample check', 'B7')!.f).toBe('IF(Measurements!C5="","",INDEX(Measurements!F5:J5,MATCH($B$4,Measurements!$F$4:$J$4,0)))');
    expect(book.cell('Sample check', 'D7')!.f).toBe('IF(OR(B7="",C7=""),"",ROUND(C7-B7,2))');
    expect(book.cell('Sample check', 'E7')!.f).toBe('IF(Measurements!E5="","",Measurements!E5)');
    expect(book.cell('Sample check', 'F7')!.f).toBe('IF(OR(D7="",E7=""),"",IF(ABS(D7)<=E7,"Pass","Fail"))');
  });

  it('puts the main fabric first in the materials, built from the fabric fields', () => {
    expect(book.cell('Materials', 'A5')!.v).toBe('Main fabric');
    expect(book.cell('Materials', 'B5')!.v).toBe('Brushed fleece, 80% cotton, 20% polyester');
    expect(book.cell('Materials', 'C5')!.v).toBe('Washed black');
    expect(book.cell('Materials', 'D5')!.v).toBe('320 gsm');
    expect(book.cell('Materials', 'A6')!.v).toBe('Rib');
  });

  it('writes inches when the pack is in inches', () => {
    const inches = open({ ...pack, unit: 'in' });
    expect(inches.sheet('Measurements')).toContain('Measurements, in inches');
    expect(inches.cell('Measurements', 'C5')!.v).toBe(String(Math.round((pack.measures[0].base! / 2.54) * 8) / 8));
    expect(inches.cell('Artwork', 'E4')!.v).toBe('Width, in');
  });

  it('adds the cost estimate only when there is a price', () => {
    expect(book.names).not.toContain('Cost estimate');
    const priced = examplePack(day);
    priced.cost = { ...priced.cost, to: 'us', price: 9.5, freight: 450, qty: 150 };
    const b = open(priced);
    expect(b.names.at(-1)).toBe('Cost estimate');
    const costSheet = b.sheet('Cost estimate');
    expect(costSheet).toContain('United States');
    expect(costSheet).toContain('Hoodie or sweatshirt, mostly cotton (HS 6110.20)');
    expect(costSheet).toContain('<v>2288.99</v>');
    expect(costSheet).toContain('<v>15.26</v>');
    expect(costSheet).toContain('rates checked on 1 January 2027');
    expect(costSheet).not.toContain('VAT');
  });

  it('shows the sales tax apart from the landed cost where there is one', () => {
    const priced = examplePack(day);
    priced.cost = { ...priced.cost, to: 'uk', price: 10, freight: 200, qty: 100 };
    const costSheet = open(priced).sheet('Cost estimate');
    expect(costSheet).toContain('VAT to pay at the border, 20%');
    expect(costSheet).toContain('<v>1200</v>'); // landed cost
    expect(costSheet).toContain('<v>240</v>'); // VAT
    expect(costSheet).not.toContain('US customs fees');
  });

  it('leaves out the list of checks when there are none', () => {
    expect(open({ ...pack, checks: [] }).names).not.toContain('To confirm');
  });

  it('places the drawing and the photo on the drawing sheet', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const b = open(pack, { drawing: { data: png, width: 1060, height: 640 }, photo: { data: jpg, width: 900, height: 1200 } });
    const drawing = strFromU8(b.files['xl/drawings/drawing1.xml']);
    expect(drawing).toContain(`<xdr:ext cx="${1060 * 9525}" cy="${640 * 9525}"/>`);
    expect(drawing).toContain(`<xdr:ext cx="${330 * 9525}" cy="${440 * 9525}"/>`); // the photo, scaled to 440 high
    expect(b.sheet('Drawing')).toContain('Reference photo');
    const rows = [...drawing.matchAll(/<xdr:row>(\d+)<\/xdr:row>/g)].map((m) => Number(m[1]));
    expect(rows[0]).toBe(3);
    expect(rows[1]).toBeGreaterThan(3 + 640 / 20); // the photo starts below the drawing
    // Without pictures the sheet asks for a drawing instead.
    expect(book.sheet('Drawing')).toContain('Paste the front and back drawing here');
    expect(book.files['xl/drawings/drawing1.xml']).toBeUndefined();
  });

  it('writes a pack with no colours, no artwork and a garment it cannot draw', () => {
    const bare = blankPack('other', day);
    bare.colours = [];
    bare.materials = [];
    bare.labels = [];
    const b = open(bare);
    expect(b.names).toContain('Measurements');
    expect(b.cell('Style', 'H18')).toMatchObject({ f: 'SUM(C18:G18)', v: '0' });
    expect(b.cell('Measurements', 'F5')).toMatchObject({ f: 'IF($C5="","",$C5+(-1)*$D5)', v: '' });
  });

  it('handles a long run of sizes', () => {
    const many = { ...blankPack('tee', day), sizes: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL', '7XL'] };
    many.colours = [{ id: 'c', name: 'Black', hex: '#000000', pantone: '', qty: Object.fromEntries(many.sizes.map((s) => [s, 1])) }];
    const b = open(many);
    expect(b.cell('Style', 'O18')).toMatchObject({ f: 'SUM(C18:N18)', v: '12' });
    expect(b.cell('Measurements', 'Q4')!.v).toBe('7XL');
    expect(b.cell('Sample check', 'B7')!.f).toContain('Measurements!F5:Q5');
  });
});

describe('the name of the file', () => {
  it('comes from the style name', () => {
    expect(fileName(examplePack(day))).toBe('heavy-fleece-hoodie-tech-pack');
  });
  it('falls back to the garment, and copes with odd characters', () => {
    const pack = blankPack('tee', day);
    expect(fileName(pack)).toBe('t-shirt-short-sleeves-crew-neck-tech-pack');
    pack.style.name = '  ../../Été №5 <b>  ';
    expect(fileName(pack)).toBe('ete-no5-b-tech-pack');
    pack.style.name = '???';
    pack.style.garment = '';
    expect(fileName(pack)).toBe('garment-tech-pack');
    pack.style.name = 'x'.repeat(200);
    expect(fileName(pack).length).toBeLessThanOrEqual(60);
  });
});
