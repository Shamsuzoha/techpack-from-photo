'use client';
import { useState } from 'react';
import { totalPieces } from '@/lib/build';
import { dataUrlBytes, download, svgToPng } from '@/lib/client/photo';
import { costing } from '@/lib/costing';
import type { ExportPictures } from '@/lib/export';
import { fileName, packWorkbook } from '@/lib/export';
import { jpegSize } from '@/lib/jpeg';
import type { Rates } from '@/lib/landed';
import { destinationName } from '@/lib/landed';
import { contactHash, quoteMessage } from '@/lib/message';
import { CB, cb } from '@/lib/site';
import type { TechPack } from '@/lib/types';
import { sheetPicture } from '@/lib/views';
import { Section } from './Editor';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function Send({ pack, photo, rates, quoteLinks, onReset }: { pack: TechPack; photo: string | null; rates: Rates; quoteLinks: boolean; onReset: () => void }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const left = pack.checks.filter((c) => !c.done).length;

  const spreadsheet = async () => {
    setBusy(true);
    setStatus('');
    try {
      const pictures: ExportPictures = {};
      const drawing = sheetPicture(pack);
      // The pictures are a bonus: if the browser cannot make them, the spreadsheet still downloads.
      if (drawing) {
        try { pictures.drawing = { data: await svgToPng(drawing.svg, drawing.width, drawing.height), width: drawing.width, height: drawing.height }; } catch { /* no drawing */ }
      }
      if (photo) {
        const data = dataUrlBytes(photo);
        const size = jpegSize(data);
        if (size) pictures.photo = { data, ...size };
      }
      download(packWorkbook(pack, rates, pictures, window.location.origin), `${fileName(pack)}.xlsx`, XLSX);
      setStatus('Downloaded. It is an .xlsx file, for Excel, Google Sheets, Numbers or LibreOffice.');
    } catch {
      setStatus('The spreadsheet could not be made in this browser. Try “Save as PDF” instead.');
    } finally {
      setBusy(false);
    }
  };

  const cost = costing(pack, rates);
  const message = quoteMessage(pack, cost.pieces ?? (totalPieces(pack) || null), pack.style.destination || destinationName(rates, cost.to));

  return (
    <Section id="send" n={12} title="Download and send" intro={left ? `${left} ${left === 1 ? 'thing is' : 'things are'} still on the “to confirm” list. You can download now and finish them later.` : 'Ready to go.'}>
      <div className="send">
        <div>
          <h3>Take it with you</h3>
          <div className="acts" style={{ marginTop: '1rem' }}>
            <button type="button" className="btn" onClick={spreadsheet} disabled={busy}>Download the spreadsheet</button>
            <button type="button" className="btn ghost" onClick={() => window.print()}>Save as PDF</button>
          </div>
          <p className="status" role="status">{status}</p>
          <p className="small">The spreadsheet (.xlsx) is the one to send to a factory: it has a sheet for each part, the size chart works itself out, and a sample-check sheet marks each measurement pass or fail. “Save as PDF” opens your browser’s print window: choose “Save as PDF” there.</p>
        </div>
        <div>
          <h3>What to do next</h3>
          <ol className="steps" style={{ marginTop: '1rem' }}>
            <li><strong>Finish the “to confirm” list</strong><p>Measure a garment you like, read its label, and pick colours from a Pantone book or a swatch.</p></li>
            <li><strong>Send it for quotes</strong><p>Send the spreadsheet with your artwork files and a rough quantity. Ask for the price per piece and what it includes.</p></li>
            <li><strong>Approve a sample first</strong><p>Check the sample against the measurements before any order is cut.</p></li>
          </ol>
        </div>
      </div>

      {quoteLinks ? (
        <div className="tool">
          <h3>Find out what yours would cost</h3>
          <p style={{ marginTop: '.6rem', maxWidth: '40em' }} className="dim">{CB.name} is a sourcing and production partner in Dhaka: every order is made by an independently owned, vetted manufacturer in Bangladesh. Minimum {CB.minimum} pieces per design. The quote is free and already includes freight and import duty.</p>
          <div className="acts" style={{ marginTop: '1.1rem' }}>
            <a className="btn" href={cb(`/contact/${contactHash(pack)}`)}>Get a quote</a>
            <a className="btn ghost" href={`${CB.whatsapp}?text=${encodeURIComponent(message)}`} rel="noopener">Ask on WhatsApp</a>
            <a className="btn ghost" href={`mailto:${CB.email}?subject=${encodeURIComponent(`Quote request: ${pack.style.name || pack.style.garment}`)}&body=${encodeURIComponent(message)}`}>Email it</a>
          </div>
          <p className="small" style={{ marginTop: '.9rem' }}>Nothing is sent until you press send in WhatsApp or your email app. Attach the spreadsheet yourself.</p>
        </div>
      ) : null}

      <p className="small" style={{ marginTop: '2rem' }}>
        {confirming ? (
          <>Delete this tech pack from this browser? <button type="button" className="link" onClick={onReset}>Yes, start again</button> · <button type="button" className="link" onClick={() => setConfirming(false)}>No, keep it</button></>
        ) : (
          <>Done with this one? <button type="button" className="link" onClick={() => setConfirming(true)}>Start a new tech pack</button></>
        )}
      </p>
    </Section>
  );
}
