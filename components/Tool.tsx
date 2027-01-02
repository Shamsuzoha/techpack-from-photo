'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { blankPack, examplePack, packFromAnalysis } from '@/lib/build';
import { PhotoError, prepare } from '@/lib/client/photo';
import { clear, load, save } from '@/lib/client/store';
import type { Rates } from '@/lib/landed';
import type { Kind, TechPack } from '@/lib/types';
import { KINDS } from '@/lib/types';
import { Editor } from './Editor';
import { Start } from './Start';

const GIVE_UP_AFTER = 190_000;

/** The whole tool: the start screen, then the editor. `children` is the reading matter shown under the start screen. */
export function Tool({ rates, ai, quoteLinks, children }: { rates: Rates; ai: boolean; quoteLinks: boolean; children?: ReactNode }) {
  const [pack, setPack] = useState<TechPack | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [attached, setAttached] = useState<string | null>(null); // a photo kept for reference, when nothing reads it
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const request = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const latest = useRef<{ pack: TechPack | null; photo: string | null }>({ pack: null, photo: null });
  const top = useRef<HTMLDivElement>(null);

  // Pick up where this browser left off.
  useEffect(() => {
    const saved = load();
    if (saved) { setPack(saved.pack); setPhoto(saved.photo); }
    setRestored(true);
  }, []);

  // Save a moment after each change, and at once when the page is put away.
  useEffect(() => {
    latest.current = { pack, photo };
    if (!restored || !pack) return;
    const timer = setTimeout(() => save({ pack, photo }), 500);
    return () => clearTimeout(timer);
  }, [pack, photo, restored]);
  useEffect(() => {
    const flush = () => { if (document.visibilityState === 'hidden' && latest.current.pack) save({ pack: latest.current.pack, photo: latest.current.photo }); };
    document.addEventListener('visibilitychange', flush);
    return () => document.removeEventListener('visibilitychange', flush);
  }, []);

  const open = useCallback((next: TechPack, picture: string | null) => {
    setPack(next);
    setPhoto(picture);
    setAttached(null);
    setError(null);
    requestAnimationFrame(() => { window.scrollTo({ top: 0 }); top.current?.focus({ preventScroll: true }); });
  }, []);

  const readFile = useCallback(async (file: Blob) => {
    // One photo at a time: a second drop or paste while the first is being prepared or read is ignored.
    if (busy.current) return;
    busy.current = true;
    setError(null);
    let prepared;
    try {
      prepared = await prepare(file);
    } catch (e) {
      busy.current = false;
      setError(e instanceof PhotoError ? e.message : 'We couldn’t open that picture. Try a JPG or PNG.');
      return;
    }
    if (!ai) {
      // No reader here: the photo stays in this browser, as a reference beside the drawing.
      busy.current = false;
      setAttached(prepared.preview);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setReading(prepared.preview);
    const timer = setTimeout(() => controller.abort('timeout'), GIVE_UP_AFTER);
    try {
      const response = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: prepared.upload, signal: controller.signal });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(data?.error?.message ?? 'The photo reader had a problem. Try again in a minute.');
      } else if (!data?.analysis) {
        setError(`${data?.problem || 'We couldn’t find a garment in that photo.'} Try a photo that shows one garment clearly.`);
      } else if (!KINDS.includes(data.analysis.kind)) {
        setError('The photo reader sent back something we couldn’t use. Reload the page and try again.');
      } else {
        open(packFromAnalysis(data.analysis), prepared.preview);
      }
    } catch {
      if (controller.signal.aborted && controller.signal.reason === 'cancel') return;
      setError(controller.signal.aborted ? 'That took too long. Try again, or start without a photo.' : 'We couldn’t reach the photo reader. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
      request.current = null;
      busy.current = false;
      setReading(null);
    }
  }, [ai, open]);

  const cancel = useCallback(() => request.current?.abort('cancel'), []);
  const reset = useCallback(() => {
    clear();
    setPack(null);
    setPhoto(null);
    setError(null);
    requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  }, []);
  const update = useCallback((change: (pack: TechPack) => TechPack) => setPack((current) => (current ? change(current) : current)), []);

  if (pack) {
    return <Editor pack={pack} photo={photo} rates={rates} quoteLinks={quoteLinks} update={update} onReset={reset} topRef={top} />;
  }
  return (
    <>
      <Start ai={ai} reading={reading} attached={attached} onDetach={() => setAttached(null)} error={error} onFile={readFile} onCancel={cancel} onExample={() => open(examplePack(), null)} onBlank={(kind: Kind) => open(blankPack(kind), attached)} />
      {children}
    </>
  );
}
