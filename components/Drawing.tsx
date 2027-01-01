'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SCREEN, renderView } from '@/lib/sketch';
import type { TechPack } from '@/lib/types';
import { drawn, lettersOf } from '@/lib/views';

const NONE = 'We can’t draw this kind of garment yet. Add your own front and back drawing to the spreadsheet: a clear photo of a pencil drawing is fine.';

/** The width of an element, rounded so that a drawing is not redrawn for every pixel of a resize. */
function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const w = Math.round(element.clientWidth / 20) * 20;
      if (w > 0) setWidth(Math.min(Math.max(w, 200), 760));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** The shapes only change with the cut, the chart and the artwork, so typing elsewhere does not redraw them. */
function useShapes(pack: TechPack) {
  const { kind, gender, fit, features, measures, artwork } = pack;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => ({ shapes: drawn(pack), letters: lettersOf(pack) }), [kind, gender, fit, features, measures, artwork]);
}

/** One side at full size with its measurement letters, and small pictures to switch between front and back. */
export function Drawing({ pack }: { pack: TechPack }) {
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [ref, width] = useWidth(620);
  const { shapes, letters } = useShapes(pack);
  if (!shapes) return <div className="draw none paper"><p>{NONE}</p></div>;
  const main = renderView(shapes[side], shapes.box, SCREEN, letters, width);
  return (
    <div className="draw paper">
      <div ref={ref} className="draw-main" role="img" aria-label={`${side === 'front' ? 'Front' : 'Back'} of the garment. Letters mark the points of measure, numbered squares the artwork.`} dangerouslySetInnerHTML={{ __html: main.svg }} />
      <div className="draw-tabs" role="group" aria-label="Side of the garment">
        {(['front', 'back'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}>
            <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: renderView(shapes[s], shapes.box, SCREEN, {}, 96).svg }} />
            {s === 'front' ? 'Front' : 'Back'}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Front and back side by side, without letters: the garment at a glance. */
export function DrawingPair({ pack, only }: { pack: TechPack; only?: 'front' }) {
  const [ref, width] = useWidth(300);
  const { shapes } = useShapes(pack);
  if (!shapes) return <div className="draw none paper"><p>{NONE}</p></div>;
  const sides = only ? (['front'] as const) : (['front', 'back'] as const);
  return (
    <div className={`draw pair paper${only ? ' one' : ''}`}>
      {sides.map((s, i) => (
        <figure key={s}>
          <div ref={i === 0 ? ref : undefined} role="img" aria-label={`${s === 'front' ? 'Front' : 'Back'} of the garment`} dangerouslySetInnerHTML={{ __html: renderView(shapes[s], shapes.box, SCREEN, {}, width).svg }} />
          {only ? null : <figcaption>{s === 'front' ? 'Front' : 'Back'}</figcaption>}
        </figure>
      ))}
    </div>
  );
}
