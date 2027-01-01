'use client';
// The tech pack as a plain document. It is hidden on screen and is all that prints,
// so "Save as PDF" in the browser's print window gives a clean file.
import { useMemo } from 'react';
import { fabricLine, mainFabricRow, totalPieces } from '@/lib/build';
import { costing } from '@/lib/costing';
import type { Rates } from '@/lib/landed';
import { destinationName, money, niceDate } from '@/lib/landed';
import { sizeValue } from '@/lib/presets';
import { SITE_NAME } from '@/lib/site';
import { PAPER, letter } from '@/lib/sketch';
import type { TechPack } from '@/lib/types';
import { GENDER_NAMES, PLACEMENT_NAMES } from '@/lib/types';
import { format } from '@/lib/units';
import { views } from '@/lib/views';

export function PrintDoc({ pack, photo, rates }: { pack: TechPack; photo: string | null; rates: Rates }) {
  const { kind, gender, fit, features, measures, artwork } = pack;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const v = useMemo(() => views(pack, PAPER, true, 340), [kind, gender, fit, features, measures, artwork]);
  const unit = pack.unit;
  const s = pack.style;
  const total = totalPieces(pack);
  const cost = costing(pack, rates);
  const open = pack.checks.filter((c) => !c.done);
  const header: [string, string][] = [
    ['Style number', s.number], ['Brand', s.brand], ['Version and date', s.version], ['Garment', s.garment],
    ['Main fabric', fabricLine(pack.fabric)], ['Fit', `${GENDER_NAMES[pack.gender]}, ${pack.fit}`], ['Destination', s.destination], ['Needed by', s.neededBy], ['Contact', s.contact], ['Description', s.description],
  ];
  const r = cost.result;

  return (
    <div className="print-only doc" aria-hidden="true">
      <h1>{s.name || 'Tech pack'}</h1>
      <p className="meta">Tech pack{s.version ? ` · ${s.version}` : ''}</p>
      {open.length ? <p className="warn"><strong>Draft.</strong> {open.length} {open.length === 1 ? 'point is' : 'points are'} still to confirm. They are listed at the end.</p> : null}

      <section className="top-row">
        <div>
          <h2>Style</h2>
          <table><tbody>{header.filter(([, value]) => value).map(([name, value]) => <tr key={name}><th scope="row">{name}</th><td>{value}</td></tr>)}</tbody></table>
        </div>
        {photo ? <figure>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={photo} alt="" /><figcaption>Reference photo</figcaption></figure> : null}
      </section>

      {v ? (
        <section className="keep">
          <h2>Drawing</h2>
          <div className="views">
            <figure><div dangerouslySetInnerHTML={{ __html: v.front.svg }} /><figcaption>Front</figcaption></figure>
            <figure><div dangerouslySetInnerHTML={{ __html: v.back.svg }} /><figcaption>Back</figcaption></figure>
          </div>
          <p className="meta">Letters match the measurements. Numbered squares match the artwork. The drawing shows where things go; it is not a pattern.</p>
        </section>
      ) : null}

      {pack.colours.length ? (
        <section>
          <h2>Colours and quantities</h2>
          <table>
            <thead><tr><th>Colour</th><th>Pantone</th>{pack.sizes.map((size) => <th key={size} className="num">{size}</th>)}<th className="num">Total</th></tr></thead>
            <tbody>
              {pack.colours.map((c) => (
                <tr key={c.id}>
                  <td><span className="sw" style={{ background: c.hex }} />{c.name}</td>
                  <td>{c.pantone}</td>
                  {pack.sizes.map((size) => <td key={size} className="num">{c.qty[size] || ''}</td>)}
                  <td className="num">{pack.sizes.reduce((n, size) => n + (Number(c.qty[size]) || 0), 0) || ''}</td>
                </tr>
              ))}
              {total ? <tr><th scope="row" colSpan={2}>Total pieces</th>{pack.sizes.map((size) => <td key={size} className="num">{pack.colours.reduce((n, c) => n + (Number(c.qty[size]) || 0), 0) || ''}</td>)}<td className="num"><strong>{total}</strong></td></tr> : null}
            </tbody>
          </table>
        </section>
      ) : null}

      <section>
        <h2>Measurements, in {unit === 'cm' ? 'centimetres' : 'inches'}</h2>
        <table>
          <thead><tr><th>Ref</th><th>Point of measure</th>{pack.sizes.map((size) => <th key={size} className="num">{size}</th>)}<th className="num">Tolerance ±</th></tr></thead>
          <tbody>
            {pack.measures.map((row, i) => (
              <tr key={row.id}>
                <td>{letter(i)}</td>
                <td>{row.label}</td>
                {pack.sizes.map((size) => <td key={size} className="num">{format(sizeValue(row, pack.sizes, pack.baseSize, size), unit)}</td>)}
                <td className="num">{format(row.tol, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="meta" style={{ marginTop: '1.5mm' }}>Measured flat, without stretching. Widths are edge to edge (half of the way round).</p>
      </section>

      {pack.artwork.length ? (
        <section>
          <h2>Artwork</h2>
          <table>
            <thead><tr><th>No.</th><th>Where</th><th>What</th><th>Method</th><th className="num">Width × height, {unit}</th><th>Position</th><th>Colours</th><th>File</th></tr></thead>
            <tbody>
              {pack.artwork.map((a, i) => (
                <tr key={a.id}><td>{i + 1}</td><td>{PLACEMENT_NAMES[a.placement]}</td><td>{a.description}</td><td>{a.method}</td><td className="num">{format(a.width, unit) || '?'} × {format(a.height, unit) || '?'}</td><td>{a.position}</td><td>{a.colours}</td><td>{a.file}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      <section>
        <h2>Materials</h2>
        <table>
          <thead><tr><th>Part</th><th>Description</th><th>Colour</th><th>Size or weight</th><th>Where it goes</th><th>Note</th></tr></thead>
          <tbody>
            {[mainFabricRow(pack), ...pack.materials].map((m) => <tr key={m.id}><td>{m.part}</td><td>{m.description}</td><td>{m.colour}</td><td>{m.size}</td><td>{m.placement}</td><td>{m.note}</td></tr>)}
          </tbody>
        </table>
      </section>

      {pack.construction.some((n) => n.text) ? (
        <section>
          <h2>Sewing</h2>
          <table><tbody>{pack.construction.filter((n) => n.text).map((n, i) => <tr key={n.id}><td style={{ width: '8mm' }}>{i + 1}</td><td>{n.text}</td></tr>)}</tbody></table>
        </section>
      ) : null}

      {pack.labels.length ? (
        <section>
          <h2>Labels and packing</h2>
          <table><tbody>{pack.labels.map((l) => <tr key={l.id}><th scope="row">{l.item}</th><td>{l.instruction}</td></tr>)}</tbody></table>
        </section>
      ) : null}

      {r ? (
        <section className="keep">
          <h2>Landed cost estimate</h2>
          <table>
            <tbody>
              <tr><th scope="row">Ships to</th><td>{destinationName(rates, cost.to)}, by {pack.cost.mode === 'sea' ? 'sea' : 'air'}</td></tr>
              <tr><th scope="row">Goods</th><td>{cost.pieces!.toLocaleString('en-US')} pieces at {money(pack.cost.price!)} = {money(r.goods)}</td></tr>
              <tr><th scope="row">Freight and insurance</th><td>{money(r.freight)}</td></tr>
              <tr><th scope="row">Import duty, {r.rate}%</th><td>{money(r.duty)}</td></tr>
              {r.fees ? <tr><th scope="row">US customs fees</th><td>{money(r.fees)}</td></tr> : null}
              <tr><th scope="row">Landed cost</th><td><strong>{money(r.total)}</strong>, or <strong>{money(r.each)}</strong> per piece</td></tr>
              {r.tax ? <tr><th scope="row">{r.taxName} at the border, {r.taxRate}%</th><td>{money(r.tax)}. Businesses registered for {r.taxName} can normally reclaim it.</td></tr> : null}
            </tbody>
          </table>
          <p className="meta" style={{ marginTop: '1.5mm' }}>An estimate using rates checked on {niceDate(rates.checked)}. Your customs broker confirms the final figures.</p>
        </section>
      ) : null}

      {open.length ? (
        <section className="keep">
          <h2>Still to confirm</h2>
          <table><tbody>{open.map((c, i) => <tr key={c.id}><td style={{ width: '8mm' }}>{i + 1}</td><td>{c.text}</td></tr>)}</tbody></table>
        </section>
      ) : null}

      <p className="foot-note">Made with {SITE_NAME}. A draft made by software: check every line before it goes to a factory.</p>
    </div>
  );
}
