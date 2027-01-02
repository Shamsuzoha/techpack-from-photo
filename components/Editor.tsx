'use client';
import type { ReactNode, RefObject } from 'react';
import { useDeferredValue } from 'react';
import { reshape } from '@/lib/build';
import { packFabric } from '@/lib/fabric';
import type { Rates } from '@/lib/landed';
import { cb } from '@/lib/site';
import type { Edge, Features, Fit, Gender, Kind, Neck, Opening, Pocket, Shoulder, Sleeve, TechPack } from '@/lib/types';
import { FITS, GENDERS, GENDER_NAMES, KINDS, KIND_NAMES, NECKS, NECK_NAMES, OPENINGS, OPENING_NAMES, POCKETS, POCKET_NAMES, SHOULDERS, SHOULDER_NAMES, SLEEVES, SLEEVE_NAMES, isBottom } from '@/lib/types';
import { gsmToOz } from '@/lib/units';
import { Cost } from './Cost';
import { Drawing, DrawingPair } from './Drawing';
import { Field, NumberInput, Select, TextArea, TextInput } from './Fields';
import { PrintDoc } from './PrintDoc';
import { Send } from './Send';
import { Artwork, Checks, Colours, Labels, Materials, Measurements, Sewing } from './Tables';

export type Update = (change: (pack: TechPack) => TechPack) => void;

const SECTIONS: [string, string][] = [
  ['style', 'Style'], ['shape', 'Shape'], ['fabric', 'Fabric'], ['colours', 'Colours and sizes'], ['measurements', 'Measurements'], ['artwork', 'Artwork'],
  ['materials', 'Materials'], ['sewing', 'Sewing'], ['labels', 'Labels'], ['checks', 'To confirm'], ['cost', 'Cost'], ['send', 'Download'],
];
const SOURCE: Record<TechPack['source'], string> = { photo: 'First draft, read from your photo', example: 'Example tech pack', blank: 'New tech pack' };

const names = <T extends string>(keys: readonly T[], labels: Record<T, string>) => keys.map((key) => [key, labels[key]] as const);
const EDGE_OPTIONS: (readonly [Edge, string])[] = [['hemmed', 'Plain hem'], ['rib', 'Rib band']];
const FIT_OPTIONS = FITS.map((fit) => [fit, fit.charAt(0).toUpperCase() + fit.slice(1)] as const);

export function Section({ id, n, title, intro, split, children }: { id: string; n: number; title: string; intro?: ReactNode; split?: boolean; children: ReactNode }) {
  return (
    <section className={`band${split ? ' split' : ''}`} id={id} aria-labelledby={`${id}-h`}>
      <div className="wrap">
        <div className="head">
          <h2 id={`${id}-h`}><span className="sec-num">{String(n).padStart(2, '0')}</span>{title}</h2>
          {intro ? <p>{intro}</p> : null}
        </div>
        <div>{children}</div>
      </div>
    </section>
  );
}

interface Props { pack: TechPack; photo: string | null; rates: Rates; quoteLinks: boolean; update: Update; onReset: () => void; topRef: RefObject<HTMLDivElement | null> }

export function Editor({ pack, photo, rates, quoteLinks, update, onReset, topRef }: Props) {
  const printed = useDeferredValue(pack); // the print copy may lag a keystroke behind
  const style = <K extends keyof TechPack['style']>(key: K) => (value: string) => update((p) => ({ ...p, style: { ...p.style, [key]: value } }));
  const fabric = <K extends keyof TechPack['fabric']>(key: K, value: TechPack['fabric'][K]) => update((p) => ({ ...p, fabric: { ...p.fabric, [key]: value } }));
  const feature = <K extends keyof Features>(key: K) => (value: Features[K]) => update((p) => reshape(p, { features: { [key]: value } as Partial<Features> }));
  const open = pack.checks.filter((c) => !c.done);
  const bottom = isBottom(pack.kind);
  const use = packFabric(pack);
  const f = pack.features;

  return (
    <>
      <div className="screen-only">
        <div className="bar">
          <div className="wrap">
            <nav aria-label="Parts of the tech pack">{SECTIONS.map(([id, name]) => <a key={id} href={`#${id}`}>{name}</a>)}</nav>
            <a className="btn slim" href="#send">Download</a>
          </div>
        </div>

        <section className="summary">
          <div className="wrap">
            <div>
              <div ref={topRef} tabIndex={-1} style={{ outline: 'none' }}>
                <h1><span className="kw">{SOURCE[pack.source]}</span>{pack.style.name || 'Your tech pack'}</h1>
              </div>
              <p className="lede">{pack.style.garment}</p>
              <div className="notice">
                <p><strong>{pack.source === 'photo' ? 'An AI model read this from your photo, and it can be wrong.' : pack.source === 'example' ? 'This example shows a tech pack with every part filled in.' : 'This is a starting point with the usual parts filled in.'}</strong> Check every line before it goes to a factory. Everything here can be changed, and it saves in this browser as you go.</p>
                {open.length ? (
                  <>
                    <ul>{open.slice(0, 3).map((c) => <li key={c.id}>{c.text}</li>)}</ul>
                    {open.length > 3 ? <p className="small" style={{ marginTop: '.6rem' }}><a href="#checks">All {open.length} things to confirm</a></p> : null}
                  </>
                ) : null}
              </div>
              <div className="acts">
                <a className="btn" href="#style">Check it line by line</a>
                <a className="btn ghost" href="#send">Download</a>
              </div>
            </div>
            {photo ? (
              <div className="before-after">
                <figure className="shot">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo} alt="Your photo of the garment" />
                  <figcaption>Your photo</figcaption>
                </figure>
                <figure className="shot"><DrawingPair pack={pack} only="front" /><figcaption>Drawn from the tech pack</figcaption></figure>
              </div>
            ) : <DrawingPair pack={pack} />}
          </div>
        </section>

        <Section id="style" n={1} title="Style" split intro="The header of the tech pack: what the garment is called and who is asking.">
          <div className="form">
            <Field label="Style name">{(id) => <TextInput id={id} value={pack.style.name} onChange={style('name')} maxLength={80} />}</Field>
            <Field label="Style number" optional help="Your own code for it, such as HD-01">{(id) => <TextInput id={id} value={pack.style.number} onChange={style('number')} maxLength={40} />}</Field>
            <Field label="Brand" optional>{(id) => <TextInput id={id} value={pack.style.brand} onChange={style('brand')} maxLength={80} />}</Field>
            <Field label="Version and date" help="Change it each time you send a new version">{(id) => <TextInput id={id} value={pack.style.version} onChange={style('version')} maxLength={60} />}</Field>
            <Field label="Garment, in one line" full>{(id) => <TextInput id={id} value={pack.style.garment} onChange={style('garment')} maxLength={140} />}</Field>
            <Field label="Description" full optional>{(id) => <TextArea id={id} value={pack.style.description} onChange={style('description')} rows={3} maxLength={600} />}</Field>
            <Field label="Destination country" optional help="Where the order ships to">{(id) => <TextInput id={id} value={pack.style.destination} onChange={style('destination')} maxLength={60} />}</Field>
            <Field label="Needed by" optional>{(id) => <TextInput id={id} value={pack.style.neededBy} onChange={style('neededBy')} maxLength={60} placeholder="For example, end of May" />}</Field>
            <Field label="Contact" full optional help="Your name and email, so the factory knows who to answer. It goes into the files you download and nowhere else.">{(id) => <TextInput id={id} value={pack.style.contact} onChange={style('contact')} maxLength={120} autoComplete="off" />}</Field>
          </div>
        </Section>

        <Section id="shape" n={2} title="Shape and drawing" intro="Change a detail and the drawing, the size chart and the cost estimate follow. Letters on the drawing match the measurement chart; numbered squares match the artwork list.">
          <div className="shape">
            <div className="form">
              <Field label="Garment" full>{(id) => <Select<Kind> id={id} value={pack.kind} options={names(KINDS, KIND_NAMES)} onChange={(kind) => update((p) => reshape(p, { kind }))} />}</Field>
              <Field label="Made for">{(id) => <Select<Gender> id={id} value={pack.gender} options={names(GENDERS, GENDER_NAMES)} onChange={(gender) => update((p) => reshape(p, { gender }))} />}</Field>
              <Field label="Fit">{(id) => <Select<Fit> id={id} value={pack.fit} options={FIT_OPTIONS} onChange={(fit) => update((p) => reshape(p, { fit }))} />}</Field>
              {pack.kind === 'other' ? (
                <p className="full small">We have no drawing or standard chart for this garment. The rest of the tech pack works the same way.</p>
              ) : bottom ? (
                <>
                  <Field label="Leg ends">{(id) => <Select<Edge> id={id} value={f.cuff} options={EDGE_OPTIONS} onChange={feature('cuff')} />}</Field>
                  <Field label="Pockets">{(id) => <Select<Pocket> id={id} value={f.pocket === 'none' ? 'none' : 'side'} options={[['none', 'No pockets'], ['side', 'Side pockets']]} onChange={feature('pocket')} />}</Field>
                </>
              ) : (
                <>
                  <Field label="Neck">{(id) => <Select<Neck> id={id} value={f.neck} options={names(NECKS, NECK_NAMES)} onChange={feature('neck')} />}</Field>
                  <Field label="Sleeves">{(id) => <Select<Sleeve> id={id} value={f.sleeve} options={names(SLEEVES, SLEEVE_NAMES)} onChange={feature('sleeve')} />}</Field>
                  <Field label="Shoulder">{(id) => <Select<Shoulder> id={id} value={f.shoulder} options={names(SHOULDERS, SHOULDER_NAMES)} onChange={feature('shoulder')} />}</Field>
                  {f.sleeve !== 'sleeveless' ? <Field label="Sleeve ends">{(id) => <Select<Edge> id={id} value={f.cuff} options={EDGE_OPTIONS} onChange={feature('cuff')} />}</Field> : null}
                  <Field label="Bottom edge">{(id) => <Select<Edge> id={id} value={f.hem} options={EDGE_OPTIONS} onChange={feature('hem')} />}</Field>
                  <Field label="Front opening">{(id) => <Select<Opening> id={id} value={f.opening} options={names(OPENINGS, OPENING_NAMES)} onChange={feature('opening')} />}</Field>
                  <Field label="Pocket">{(id) => <Select<Pocket> id={id} value={f.pocket} options={names(POCKETS, POCKET_NAMES)} onChange={feature('pocket')} />}</Field>
                </>
              )}
              {pack.kind !== 'other' && (bottom || f.neck === 'hood') ? (
                <div className="full"><label className="choice"><input type="checkbox" checked={f.drawcord} onChange={(e) => feature('drawcord')(e.target.checked)} /><span>Drawcord {bottom ? 'at the waist' : 'in the hood'}</span></label></div>
              ) : null}
            </div>
            <Drawing pack={pack} />
          </div>
        </Section>

        <Section id="fabric" n={3} title="Fabric" split intro={pack.source === 'photo' ? 'A photo shows how a fabric hangs, not what it is. Treat the weight and the fibre as a guess until you have read the label or felt a swatch.' : 'The main fabric. Rib, linings and trims go in the materials list.'}>
          <div className="form">
            <Field label="Fabric" help="How it is knitted or woven, such as single jersey or brushed fleece">{(id) => <TextInput id={id} value={pack.fabric.name} onChange={(v) => fabric('name', v)} maxLength={80} />}</Field>
            <Field label="Fibre content">{(id) => <TextInput id={id} value={pack.fabric.composition} onChange={(v) => fabric('composition', v)} maxLength={80} placeholder="For example, 100% cotton" />}</Field>
            <Field label="Weight, gsm" help={pack.fabric.gsm ? <>{gsmToOz(pack.fabric.gsm)} oz per square yard. <a href={cb('/guides/gsm-chart/')}>What the numbers mean</a></> : <a href={cb('/guides/gsm-chart/')}>What fabric weights mean</a>}>
              {(id) => <NumberInput id={id} value={pack.fabric.gsm} onChange={(v) => fabric('gsm', v === null ? null : Math.min(Math.round(v), 1000))} whole />}
            </Field>
            <Field label="Mostly made of" help="Sets the import duty class in the cost estimate">
              {(id) => <Select<TechPack['fabric']['fibre']> id={id} value={pack.fabric.fibre} options={[['cotton', 'Cotton (more than half)'], ['synthetic', 'Polyester or another synthetic']]} onChange={(v) => fabric('fibre', v)} />}
            </Field>
            <Field label="Requirement for the fabric" full optional>{(id) => <TextInput id={id} value={pack.fabric.note} onChange={(v) => fabric('note', v)} maxLength={140} />}</Field>
            {!bottom && f.neck === 'hood' ? (
              <div className="full"><label className="choice"><input type="checkbox" checked={pack.fabric.lined} onChange={(e) => fabric('lined', e.target.checked)} /><span>The hood is two layers of the body fabric</span></label></div>
            ) : null}
          </div>
          {use ? (
            <div className="tool" aria-live="polite">
              <p className="small">Fabric for one piece, cutting waste included</p>
              <p className="out">About {use.kg.toFixed(2)} kg</p>
              <p className="small">A rule of thumb, averaged over your sizes{use.weighted ? ' and quantities' : ''}: {use.note}, plus a fifth for waste. A factory works it out from the real pattern.</p>
              <p className="small">Mills sell fabric by weight, with a minimum for each colour. Divide that minimum by this number to see how many pieces it makes. <a href={cb('/guides/clothing-moq-explained/')}>How minimums work</a></p>
            </div>
          ) : null}
        </Section>

        <Colours pack={pack} update={update} quoteLinks={quoteLinks} />
        <Measurements pack={pack} update={update} />
        <Artwork pack={pack} update={update} />
        <Materials pack={pack} update={update} />
        <Sewing pack={pack} update={update} />
        <Labels pack={pack} update={update} />
        <Checks pack={pack} update={update} />
        <Cost pack={pack} rates={rates} update={update} quoteLinks={quoteLinks} />
        <Send pack={pack} photo={photo} rates={rates} quoteLinks={quoteLinks} onReset={onReset} />
      </div>
      <PrintDoc pack={printed} photo={photo} rates={rates} />
    </>
  );
}
