// The drawing of a tech pack, ready to show or to put in a file.
import { drawingDims } from './presets';
import type { Palette, Sketch } from './sketch';
import { PAPER, letter, renderView, sketch } from './sketch';
import type { DimKey, TechPack } from './types';

/** Which letter each point of measure carries: the same letters as the rows of the chart. */
export function lettersOf(pack: TechPack): Partial<Record<DimKey, string>> {
  const out: Partial<Record<DimKey, string>> = {};
  pack.measures.forEach((row, i) => { if (row.key && !(row.key in out)) out[row.key] = letter(i); });
  return out;
}

export interface Picture { svg: string; width: number; height: number }

/** The garment of a tech pack as shapes, or null for a garment we cannot draw. */
export const drawn = (pack: TechPack): Sketch | null =>
  sketch(pack.kind, pack.features, drawingDims(pack.kind, pack.gender, pack.fit, pack.features, pack.measures), pack.artwork);

/** Front and back as two SVG pictures, or null for a garment we cannot draw. */
export function views(pack: TechPack, palette: Palette, lettered = true, width = 620): { front: Picture; back: Picture } | null {
  const shapes = drawn(pack);
  if (!shapes) return null;
  const letters = lettered ? lettersOf(pack) : {};
  return { front: renderView(shapes.front, shapes.box, palette, letters, width), back: renderView(shapes.back, shapes.box, palette, letters, width) };
}

/** Front and back side by side on white, as one picture for the spreadsheet. */
export function sheetPicture(pack: TechPack, width = 520): Picture | null {
  const v = views(pack, PAPER, true, width);
  if (!v) return null;
  const gap = 20;
  const caption = 28;
  const w = width * 2 + gap;
  const h = v.front.height + caption;
  const place = (svg: string, x: number) => svg.replace('<svg ', `<svg x="${x}" y="0" `);
  const text = (label: string, x: number) => `<text x="${x}" y="${h - 9}" text-anchor="middle" style="font:700 13px Arial, Helvetica, sans-serif;fill:#565044">${label}</text>`;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${place(v.front.svg, 0)}${place(v.back.svg, width + gap)}${text('FRONT', width / 2)}${text('BACK', width + gap + width / 2)}</svg>`,
    width: w,
    height: h,
  };
}
