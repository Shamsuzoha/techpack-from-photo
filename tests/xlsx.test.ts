import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { STYLES, colName, esc, ref, workbook } from '@/lib/xlsx';
import { xmlProblem } from './helpers/xml';

const meta = { title: 'Test & <check>', creator: 'Vitest', created: new Date('2027-01-02T03:04:05.678Z') };
const open = (bytes: Uint8Array) => Object.fromEntries(Object.entries(unzipSync(bytes)).map(([name, data]) => [name, data]));
const text = (files: Record<string, Uint8Array>, name: string) => strFromU8(files[name]);

describe('cell addresses', () => {
  it('names columns the way a spreadsheet does', () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(colName)).toEqual(['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
    expect(ref(0, 0)).toBe('A1');
    expect(ref(27, 9)).toBe('AB10');
  });
});

describe('text made safe for XML', () => {
  it('escapes the special characters and drops the ones XML forbids', () => {
    expect(esc('Tom & "Jerry" <b>')).toBe('Tom &amp; &quot;Jerry&quot; &lt;b&gt;');
    expect(esc('a\u0000b\u0008c\u001fd')).toBe('abcd');
    expect(esc('line one\nline two\ttab')).toBe('line one\nline two\ttab');
    expect(esc('Größe 38, côté, サイズ')).toBe('Größe 38, côté, サイズ');
  });
});

describe('the workbook', () => {
  const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  const photo = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const bytes = workbook([
    { name: 'One', cols: [10, 20], rows: [['Title', { v: 5, s: 'inputNumber' }], [], [{ v: 'a < b & c', s: 'input' }, { f: 'SUM(B1:B1)', v: 5, s: 'fixedNumber' }, { f: 'IF(B1="","",B1)', v: '', s: 'fixed' }], [{ v: null, s: 'inputNumber' }, '', null, undefined]], merges: ['A1:B1'], heights: { 0: 30 } },
    { name: 'Pictures: front/back [v1]*?', cols: [9], rows: [['Drawing']], pictures: [{ data: picture, type: 'png', col: 0, row: 2, width: 400, height: 300, name: 'Front & back' }, { data: photo, type: 'jpeg', col: 0, row: 20, width: 200, height: 250, name: 'Photo' }], onePage: true },
    { name: 'Three', cols: [9], rows: [['x']], pictures: [{ data: picture, type: 'png', col: 1, row: 1, width: 10, height: 10, name: 'Again' }], landscape: false },
  ], meta);
  const files = open(bytes);

  it('is a zip that starts with the list of content types', () => {
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(Object.keys(files)[0]).toBe('[Content_Types].xml');
  });

  it('holds every part a spreadsheet program looks for', () => {
    expect(Object.keys(files).sort()).toEqual([
      '[Content_Types].xml', '_rels/.rels', 'docProps/app.xml', 'docProps/core.xml',
      'xl/_rels/workbook.xml.rels', 'xl/drawings/_rels/drawing1.xml.rels', 'xl/drawings/_rels/drawing2.xml.rels', 'xl/drawings/drawing1.xml', 'xl/drawings/drawing2.xml',
      'xl/media/image1.png', 'xl/media/image2.jpeg', 'xl/media/image3.png', 'xl/styles.xml', 'xl/workbook.xml',
      'xl/worksheets/_rels/sheet2.xml.rels', 'xl/worksheets/_rels/sheet3.xml.rels', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml',
    ].sort());
  });

  it('writes well-formed XML in every part', () => {
    for (const name of Object.keys(files)) {
      if (!name.endsWith('.xml') && !name.endsWith('.rels')) continue;
      expect(xmlProblem(text(files, name)), name).toBe('');
    }
  });

  it('declares a content type for every part and a target for every relationship', () => {
    const types = text(files, '[Content_Types].xml');
    for (const name of Object.keys(files)) {
      if (name === '[Content_Types].xml') continue;
      const extension = name.split('.').pop()!;
      const declared = types.includes(`PartName="/${name}"`) || types.includes(`Extension="${extension}"`);
      expect(declared, name).toBe(true);
    }
    const targets = (relsPath: string, base: string) => [...text(files, relsPath).matchAll(/Target="([^"]+)"/g)].map((m) => new URL(m[1], `file:///${base}`).pathname.slice(1));
    for (const target of targets('_rels/.rels', '')) expect(files[target], target).toBeDefined();
    for (const target of targets('xl/_rels/workbook.xml.rels', 'xl/')) expect(files[target], target).toBeDefined();
    for (const target of targets('xl/worksheets/_rels/sheet2.xml.rels', 'xl/worksheets/')) expect(files[target], target).toBeDefined();
    for (const target of targets('xl/drawings/_rels/drawing1.xml.rels', 'xl/drawings/')) expect(files[target], target).toBeDefined();
    for (const target of targets('xl/drawings/_rels/drawing2.xml.rels', 'xl/drawings/')) expect(files[target], target).toBeDefined();
  });

  it('keeps pictures byte for byte', () => {
    expect([...files['xl/media/image1.png']]).toEqual([...picture]);
    expect([...files['xl/media/image2.jpeg']]).toEqual([...photo]);
  });

  it('writes text, numbers, formulas and empty styled cells', () => {
    const sheet = text(files, 'xl/worksheets/sheet1.xml');
    expect(sheet).toContain('<c r="A1" t="inlineStr"><is><t xml:space="preserve">Title</t></is></c>');
    expect(sheet).toContain(`<c r="B1" s="${STYLES.indexOf('inputNumber')}"><v>5</v></c>`);
    expect(sheet).toContain('a &lt; b &amp; c');
    expect(sheet).toContain(`<c r="B3" s="${STYLES.indexOf('fixedNumber')}"><f>SUM(B1:B1)</f><v>5</v></c>`);
    expect(sheet).toContain(`<c r="C3" s="${STYLES.indexOf('fixed')}" t="str"><f>IF(B1=&quot;&quot;,&quot;&quot;,B1)</f><v></v></c>`);
    expect(sheet).toContain(`<row r="4"><c r="A4" s="${STYLES.indexOf('inputNumber')}"/></row>`);
    expect(sheet).not.toContain('<row r="2"'); // an empty row is left out
    expect(sheet).toContain('<row r="1" ht="30" customHeight="1">');
    expect(sheet).toContain('<mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>');
    expect(sheet).not.toContain('<drawing');
  });

  it('puts the parts of a sheet in the order the format demands', () => {
    const sheet = text(files, 'xl/worksheets/sheet2.xml');
    const order = ['<sheetPr>', '<sheetViews>', '<sheetFormatPr', '<cols>', '<sheetData>', '<pageMargins', '<pageSetup', '<drawing r:id="rId1"/>'].map((part) => sheet.indexOf(part));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(sheet).toContain('fitToHeight="1"');
    expect(text(files, 'xl/worksheets/sheet1.xml')).toContain('orientation="landscape" fitToWidth="1" fitToHeight="0"');
    expect(text(files, 'xl/worksheets/sheet3.xml')).toContain('orientation="portrait"');
  });

  it('cleans sheet names and keeps them short', () => {
    const book = text(files, 'xl/workbook.xml');
    expect(book).toContain('<sheet name="One" sheetId="1" r:id="rId1"/>');
    expect(book).toContain('<sheet name="Pictures  front back  v1   " sheetId="2" r:id="rId2"/>');
    expect(book).toContain('fullCalcOnLoad="1"');
  });

  it('anchors each picture at its cell with its size', () => {
    const drawing = text(files, 'xl/drawings/drawing1.xml');
    expect(drawing).toContain('<xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="3810000" cy="2857500"/>');
    expect(drawing).toContain('name="Front &amp; back"');
    expect(drawing).toContain('r:embed="rId1"');
    expect(drawing).toContain('r:embed="rId2"');
    expect(text(files, 'xl/drawings/_rels/drawing2.xml.rels')).toContain('Target="../media/image3.png"');
  });

  it('records the title and the time it was made', () => {
    const core = text(files, 'docProps/core.xml');
    expect(core).toContain('<dc:title>Test &amp; &lt;check&gt;</dc:title>');
    expect(core).toContain('2027-01-02T03:04:05Z');
  });

  it('declares as many cell styles as it names', () => {
    const styles = text(files, 'xl/styles.xml');
    const block = styles.slice(styles.indexOf('<cellXfs'), styles.indexOf('</cellXfs>'));
    expect(block).toContain(`<cellXfs count="${STYLES.length}">`);
    expect(block.match(/<xf /g)).toHaveLength(STYLES.length);
    for (const [tag, n] of [['fonts', 6], ['fills', 4], ['borders', 2]] as const) {
      expect(styles).toContain(`<${tag} count="${n}">`);
      const part = styles.slice(styles.indexOf(`<${tag} `), styles.indexOf(`</${tag}>`));
      expect(part.match(new RegExp(`<${tag.slice(0, -1)}>|<${tag.slice(0, -1)} `, 'g'))).toHaveLength(n);
    }
    // No style may point at a font, fill or border that is not there.
    for (const m of block.matchAll(/fontId="(\d+)" fillId="(\d+)" borderId="(\d+)"/g)) {
      expect(Number(m[1])).toBeLessThan(6);
      expect(Number(m[2])).toBeLessThan(4);
      expect(Number(m[3])).toBeLessThan(2);
    }
  });
});
