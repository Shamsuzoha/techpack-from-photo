'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { defaultFeatures, standardDims } from '@/lib/presets';
import { SCREEN, renderView, sketch } from '@/lib/sketch';
import type { Kind } from '@/lib/types';
import { KINDS, KIND_NAMES } from '@/lib/types';

interface Props {
  ai: boolean;
  reading: string | null; // the photo being read, as a picture to show
  error: string | null;
  onFile: (file: Blob) => void;
  onCancel: () => void;
  onExample: () => void;
  onBlank: (kind: Kind) => void;
}

function kindPicture(kind: Kind): string {
  if (kind === 'other') return '<svg viewBox="0 0 100 100"><path d="M50 22v56M22 50h56" style="fill:none;stroke:var(--dim);stroke-width:3;stroke-linecap:round"/></svg>';
  const f = defaultFeatures(kind);
  const drawn = sketch(kind, f, standardDims(kind, 'unisex', 'regular', f));
  return drawn ? renderView(drawn.front, drawn.box, SCREEN, {}, 170).svg : '';
}

export function Start({ ai, reading, error, onFile, onCancel, onExample, onBlank }: Props) {
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const pictures = useMemo(() => KINDS.map((kind) => [kind, kindPicture(kind)] as const), []);
  const busy = reading !== null;

  // A photo can also be pasted, or dropped anywhere on the page.
  useEffect(() => {
    if (!ai || busy) return;
    const paste = (event: ClipboardEvent) => {
      const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (file) { event.preventDefault(); onFile(file); }
    };
    const keepOnPage = (event: DragEvent) => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); };
    window.addEventListener('paste', paste);
    window.addEventListener('dragover', keepOnPage);
    window.addEventListener('drop', keepOnPage);
    return () => {
      window.removeEventListener('paste', paste);
      window.removeEventListener('dragover', keepOnPage);
      window.removeEventListener('drop', keepOnPage);
    };
  }, [ai, busy, onFile]);

  const choose = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onFile(file);
    if (picker.current) picker.current.value = '';
  };

  return (
    <>
      <section className="start">
        <div className="wrap">
          <div>
            <h1><span className="kw">Free tech pack maker. No sign-up.</span>Turn a photo into a tech pack</h1>
            <p className="lede">Add a photo of a garment and get a first draft of the document a factory needs to quote for it and make it: drawing, size chart, materials and a landed cost estimate. Then correct every line.</p>
            <p className="small" style={{ marginTop: '1rem' }}>Your photo is read once and not kept. <Link href="/privacy">How photos are handled</Link></p>
          </div>

          <div
            className={`drop${over ? ' over' : ''}`}
            onDragOver={(e) => { if (ai && !busy) { e.preventDefault(); setOver(true); } }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); if (ai && !busy) choose(e.dataTransfer.files); }}
          >
            {busy ? (
              <div className="reading" role="status">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={reading} alt="The photo you added" />
                <div>
                  <h2><span className="dots">Reading your photo</span></h2>
                  <p className="dim">This usually takes 10 to 40 seconds.</p>
                </div>
                <button type="button" className="btn ghost slim" onClick={onCancel}>Cancel</button>
              </div>
            ) : ai ? (
              <>
                <h2>Add a photo of the garment</h2>
                <p className="dim">Front view, the whole garment in the frame. Laid flat works best.</p>
                <div className="acts">
                  <label className="btn" htmlFor="photo-file">Choose a photo</label>
                  <input ref={picker} id="photo-file" type="file" accept="image/*" onChange={(e) => choose(e.target.files)} />
                </div>
                <p className="small">Or drop a photo here, or paste one. On a phone, “Choose a photo” also lets you take one.</p>
              </>
            ) : (
              <>
                <h2>Pick a garment to start</h2>
                <p className="dim">The photo reader isn’t switched on here. Everything else works: choose a garment below and build the tech pack by hand.</p>
              </>
            )}
            {error ? <div className="alert" role="alert"><p><strong>{error}</strong></p><p className="small">You can also start without a photo, below.</p></div> : null}
          </div>
        </div>
      </section>

      <section className="band" id="no-photo">
        <div className="wrap">
          <div className="head">
            <h2>No photo? Start from a garment</h2>
            <p>You get the same tech pack with a standard size chart and the usual parts filled in. <button type="button" className="link" onClick={onExample} disabled={busy}>Or see a finished example</button></p>
          </div>
          <ul className="kinds">
            {pictures.map(([kind, svg]) => (
              <li key={kind}>
                <button type="button" onClick={() => onBlank(kind)} disabled={busy}>
                  <span className="pic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
                  {KIND_NAMES[kind]}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
