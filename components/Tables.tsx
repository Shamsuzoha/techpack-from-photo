'use client';
// The parts of the tech pack that are lists: one row per colour, measurement, print, part or note.
import { useEffect, useState } from 'react';
import { artwork, check, colour, label, mainFabricRow, material, missingMaterials, note, packChartName, parseSizes, rebase, resetChart, setSizes, totalPieces } from '@/lib/build';
import { sizeValue } from '@/lib/presets';
import { CB } from '@/lib/site';
import { letter } from '@/lib/sketch';
import type { ArtworkRow, LabelRow, MaterialRow, MeasureRow, Method, NoteRow, Placement, TechPack, Unit } from '@/lib/types';
import { METHODS, PLACEMENTS, PLACEMENT_NAMES, uid } from '@/lib/types';
import { format } from '@/lib/units';
import type { Update } from './Editor';
import { Section } from './Editor';
import type { Column } from './Fields';
import { Field, LengthInput, NumberInput, Rows, Select, TextArea, TextInput } from './Fields';

const MAX_ROWS = 40;
type ListKey = 'materials' | 'artwork' | 'construction' | 'labels' | 'checks' | 'colours' | 'measures';

/** Add, change and remove rows of one list of the tech pack. */
function list<K extends ListKey>(update: Update, key: K) {
  type Row = TechPack[K][number];
  const map = (change: (rows: Row[]) => Row[]) => update((p) => ({ ...p, [key]: change(p[key] as Row[]) }) as TechPack);
  return {
    set: (id: string, patch: Partial<Row>) => map((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row))),
    remove: (id: string) => map((rows) => rows.filter((row) => row.id !== id)),
    add: (row: Row) => map((rows) => (rows.length >= MAX_ROWS ? rows : [...rows, row])),
  };
}

// ---------------------------------------------------------------- colours, sizes and quantities

function SizesField({ pack, update }: { pack: TechPack; update: Update }) {
  const shown = pack.sizes.join(', ');
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const sizes = parseSizes(text);
    if (sizes.length) update((p) => setSizes(p, sizes));
    else setText(shown);
  };
  return (
    <Field label="Sizes" help="Smallest first, with commas between them. Sizes you keep hold on to their numbers.">
      {(id) => <input id={id} type="text" value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} maxLength={120} autoComplete="off" />}
    </Field>
  );
}

export function Colours({ pack, update, quoteLinks }: { pack: TechPack; update: Update; quoteLinks: boolean }) {
  const rows = list(update, 'colours');
  const total = totalPieces(pack);
  const sum = (size: string) => pack.colours.reduce((n, c) => n + (Number(c.qty[size]) || 0), 0);
  return (
    <Section id="colours" n={4} title="Colours, sizes and quantities" intro="One row for each colour the garment comes in. Rough quantities are enough for a quote: the split between sizes can change later.">
      <div className="row-tools"><div className="grow"><SizesField pack={pack} update={update} /></div></div>
      <div className="table edit">
        <table>
          <caption className="vh">Quantity of each colour in each size</caption>
          <thead>
            <tr>
              <th scope="col">Colour</th>
              <th scope="col">Pantone</th>
              {pack.sizes.map((size) => <th key={size} scope="col" className="num">{size}</th>)}
              <th scope="col" className="num">Total</th>
              <th scope="col" className="x"><span className="vh">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {pack.colours.map((c, i) => (
              <tr key={c.id}>
                <td className="w">
                  <div className="pair">
                    <input type="color" value={/^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : '#8a8a8a'} onChange={(e) => rows.set(c.id, { hex: e.target.value })} aria-label={`Colour ${i + 1}, on-screen shade`} title="On-screen shade, as a reminder only" />
                    <TextInput value={c.name} onChange={(name) => rows.set(c.id, { name })} aria-label={`Colour ${i + 1}, name`} placeholder="Colour name" maxLength={60} />
                  </div>
                </td>
                <td className="m"><TextInput value={c.pantone} onChange={(pantone) => rows.set(c.id, { pantone })} aria-label={`Colour ${i + 1}, Pantone code`} placeholder="Such as 19-4005 TCX" maxLength={40} /></td>
                {pack.sizes.map((size) => (
                  <td key={size} className="n">
                    <NumberInput whole value={c.qty[size] || null} onChange={(n) => rows.set(c.id, { qty: { ...c.qty, [size]: Math.min(n ?? 0, 1_000_000) } })} aria-label={`${c.name || `Colour ${i + 1}`}, size ${size}, pieces`} />
                  </td>
                ))}
                <td className="calc-cell">{pack.sizes.reduce((n, size) => n + (Number(c.qty[size]) || 0), 0)}</td>
                <td className="x"><button type="button" className="icon" onClick={() => rows.remove(c.id)} aria-label={`Remove colour ${i + 1}`} title="Remove this colour">×</button></td>
              </tr>
            ))}
            {pack.colours.length === 0 ? <tr><td colSpan={pack.sizes.length + 4} className="dim">No colours yet.</td></tr> : null}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>Total pieces</th>
              {pack.sizes.map((size) => <td key={size} className="calc-cell">{sum(size)}</td>)}
              <td className="calc-cell">{total}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="under">
        <button type="button" className="add" onClick={() => rows.add(colour('', '#8a8a8a', pack.sizes))}>+ Add a colour</button>
        <p className="small">A screen cannot show the true shade. Give the factory a Pantone code or a fabric swatch.{quoteLinks ? ` ${CB.name} makes from ${CB.minimum} pieces per design.` : ''}</p>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- measurements

export function Measurements({ pack, update }: { pack: TechPack; update: Update }) {
  const { unit, sizes, baseSize } = pack;
  const rows = list(update, 'measures');
  const touch = (id: string, patch: Partial<MeasureRow>) => rows.set(id, { ...patch, edited: true });
  const changed = pack.measures.filter((row) => row.key && row.edited).length;
  const others = sizes.filter((size) => size !== baseSize);
  const unitName = unit === 'cm' ? 'cm' : 'in';
  return (
    <Section
      id="measurements" n={5} title="Measurements"
      intro={pack.kind === 'other'
        ? 'There is no standard chart for this garment. Lay one you like flat, measure it without stretching, and type the numbers in.'
        : <>These are a standard {packChartName(pack)} chart. {pack.source === 'photo' ? <strong>They are not measured from your photo: a photo has no scale.</strong> : null} Lay a garment that fits the way you want flat, measure it without stretching, and correct size {baseSize}. The other sizes follow.</>}
    >
      <div className="row-tools">
        <fieldset>
          <legend>Units</legend>
          <div className="seg">
            {(['cm', 'in'] as Unit[]).map((u) => (
              <label key={u}><input type="radio" name="unit" checked={unit === u} onChange={() => update((p) => ({ ...p, unit: u }))} />{u === 'cm' ? 'Centimetres' : 'Inches'}</label>
            ))}
          </div>
        </fieldset>
        <Field label="Size you measured">
          {(id) => <Select id={id} value={baseSize} options={sizes.map((size) => [size, size] as const)} onChange={(size) => update((p) => rebase(p, size))} />}
        </Field>
        {changed ? (
          <p className="small grow">You have changed {changed} {changed === 1 ? 'row' : 'rows'}. They stay as they are when you change the shape. <button type="button" className="link" onClick={() => update(resetChart)}>Put the standard chart back</button></p>
        ) : null}
      </div>
      <div className="table edit">
        <table>
          <caption className="vh">Points of measure, in {unit === 'cm' ? 'centimetres' : 'inches'}</caption>
          <thead>
            <tr>
              <th scope="col" className="ref">Ref</th>
              <th scope="col">Point of measure</th>
              <th scope="col" className="num">Size {baseSize}, {unitName}</th>
              <th scope="col" className="num">Step per size</th>
              <th scope="col" className="num">Tolerance, ±</th>
              {others.map((size) => <th key={size} scope="col" className="num">{size}</th>)}
              <th scope="col" className="x"><span className="vh">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {pack.measures.map((row, i) => (
              <tr key={row.id}>
                <td className="ref"><span className="badge">{letter(i)}</span></td>
                <td className="w"><TextInput value={row.label} onChange={(text) => touch(row.id, { label: text })} aria-label={`${letter(i)}, point of measure`} maxLength={80} /></td>
                <td className="n"><LengthInput cm={row.base} unit={unit} onChange={(base) => touch(row.id, { base })} aria-label={`${row.label || letter(i)}, size ${baseSize}`} /></td>
                <td className="n"><LengthInput cm={row.grade} unit={unit} onChange={(grade) => touch(row.id, { grade })} aria-label={`${row.label || letter(i)}, step per size`} /></td>
                <td className="n"><LengthInput cm={row.tol} unit={unit} onChange={(tol) => touch(row.id, { tol })} aria-label={`${row.label || letter(i)}, tolerance`} /></td>
                {others.map((size) => <td key={size} className="calc-cell">{format(sizeValue(row, sizes, baseSize, size), unit) || '–'}</td>)}
                <td className="x"><button type="button" className="icon" onClick={() => rows.remove(row.id)} aria-label={`Remove ${row.label || `row ${letter(i)}`}`} title="Remove this row">×</button></td>
              </tr>
            ))}
            {pack.measures.length === 0 ? <tr><td colSpan={others.length + 6} className="dim">No measurements yet.</td></tr> : null}
          </tbody>
        </table>
      </div>
      <div className="under">
        <button type="button" className="add" onClick={() => rows.add({ id: uid(), key: '', label: '', base: null, grade: null, tol: unit === 'cm' ? 1 : 1.27, edited: true })}>+ Add a point of measure</button>
        <p className="small">Widths are measured flat, edge to edge, so they are half of the way round. {unit === 'in' ? 'Inches are shown to the nearest eighth.' : ''}</p>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- artwork

export function Artwork({ pack, update }: { pack: TechPack; update: Update }) {
  const rows = list(update, 'artwork');
  const unit = pack.unit;
  const columns: Column<ArtworkRow>[] = [
    { head: 'No.', cls: 'ref', cell: (_, i) => <span className="badge sq">{i + 1}</span> },
    { head: 'Where', cls: 'm h', cell: (r, i) => <Select<Placement> value={r.placement} options={PLACEMENTS.map((p) => [p, PLACEMENT_NAMES[p]] as const)} onChange={(placement) => rows.set(r.id, { placement })} aria-label={`Artwork ${i + 1}, where`} /> },
    { head: 'Method', cls: 'm h', cell: (r, i) => <Select<Method> value={r.method} options={METHODS.map((m) => [m, m] as const)} onChange={(method) => rows.set(r.id, { method })} aria-label={`Artwork ${i + 1}, method`} /> },
    { head: 'What', cls: 'w', cell: (r, i) => <TextInput value={r.description} onChange={(description) => rows.set(r.id, { description })} aria-label={`Artwork ${i + 1}, what it shows`} maxLength={120} /> },
    { head: `Width, ${unit}`, cls: 'n h', cell: (r, i) => <LengthInput cm={r.width} unit={unit} onChange={(width) => rows.set(r.id, { width })} aria-label={`Artwork ${i + 1}, width`} /> },
    { head: `Height, ${unit}`, cls: 'n h', cell: (r, i) => <LengthInput cm={r.height} unit={unit} onChange={(height) => rows.set(r.id, { height })} aria-label={`Artwork ${i + 1}, height`} /> },
    { head: 'Position', cls: 'w', cell: (r, i) => <TextInput value={r.position} onChange={(position) => rows.set(r.id, { position })} aria-label={`Artwork ${i + 1}, exact position`} maxLength={140} /> },
    { head: 'Colours', cls: 'm h', cell: (r, i) => <TextInput value={r.colours} onChange={(colours) => rows.set(r.id, { colours })} aria-label={`Artwork ${i + 1}, colours`} maxLength={100} /> },
    { head: 'File name', cls: 'm h', cell: (r, i) => <TextInput value={r.file} onChange={(file) => rows.set(r.id, { file })} aria-label={`Artwork ${i + 1}, file name`} maxLength={80} /> },
  ];
  return (
    <Section id="artwork" n={6} title="Artwork" intro="One row for each print, embroidery or patch. The numbers match the black squares on the drawing. Send the artwork itself as separate vector files (AI, SVG or PDF).">
      <Rows cards caption="Prints and embroidery" columns={columns} rows={pack.artwork} onRemove={rows.remove} onAdd={() => rows.add(artwork())} addLabel="Add a print or embroidery" />
    </Section>
  );
}

// ---------------------------------------------------------------- materials

export function Materials({ pack, update }: { pack: TechPack; update: Update }) {
  const rows = list(update, 'materials');
  const main = mainFabricRow(pack);
  const missing = missingMaterials(pack, pack.materials);
  const text = (key: keyof Omit<MaterialRow, 'id'>, name: string, cls: string, max = 100): Column<MaterialRow> => ({
    head: name, cls, cell: (r, i) => <TextInput value={r[key]} onChange={(value) => rows.set(r.id, { [key]: value })} aria-label={`${r.part || `Part ${i + 1}`}, ${name.toLowerCase()}`} maxLength={max} />,
  });
  const columns = [text('part', 'Part', 'm', 60), text('description', 'Description', 'w', 140), text('colour', 'Colour', 'm h', 60), text('size', 'Size or weight', 'm h', 60), text('placement', 'Where it goes', 'w', 120), text('note', 'Supplier or note', 'm', 140)];
  const lead = (
    <tr className="fixed">
      <td data-label="Part">{main.part}</td>
      <td data-label="Description">{main.description || '–'}</td>
      <td data-label="Colour" className="h">{main.colour || '–'}</td>
      <td data-label="Size or weight" className="h">{main.size || '–'}</td>
      <td data-label="Where it goes">{main.placement}</td>
      <td data-label="Supplier or note">{main.note}</td>
      <td className="x" />
    </tr>
  );
  return (
    <Section id="materials" n={7} title="Materials" intro={<>Everything that ends up on the garment or in the bag. If a part is missing here, the factory has to guess. The first line comes from the <a href="#fabric">fabric</a> and <a href="#colours">colours</a> above.</>}>
      <Rows
        cards caption="Materials and trims" columns={columns} rows={pack.materials} lead={lead} onRemove={rows.remove} onAdd={() => rows.add(material())} addLabel="Add a part"
        after={missing.length ? (
          <div className="chips">
            <span className="small">Usually also needed:</span>
            {missing.slice(0, 6).map((row) => <button key={row.part} type="button" className="add" onClick={() => rows.add(row)}>+ {row.part}</button>)}
          </div>
        ) : null}
      />
    </Section>
  );
}

// ---------------------------------------------------------------- sewing, labels, checks

export function Sewing({ pack, update }: { pack: TechPack; update: Update }) {
  const rows = list(update, 'construction');
  const columns: Column<NoteRow>[] = [
    { head: 'No.', cls: 'ref', cell: (_, i) => <span className="dim">{i + 1}</span> },
    { head: 'Detail', cls: 'w', cell: (r, i) => <TextInput value={r.text} onChange={(value) => rows.set(r.id, { text: value })} aria-label={`Sewing detail ${i + 1}`} maxLength={200} /> },
  ];
  return (
    <Section id="sewing" n={8} title="Sewing" split intro="How it is put together: seams, stitches and finishes, one detail per row. Leave out anything you have no view on and the factory will use its usual method.">
      <Rows caption="Sewing details" columns={columns} rows={pack.construction} onRemove={rows.remove} onAdd={() => rows.add(note())} addLabel="Add a detail" />
    </Section>
  );
}

export function Labels({ pack, update }: { pack: TechPack; update: Update }) {
  const rows = list(update, 'labels');
  const columns: Column<LabelRow>[] = [
    { head: 'Item', cls: 'm', cell: (r, i) => <TextInput value={r.item} onChange={(item) => rows.set(r.id, { item })} aria-label={`Label or packing item ${i + 1}`} maxLength={60} /> },
    { head: 'Instruction', cls: 'w', cell: (r, i) => <TextArea value={r.instruction} onChange={(instruction) => rows.set(r.id, { instruction })} aria-label={`${r.item || `Item ${i + 1}`}, instruction`} rows={2} maxLength={300} /> },
  ];
  return (
    <Section id="labels" n={9} title="Labels and packing" split intro={<>What the labels say and how each piece is folded, bagged and boxed. Label rules depend on where you sell: <a href={`${CB.url}/private-label-clothing-bangladesh/`}>a summary with official links</a>.</>}>
      <Rows cards caption="Labels and packing" columns={columns} rows={pack.labels} onRemove={rows.remove} onAdd={() => rows.add(label())} addLabel="Add an item" />
    </Section>
  );
}

export function Checks({ pack, update }: { pack: TechPack; update: Update }) {
  const rows = list(update, 'checks');
  const [text, setText] = useState('');
  const add = () => { if (text.trim()) { rows.add(check(text.trim().slice(0, 200))); setText(''); } };
  const left = pack.checks.filter((c) => !c.done).length;
  return (
    <Section id="checks" n={10} title="To confirm" split intro={`Things ${pack.source === 'photo' ? 'a photo cannot settle' : 'only you can settle'}. Tick each one off once you have checked it. ${left ? `${left} left.` : pack.checks.length ? 'All done.' : ''}`}>
      <ul className="checks">
        {pack.checks.map((c) => (
          <li key={c.id} className={c.done ? 'done' : undefined}>
            <input id={`check-${c.id}`} type="checkbox" checked={c.done} onChange={(e) => rows.set(c.id, { done: e.target.checked })} />
            <label htmlFor={`check-${c.id}`}>{c.text}</label>
            <button type="button" className="icon" onClick={() => rows.remove(c.id)} aria-label={`Remove: ${c.text}`} title="Remove">×</button>
          </li>
        ))}
      </ul>
      <div className="pair" style={{ marginTop: '1rem' }}>
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="Something else to check" aria-label="Something else to check" maxLength={200} />
        <button type="button" className="add" onClick={add} style={{ whiteSpace: 'nowrap' }}>+ Add</button>
      </div>
    </Section>
  );
}
