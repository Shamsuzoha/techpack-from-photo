// Flat drawings, front and back, worked out from the measurements.
//
// Everything is drawn in centimetres with x = 0 on the centre line and y = 0 at
// the high point of the shoulder (tops) or the top of the waistband (bottoms).
// `renderView` then scales a view to fit and writes it out as SVG.
// The same code draws the picture on the page, in the PDF and in the spreadsheet.
import type { ArtworkRow, DimKey, Dims, Features, Kind } from './types';
import { isBottom } from './types';

export type Pt = [number, number];
interface Cmd { t: 'L' | 'C' | 'Q'; c1?: Pt; c2?: Pt; p: Pt }
export interface Path { start: Pt; cmds: Cmd[]; closed?: boolean }
export type Layer = 'fill' | 'line' | 'rib' | 'stitch' | 'thick';
export interface Shape { layer: Layer; paths: Path[] }
export interface Dot { c: Pt; r: number }
export interface DimLine { key: DimKey; a: Pt; b: Pt; badge: Pt; leader?: boolean }
export interface PrintBox { n: number; x: number; y: number; w: number; h: number }
export interface View { shapes: Shape[]; dots: Dot[]; dims: DimLine[]; prints: PrintBox[] }
export interface Box { x: number; y: number; w: number; h: number }
export interface Sketch { front: View; back: View; box: Box }

const rad = (deg: number) => (deg * Math.PI) / 180;
const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
const add = (p: Pt, q: Pt): Pt => [p[0] + q[0], p[1] + q[1]];
const sub = (p: Pt, q: Pt): Pt => [p[0] - q[0], p[1] - q[1]];
const mul = (p: Pt, k: number): Pt => [p[0] * k, p[1] * k];
const mix = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
const unit = (p: Pt): Pt => { const n = Math.hypot(p[0], p[1]) || 1; return [p[0] / n, p[1] / n]; };
const flip = (p: Pt): Pt => [-p[0], p[1]];
const L = (p: Pt): Cmd => ({ t: 'L', p });
const C = (c1: Pt, c2: Pt, p: Pt): Cmd => ({ t: 'C', c1, c2, p });
const Q = (c: Pt, p: Pt): Cmd => ({ t: 'Q', c1: c, p });
const open = (start: Pt, ...cmds: Cmd[]): Path => ({ start, cmds });
const closed = (start: Pt, ...cmds: Cmd[]): Path => ({ start, cmds, closed: true });
const bezier = (p0: Pt, c1: Pt, c2: Pt, p3: Pt, t: number): Pt => {
  const u = 1 - t;
  return [0, 1].map((i) => u * u * u * p0[i] + 3 * u * u * t * c1[i] + 3 * u * t * t * c2[i] + t * t * t * p3[i]) as Pt;
};

function reverse(path: Path): Path {
  const points = [path.start, ...path.cmds.map((c) => c.p)];
  const cmds: Cmd[] = [];
  for (let i = path.cmds.length - 1; i >= 0; i--) {
    const c = path.cmds[i];
    cmds.push(c.t === 'C' ? C(c.c2!, c.c1!, points[i]) : c.t === 'Q' ? Q(c.c1!, points[i]) : L(points[i]));
  }
  return { start: points[points.length - 1], cmds };
}
function mirror(path: Path): Path {
  return { start: flip(path.start), closed: path.closed, cmds: path.cmds.map((c) => ({ t: c.t, c1: c.c1 && flip(c.c1), c2: c.c2 && flip(c.c2), p: flip(c.p) })) };
}
/** Joins paths end to start. Each one must begin where the one before it stopped. */
const join = (...paths: Path[]): Path => ({ start: paths[0].start, cmds: paths.flatMap((p) => p.cmds), closed: true });
/** A curve between two points at the same height that dips (or rises) by `depth` in the middle. */
const arc = (half: number, y: number, depth: number): Path =>
  open([-half, y], C([-half * 0.72, y + depth / 0.75], [half * 0.72, y + depth / 0.75], [half, y]));
/** Straight lines running from one edge to another, as rib knit is drawn. */
function ribs(a1: Pt, a2: Pt, b1: Pt, b2: Pt, gap = 1.5): Path[] {
  const n = Math.max(2, Math.round(Math.hypot(a2[0] - a1[0], a2[1] - a1[1]) / gap));
  return Array.from({ length: n - 1 }, (_, i) => open(mix(a1, a2, (i + 1) / n), L(mix(b1, b2, (i + 1) / n))));
}
const both = (path: Path): Path[] => [path, mirror(path)];
const newView = (): View => ({ shapes: [], dots: [], dims: [], prints: [] });

interface Spot { view: 'front' | 'back'; c: Pt; w: number; h: number; maxW: number; maxH: number }

function placePrints(art: ArtworkRow[], spots: Partial<Record<ArtworkRow['placement'], Spot>>, front: View, back: View) {
  art.forEach((row, i) => {
    const spot = spots[row.placement];
    if (!spot) return;
    const w = clamp(row.width ?? spot.w, 1.5, spot.maxW);
    const h = clamp(row.height ?? spot.h, 1.5, spot.maxH);
    (spot.view === 'front' ? front : back).prints.push({ n: i + 1, x: spot.c[0] - w / 2, y: spot.c[1] - h / 2, w, h });
  });
}

// ---------------------------------------------------------------- tops

function top(f: Features, d: Dims, art: ArtworkRow[]): { front: View; back: View } {
  const front = newView();
  const back = newView();
  const all = (layer: Layer, ...paths: Path[]) => { front.shapes.push({ layer, paths }); back.shapes.push({ layer, paths }); };

  const hood = f.neck === 'hood';
  const sleeveless = f.sleeve === 'sleeveless';
  const raglan = f.shoulder === 'raglan' && !sleeveless;
  const long = f.sleeve === 'long';
  const ribCuff = f.cuff === 'rib' && !sleeveless;
  const ribHem = f.hem === 'rib';

  const hw = d.chest / 2;
  const nw = d.neckWidth / 2;
  const sw = Math.max(d.shoulder / 2, nw + 4);
  const slope = clamp(0.24 * (sw - nw), 1.5, 5.5);
  const NP: Pt = [nw, 0];
  const SP: Pt = [sw, slope];
  const depth = Math.sqrt(Math.max(d.armhole ** 2 - (hw - sw) ** 2, (0.7 * d.armhole) ** 2));
  const AP: Pt = [hw, slope + depth];
  const bodyEnd = d.length - (ribHem ? d.hemRib : 0);
  const hemHalf = d.hem / 2;
  const hemX = ribHem ? hemHalf + 0.7 : hemHalf;

  // The body: down the right-hand side, along the hem, back up the left.
  const bow = f.shoulder === 'drop' ? 0.6 : 2;
  const armhole = raglan
    ? open(NP, C([nw + (hw - nw) * 0.42, depth * 0.2], [hw - 3.5, AP[1] - depth * 0.32], AP))
    : sleeveless
      ? open(NP, L(SP), C([sw - 1.2, slope + depth * 0.55], [sw + (hw - sw) * 0.2, AP[1] - 0.4], AP))
      : open(NP, L(SP), C([sw - bow, slope + depth * 0.42], [Math.min(sw, hw) - bow * 0.8, slope + depth * 0.9], AP));
  const side = ribHem
    ? open(AP, C([hw, AP[1] + (bodyEnd - AP[1]) * 0.5], [hw + 0.3, bodyEnd - 2], [hemX, bodyEnd]))
    : open(AP, L([hemX, bodyEnd]));
  const right = { start: NP, cmds: [...armhole.cmds, ...side.cmds] };
  const hemLine = ribHem ? open([hemX, bodyEnd], L([-hemX, bodyEnd])) : open([hemX, bodyEnd], Q([0, bodyEnd + 1], [-hemX, bodyEnd]));
  const plainNeck = f.neck === 'crew' || f.neck === 'v' || f.neck === 'scoop';
  const neckTop = plainNeck ? arc(nw, 0, -0.5) : open([-nw, 0], L([nw, 0]));
  const body = join(right, hemLine, reverse(mirror(right)), neckTop);

  // Sleeves go down first so the body's armhole seam is drawn over them.
  let sleeveTop: [Pt, Pt] | null = null; // the top edge, from shoulder to end
  let sleeveEnd: [Pt, Pt] | null = null; // the opening, top to bottom
  let sleeveDir: Pt = [1, 0];
  let sleeveMid: Pt = SP;
  let cuffMid: Pt | null = null;
  if (!sleeveless) {
    let len = d.sleeve - (ribCuff ? d.cuffHeight : 0);
    if (raglan) len -= Math.hypot(sw - nw, slope);
    len = Math.max(len, 6);
    let ST: Pt;
    let dir: Pt;
    let topEdge: Cmd[];
    let under: (from: Pt) => Cmd;
    if (long) {
      const control = add(SP, mul([Math.cos(rad(44)), Math.sin(rad(44))], len * 0.5));
      ST = add(SP, mul([Math.cos(rad(60)), Math.sin(rad(60))], len * 0.985));
      dir = unit(sub(ST, control));
      topEdge = [Q(control, ST)];
      // The underarm seam: almost straight, pulled a little towards the top edge.
      under = (from) => Q(add(mix(from, AP, 0.5), mul([dir[1], -dir[0]], 1.4)), AP);
    } else {
      dir = [Math.cos(rad(32)), Math.sin(rad(32))];
      ST = add(SP, mul(dir, len));
      topEdge = [L(ST)];
      under = () => L(AP);
    }
    const nrm: Pt = [-dir[1], dir[0]];
    const endW = ribCuff ? d.cuffWidth * (long ? 1.22 : 1.1) : d.sleeveOpening;
    const SB = add(ST, mul(nrm, endW));
    const start = raglan ? NP : SP;
    const tuck: Pt = [Math.min(sw, hw) - 7, AP[1] - depth * 0.45]; // closes the shape underneath the body
    const outline = closed(start, ...(raglan ? [L(SP)] : []), ...topEdge, L(SB), under(SB), Q(tuck, start));
    all('fill', ...both(outline));
    sleeveTop = [SP, ST];
    sleeveEnd = [ST, SB];
    sleeveDir = dir;
    sleeveMid = mix(mix(SP, ST, long ? 0.32 : 0.5), mix(AP, SB, long ? 0.32 : 0.5), 0.5);
    if (ribCuff) {
      const c1 = add(ST, mul(nrm, (endW - d.cuffWidth) / 2));
      const c2 = add(c1, mul(nrm, d.cuffWidth));
      const c3 = add(c2, mul(dir, d.cuffHeight));
      const c4 = add(c1, mul(dir, d.cuffHeight));
      all('fill', ...both(closed(c1, L(c4), L(c3), L(c2))));
      all('rib', ...ribs(c1, c2, c4, c3, 1.3).flatMap(both));
      sleeveEnd = [c4, c3];
      cuffMid = mix(c1, c4, 0.5);
    } else {
      all('stitch', ...both(open(sub(ST, mul(dir, 2)), L(sub(SB, mul(dir, 2))))));
    }
  }

  all('fill', body);
  if (ribHem) {
    const t1: Pt = [-hemX, bodyEnd], t2: Pt = [hemX, bodyEnd], b1: Pt = [-hemHalf + 0.2, d.length], b2: Pt = [hemHalf - 0.2, d.length];
    all('fill', closed(t1, L(t2), L(b2), L(b1)));
    all('rib', ...ribs(t1, t2, b1, b2));
  } else {
    all('stitch', open([hemX - 0.2, bodyEnd - 2.2], Q([0, bodyEnd - 1.2], [-hemX + 0.2, bodyEnd - 2.2])));
  }

  // ---- neck, front and back
  const r = d.neckRib;
  const nd = d.neckDrop;
  let frontNeckBottom = nd; // where a zip, placket or print can start
  let topOfGarment = -1;
  let hoodHalf = 0;
  let hoodTop = 0;
  if (plainNeck) {
    const backSeam = arc(nw - 0.3, 0.1, 1.7);
    if (f.neck === 'v') {
      front.shapes.push({ layer: 'line', paths: [
        open([-nw, 0], Q([-nw * 0.6, nd * 0.5], [0, nd]), Q([nw * 0.6, nd * 0.5], [nw, 0])),
        open([-(nw - r), -0.3], Q([-(nw - r) * 0.6, (nd - r * 1.4) * 0.5], [0, nd - r * 1.4]), Q([(nw - r) * 0.6, (nd - r * 1.4) * 0.5], [nw - r, -0.3])),
        backSeam,
      ] });
    } else {
      front.shapes.push({ layer: 'line', paths: [arc(nw, 0, nd), arc(nw - r * 0.9, -0.3, nd - r + 0.3), backSeam] });
    }
    back.shapes.push({ layer: 'line', paths: [backSeam] });
  } else if (f.neck === 'mock') {
    const col = d.collar;
    const band = (seamDepth: number) => closed([-nw, 0], L([-nw + 0.5, -col]), Q([0, -col - 0.5], [nw - 0.5, -col]), L([nw, 0]), ...reverse(arc(nw, 0, seamDepth)).cmds);
    const count = Math.max(4, Math.round((2 * nw) / 1.4));
    const lines = (seamDepth: number) => Array.from({ length: count - 1 }, (_, i) => {
      const t = ((i + 1) / count) * 2 - 1;
      return open([t * (nw - 0.5), -col - 0.4 * (1 - t * t)], L([t * nw, seamDepth * (1 - t * t) * 0.92]));
    });
    frontNeckBottom = 3;
    front.shapes.push({ layer: 'fill', paths: [band(3)] }, { layer: 'rib', paths: lines(3) });
    back.shapes.push({ layer: 'fill', paths: [band(1.4)] }, { layer: 'rib', paths: lines(1.4) });
    topOfGarment = -col - 0.5;
  } else if (f.neck === 'polo') {
    const up = -2.4;
    const centre: Pt = [0.5, nd - 1];
    const tip: Pt = [nw * 0.62 + 2, nd + 3.2];
    const stand = closed([-(nw - 0.2), -0.9], C([-nw * 0.5, up], [nw * 0.5, up], [nw - 0.2, -0.9]), L(centre), L(flip(centre)));
    const leaf = closed([nw - 0.2, -0.9], C([nw + 1.4, -0.3], [nw + 2.3, 1], [nw + 2.2, 2.2]), L(tip), L(centre), C([nw * 0.45, nd * 0.55], [nw - 2.6, 2], [nw - 2.4, 0.2]));
    front.shapes.push({ layer: 'fill', paths: [stand] }, { layer: 'fill', paths: both(leaf) }, { layer: 'line', paths: [arc(nw - 2.4, 0.2, 1.5)] });
    const fall = closed([-(nw + 1.6), 1.2], C([-nw * 0.6, up - 0.6], [nw * 0.6, up - 0.6], [nw + 1.6, 1.2]), C([nw * 0.6, 5.4], [-nw * 0.6, 5.4], [-(nw + 1.6), 1.2]));
    back.shapes.push({ layer: 'fill', paths: [fall] });
    frontNeckBottom = nd - 1;
    topOfGarment = up;
  } else if (hood) {
    const B = Math.max(nw, d.hoodWidth * 0.5);
    const H = d.hoodHeight * 0.7;
    const yB = B > nw ? (slope * (B - nw)) / (sw - nw) : 0;
    const vee = clamp(H * 0.5, 10, 15);
    const zip = f.opening === 'full-zip';
    const outer = open([-B, yB], C([-1.29 * B, yB - 0.43 * H], [-0.87 * B, -0.985 * H], [0, -H]), C([0.87 * B, -0.985 * H], [1.29 * B, yB - 0.43 * H], [B, yB]));
    const neckline = open([B, yB], C([0.82 * B, yB + 0.34 * vee], [0.49 * B, 0.7 * vee], [0, vee]), C([-0.49 * B, 0.7 * vee], [-0.82 * B, yB + 0.34 * vee], [-B, yB]));
    front.shapes.push({ layer: 'fill', paths: [join(outer, neckline)] });
    const opening = open([-B, yB], C([-1.2 * B, yB - 0.39 * H], [-0.71 * B, -0.69 * H], [0, -0.7 * H]), C([0.71 * B, -0.69 * H], [1.2 * B, yB - 0.39 * H], [B, yB]));
    const nape = open([-B, yB], C([-0.8 * B, -0.25 * H], [-0.44 * B, -0.36 * H], [0, -0.36 * H]), C([0.44 * B, -0.36 * H], [0.8 * B, -0.25 * H], [B, yB]));
    // The two front edges of the hood: crossed over on a pullover, meeting at the zip on a zip hoodie.
    const edge = zip
      ? open([-0.16 * B, -0.34 * H], C([-0.2 * B, 0], [-0.1 * B, 0.6 * vee], [0, vee]))
      : open([-0.56 * B, 0.62 * vee], C([-0.38 * B, 0.24 * vee], [-0.2 * B, 0.02 * vee], [0.13 * B, -0.34 * H]));
    const seamStitch = open([B - 0.9, yB + 0.9], C([0.8 * B - 0.8, yB + 0.34 * vee + 0.9], [0.49 * B - 0.5, 0.7 * vee + 1], [zip ? 1 : 0, vee + 1.1]));
    front.shapes.push({ layer: 'line', paths: [opening, nape, ...both(edge)] }, { layer: 'stitch', paths: both(seamStitch) });
    if (f.drawcord) {
      const cord = open([0.31 * B, 0.82 * vee], C([0.34 * B, vee + 4], [0.4 * B, vee + 9], [0.36 * B, vee + 14]));
      front.shapes.push({ layer: 'line', paths: both(cord) }, { layer: 'thick', paths: both(open([0.36 * B, vee + 14], L([0.355 * B, vee + 16.4]))) });
      front.dots.push({ c: [0.31 * B, 0.82 * vee], r: 0.5 }, { c: [-0.31 * B, 0.82 * vee], r: 0.5 });
    }
    const T = d.hoodHeight * 0.62;
    back.shapes.push(
      { layer: 'fill', paths: [closed([-B, yB], C([-B - 2, T * 0.35], [-B * 0.55, T * 0.98], [0, T]), C([B * 0.55, T * 0.98], [B + 2, T * 0.35], [B, yB]), C([B * 0.5, -2.6], [-B * 0.5, -2.6], [-B, yB]))] },
      { layer: 'line', paths: [open([0, -1.9], L([0, T]))] },
    );
    frontNeckBottom = vee;
    topOfGarment = -H;
    hoodHalf = 1.16 * B;
    hoodTop = -H;
  }

  // ---- pocket, opening
  let pocketTop = bodyEnd;
  if (f.pocket === 'kangaroo') {
    const wB = Math.min(hw, hemX + 2) * 0.64;
    const wT = wB * 0.56;
    const h = clamp(d.length * 0.33, 12, bodyEnd - AP[1] - 4);
    pocketTop = bodyEnd - h;
    const lift = h * 0.44;
    front.shapes.push(
      { layer: 'fill', paths: [closed([-wT, pocketTop], L([wT, pocketTop]), L([wB, bodyEnd - lift]), L([wB, bodyEnd]), L([-wB, bodyEnd]), L([-wB, bodyEnd - lift]))] },
      { layer: 'stitch', paths: [open([-wB + 1.2, bodyEnd - 1], L([-wB + 1.2, bodyEnd - lift + 0.4]), L([-wT + 0.6, pocketTop + 1.2]), L([wT - 0.6, pocketTop + 1.2]), L([wB - 1.2, bodyEnd - lift + 0.4]), L([wB - 1.2, bodyEnd - 1]))] },
    );
  } else if (f.pocket === 'chest') {
    const cx = hw * 0.47;
    const y = slope + depth * 0.62;
    front.shapes.push(
      { layer: 'fill', paths: [closed([cx - 5.2, y], L([cx + 5.2, y]), L([cx + 5.2, y + 10.4]), L([cx, y + 12]), L([cx - 5.2, y + 10.4]))] },
      { layer: 'stitch', paths: [open([cx - 5.2, y + 1.6], L([cx + 5.2, y + 1.6]))] },
    );
  } else if (f.pocket === 'side') {
    front.shapes.push({ layer: 'thick', paths: both(open([hw * 0.52, bodyEnd - clamp(d.length * 0.27, 10, 20)], L([hw * 0.8, bodyEnd - 4.5]))) });
  }
  if (f.opening === 'full-zip' || f.opening === 'half-zip') {
    const y1 = f.neck === 'mock' ? -d.collar : frontNeckBottom;
    const y2 = f.opening === 'full-zip' ? d.length : Math.min(y1 + d.placket, bodyEnd - 6);
    front.shapes.push(
      { layer: 'line', paths: [open([0, y1], L([0, y2])), ...(f.opening === 'half-zip' ? [open([-1.1, y2], L([1.1, y2]))] : [])] },
      { layer: 'stitch', paths: both(open([1.1, y1 + 0.6], L([1.1, y2 - (f.opening === 'half-zip' ? 0 : 0.4)]))) },
      { layer: 'fill', paths: [closed([-0.55, y1 + 0.5], L([0.55, y1 + 0.5]), L([0.55, y1 + 3]), L([-0.55, y1 + 3]))] },
    );
  } else if (f.opening === 'buttons' || f.neck === 'polo') {
    const y1 = frontNeckBottom;
    const len = clamp(d.placket, 6, bodyEnd - y1 - 8);
    const half = 1.75;
    front.shapes.push(
      { layer: 'fill', paths: [closed([-half, y1], L([half, y1]), L([half, y1 + len]), L([-half, y1 + len]))] },
      { layer: 'stitch', paths: [open([-half, y1 + len - 1.6], L([half, y1 + len - 1.6]))] },
    );
    const count = len > 12 ? 3 : 2;
    for (let i = 0; i < count; i++) front.dots.push({ c: [0, y1 + 1.8 + (i * (len - 5)) / Math.max(count - 1, 1)], r: 0.6 });
  }

  // ---- artwork
  const printTop = frontNeckBottom + (hood ? 4 : 6.5);
  const printMaxH = Math.max((f.pocket === 'kangaroo' ? pocketTop : bodyEnd) - printTop - 3, 6);
  const sleeveSpot = (side: 1 | -1): Spot | undefined =>
    sleeveless ? undefined : { view: 'front', c: [side * sleeveMid[0], sleeveMid[1]], w: 6, h: 6, maxW: 12, maxH: 14 };
  const frontH = (row?: ArtworkRow) => clamp(row?.height ?? 30, 1.5, printMaxH);
  const firstFront = art.find((row) => row.placement === 'front-centre');
  placePrints(art, {
    'front-centre': { view: 'front', c: [0, printTop + frontH(firstFront) / 2], w: 28, h: 30, maxW: d.chest - 8, maxH: printMaxH },
    'left-chest': { view: 'front', c: [hw * 0.46, slope + depth * 0.74], w: 9, h: 9, maxW: hw * 0.7, maxH: 14 },
    'right-chest': { view: 'front', c: [-hw * 0.46, slope + depth * 0.74], w: 9, h: 9, maxW: hw * 0.7, maxH: 14 },
    'front-hem': { view: 'front', c: [hemX * 0.62, bodyEnd - 6], w: 5, h: 3, maxW: 12, maxH: 8 },
    'back-centre': { view: 'back', c: [0, 9 + clamp(art.find((row) => row.placement === 'back-centre')?.height ?? 35, 1.5, bodyEnd - 14) / 2 + (hood ? d.hoodHeight * 0.62 - 6 : 0)], w: 30, h: 35, maxW: d.chest - 8, maxH: bodyEnd - 14 },
    'back-neck': { view: 'back', c: [0, hood ? d.hoodHeight * 0.62 + 4 : 6], w: 8, h: 3, maxW: 16, maxH: 8 },
    'left-sleeve': sleeveSpot(1),
    'right-sleeve': sleeveSpot(-1),
    hood: hood ? { view: 'front', c: [hoodHalf * 0.74, hoodTop * 0.45], w: 6, h: 4, maxW: 9, maxH: 9 } : undefined,
  }, front, back);

  // ---- where each measurement is taken
  const dim = (key: DimKey, a: Pt, b: Pt, at = 0.5, leader = false) => front.dims.push({ key, a, b, badge: leader ? b : mix(a, b, at), leader });
  const chestY = AP[1] + 2.5;
  dim('chest', [-hw, chestY], [hw, chestY], 0.72);
  dim('length', [-nw - 1.2, 0.3], [-nw - 1.2, d.length], 0.56);
  if (!raglan) dim('shoulder', [-sw, slope], [sw, slope], 0.88);
  dim('armhole', flip(SP), flip(AP), 0.5);
  dim('hem', [-hemHalf, d.length + 2.6], [hemHalf, d.length + 2.6]);
  if (ribHem) dim('hemRib', [hemX + 2.2, bodyEnd], [hemX + 2.2, d.length], 0.5);
  if (sleeveTop && sleeveEnd) {
    const out: Pt = [sleeveDir[1], -sleeveDir[0]];
    const chord = unit(sub(sleeveTop[1], sleeveTop[0]));
    const up: Pt = [chord[1], -chord[0]];
    const lift = long ? 4.2 : 2.4;
    dim('sleeve', add(raglan ? NP : sleeveTop[0], mul(up, lift)), add(ribCuff ? sleeveEnd[0] : sleeveTop[1], mul(up, lift)), 0.5);
    const a = flip(add(sleeveEnd[0], mul(sleeveDir, 2.2)));
    const b = flip(add(sleeveEnd[1], mul(sleeveDir, 2.2)));
    dim(ribCuff ? 'cuffWidth' : 'sleeveOpening', a, b);
    if (cuffMid) dim('cuffHeight', cuffMid, add(cuffMid, mul(out, 4)), 1, true);
  }
  if (hood) {
    dim('hoodHeight', [hoodHalf + 2.4, 0.5], [hoodHalf + 2.4, hoodTop], 0.5);
    dim('hoodWidth', [-hoodHalf, hoodTop * 0.52], [hoodHalf, hoodTop * 0.52], 0.3);
  } else {
    const above = topOfGarment - 2.2;
    dim('neckWidth', [-nw, above], [nw, above]);
    if (plainNeck) {
      dim('neckRib', [nw - r / 2, 0.2], [nw + 3.4, -3.6], 1, true);
      dim('neckDrop', [0, 0], [0, nd], 0.5);
    } else {
      dim('collar', f.neck === 'mock' ? [nw * 0.5, -d.collar / 2] : [nw + 1.2, 0.6], [nw + 4.6, f.neck === 'mock' ? -d.collar - 2.6 : -3.4], 1, true);
    }
  }
  if (f.opening === 'buttons' || f.opening === 'half-zip' || f.neck === 'polo') {
    const y1 = f.neck === 'mock' && f.opening === 'half-zip' ? -d.collar : frontNeckBottom;
    dim('placket', [3.4, y1], [3.4, y1 + d.placket], 0.5);
  }
  return { front, back };
}

// ---------------------------------------------------------------- bottoms

function bottom(kind: Kind, f: Features, d: Dims, art: ArtworkRow[]): { front: View; back: View } {
  const front = newView();
  const back = newView();
  const all = (layer: Layer, ...paths: Path[]) => { front.shapes.push({ layer, paths }); back.shapes.push({ layer, paths }); };

  const shorts = kind === 'shorts';
  const cuffed = f.cuff === 'rib';
  const wb = d.waist / 2;
  const wbH = d.waistband;
  const splay = rad(shorts ? 5 : 6);
  // One leg laid flat is wider than half the hip, but drawn that wide the hips balloon.
  const thigh = Math.min(d.thigh, d.hip / 2 + 2);
  const ax: Pt = [Math.sin(splay), Math.cos(splay)]; // down the leg
  const nx: Pt = [Math.cos(splay), -Math.sin(splay)]; // across the leg, outwards
  const crotch: Pt = [0, d.frontRise];
  const O = add(crotch, mul(nx, thigh));
  const legLen = Math.max(d.inseam - (cuffed ? d.cuffHeight : 0), 4);
  const mid = add(add(crotch, mul(nx, thigh / 2)), mul(ax, legLen));
  const endW = cuffed ? d.legOpening * 1.25 : d.legOpening;
  const inner = sub(mid, mul(nx, endW / 2));
  const outer = add(mid, mul(nx, endW / 2));
  const W0: Pt = [wb + 0.5, wbH];
  const c1: Pt = [W0[0] + (O[0] - W0[0]) * 0.6, wbH + (O[1] - wbH) * 0.3];
  const c2: Pt = [O[0] - 0.6, wbH + (O[1] - wbH) * 0.72];

  const right = open(W0, C(c1, c2, O), L(outer), L(inner), L(crotch));
  all('fill', join(right, reverse(mirror(right)), open(flip(W0), L(W0))));
  all('line', open([0, wbH], L(crotch)));

  let legEnd: [Pt, Pt] = [inner, outer];
  let cuffMid: Pt | null = null;
  if (cuffed) {
    const k1 = sub(mid, mul(nx, d.legOpening / 2));
    const k2 = add(mid, mul(nx, d.legOpening / 2));
    const k3 = add(k2, mul(ax, d.cuffHeight));
    const k4 = add(k1, mul(ax, d.cuffHeight));
    all('fill', ...both(closed(k1, L(k2), L(k3), L(k4))));
    all('rib', ...ribs(k1, k2, k4, k3, 1.4).flatMap(both));
    legEnd = [k4, k3];
    cuffMid = mix(k2, k3, 0.5);
  } else {
    all('stitch', ...both(open(sub(inner, mul(ax, 2.2)), L(sub(outer, mul(ax, 2.2))))));
  }

  const band = closed([-wb, 0], L([wb, 0]), L([wb, wbH]), L([-wb, wbH]));
  all('fill', band);
  all('rib', ...ribs([-wb, 0], [wb, 0], [-wb, wbH], [wb, wbH], 1.7));
  if (f.drawcord) {
    const cord = open([1.3, wbH * 0.55], C([1.7, wbH + 4], [3.4, wbH + 8], [2.8, wbH + 12.5]));
    front.shapes.push({ layer: 'line', paths: both(cord) }, { layer: 'thick', paths: both(open([2.8, wbH + 12.5], L([2.7, wbH + 14.8]))) });
    front.dots.push({ c: [1.3, wbH * 0.55], r: 0.5 }, { c: [-1.3, wbH * 0.55], r: 0.5 });
  }
  if (f.pocket !== 'none') {
    const at = bezier(W0, c1, c2, O, 0.66);
    front.shapes.push({ layer: 'line', paths: both(open([wb * 0.6, wbH], C([wb * 0.72, wbH + (at[1] - wbH) * 0.5], [at[0] - 3, at[1] - 1.5], at))) });
  }

  const thighMid = add(add(crotch, mul(nx, thigh / 2)), mul(ax, Math.min(legLen * 0.3, 14)));
  placePrints(art, {
    'left-leg': { view: 'front', c: thighMid, w: 8, h: 8, maxW: thigh - 6, maxH: Math.max(legLen * 0.5, 6) },
    'right-leg': { view: 'front', c: flip(thighMid), w: 8, h: 8, maxW: thigh - 6, maxH: Math.max(legLen * 0.5, 6) },
    'front-hem': { view: 'front', c: add(mid, mul(ax, -5)), w: 5, h: 3, maxW: 10, maxH: 8 },
    'back-centre': { view: 'back', c: [O[0] * 0.5, wbH + 9], w: 8, h: 8, maxW: 14, maxH: 14 },
  }, front, back);

  const dim = (view: View, key: DimKey, a: Pt, b: Pt, at = 0.5, leader = false) => view.dims.push({ key, a, b, badge: leader ? b : mix(a, b, at), leader });
  const hipY = wbH + (d.frontRise - wbH) * 0.6;
  dim(front, 'waist', [-wb, -2.4], [wb, -2.4]);
  dim(front, 'hip', [-d.hip / 2, hipY], [d.hip / 2, hipY], 0.24);
  const t0 = add(crotch, mul(ax, 2.5));
  dim(front, 'thigh', t0, add(t0, mul(nx, thigh)), 0.55);
  dim(front, 'legOpening', flip(add(legEnd[0], mul(ax, 2.4))), flip(add(legEnd[1], mul(ax, 2.4))));
  dim(front, 'inseam', add(add(crotch, mul(nx, 2.4)), mul(ax, 1)), add(legEnd[0], mul(nx, 2.4)), 0.5);
  const edge = Math.max(O[0], outer[0]) + 4;
  dim(front, 'outseam', [-edge, 0], [-edge, legEnd[1][1]], 0.45);
  dim(front, 'frontRise', [1.8, 0], [1.8, d.frontRise], 0.42);
  dim(front, 'waistband', [wb + 2.6, 0], [wb + 2.6, wbH], 0.5);
  if (cuffMid) dim(front, 'cuffHeight', cuffMid, add(cuffMid, mul(nx, 4.2)), 1, true);
  dim(back, 'backRise', [1.8, 0], [1.8, d.frontRise], 0.42);
  return { front, back };
}

// ---------------------------------------------------------------- output

function bounds(views: View[]): Box {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const see = (p: Pt, pad = 0) => {
    minX = Math.min(minX, p[0] - pad); maxX = Math.max(maxX, p[0] + pad);
    minY = Math.min(minY, p[1] - pad); maxY = Math.max(maxY, p[1] + pad);
  };
  for (const view of views) {
    for (const shape of view.shapes) for (const path of shape.paths) {
      see(path.start);
      for (const c of path.cmds) { see(c.p); if (c.c1) see(c.c1); if (c.c2) see(c.c2); }
    }
    for (const d of view.dims) { see(d.a, 0.6); see(d.b, 0.6); see(d.badge, 2.6); }
    for (const p of view.prints) { see([p.x, p.y]); see([p.x + p.w, p.y + p.h]); }
  }
  // Keep the centre line in the middle so front and back sit the same way.
  const half = Math.max(-minX, maxX);
  return { x: -half, y: minY, w: half * 2, h: maxY - minY };
}

/** The front and back drawing of a garment, or null for garments we have no drawing for. */
export function sketch(kind: Kind, f: Features, d: Dims, art: ArtworkRow[] = []): Sketch | null {
  if (kind === 'other') return null;
  const { front, back } = isBottom(kind) ? bottom(kind, f, d, art) : top(f, d, art);
  return { front, back, box: bounds([front, back]) };
}

export interface Palette { line: string; fill: string; stitch: string; dim: string; badge: string; badgeText: string; font: string }
export const SCREEN: Palette = { line: 'var(--fg)', fill: 'var(--flat)', stitch: 'var(--mark)', dim: 'var(--dim)', badge: 'var(--mark)', badgeText: 'var(--bg)', font: 'var(--mono)' };
export const PAPER: Palette = { line: '#1a1813', fill: '#f4efe4', stitch: '#b30e29', dim: '#565044', badge: '#b30e29', badgeText: '#ffffff', font: 'Arial, Helvetica, sans-serif' };

const num = (n: number) => String(Math.round(n * 10) / 10);

/**
 * One view as an SVG string, drawn for the width it will be shown at, so that
 * line weights and letters come out at their true size instead of being shrunk
 * by the browser. `letters` says which measurements get a lettered line.
 */
export function renderView(view: View, box: Box, palette: Palette, letters: Partial<Record<DimKey, string>> = {}, width = 620): { svg: string; width: number; height: number } {
  const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
  const pad = Math.round(clamp(width * 0.042, 6, 26));
  const k = (width - pad * 2) / box.w; // pixels per centimetre
  const height = Math.ceil(box.h * k + pad * 2);
  const X = (x: number) => num(pad + (x - box.x) * k);
  const Y = (y: number) => num(pad + (y - box.y) * k);
  const P = (p: Pt) => `${X(p[0])} ${Y(p[1])}`;
  const d = (path: Path) =>
    `M${P(path.start)}` + path.cmds.map((c) => (c.t === 'C' ? `C${P(c.c1!)} ${P(c.c2!)} ${P(c.p)}` : c.t === 'Q' ? `Q${P(c.c1!)} ${P(c.p)}` : `L${P(c.p)}`)).join('') + (path.closed ? 'Z' : '');
  const line = num(clamp(k * 0.62, 1.1, 2.2));
  const badge = clamp(k * 2.7, 7.5, 10.5); // radius of a lettered badge
  const square = clamp(k * 4.2, 11, 16); // side of a numbered artwork square
  const styles: Record<Layer, string> = {
    fill: `fill:${palette.fill};stroke:${palette.line};stroke-width:${line}`,
    line: `fill:none;stroke:${palette.line};stroke-width:${line}`,
    thick: `fill:none;stroke:${palette.line};stroke-width:${num(clamp(k * 1.25, 2, 4.6))}`,
    rib: `fill:none;stroke:${palette.line};stroke-width:${num(clamp(k * 0.28, 0.5, 1))};opacity:.42`,
    stitch: `fill:none;stroke:${palette.stitch};stroke-width:${num(clamp(k * 0.4, 0.8, 1.4))};stroke-dasharray:${num(clamp(k * 1.35, 2.5, 5))} ${num(clamp(k * 1.1, 2, 4))}`,
  };
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" stroke-linejoin="round" stroke-linecap="round">`];
  for (const shape of view.shapes) out.push(`<path d="${shape.paths.map(d).join('')}" style="${styles[shape.layer]}"/>`);
  for (const dot of view.dots) out.push(`<circle cx="${X(dot.c[0])}" cy="${Y(dot.c[1])}" r="${num(dot.r * k)}" style="fill:${palette.fill};stroke:${palette.line};stroke-width:${num(clamp(k * 0.45, 0.8, 1.6))}"/>`);
  for (const p of view.prints) {
    const x = pad + (p.x - box.x) * k, y = pad + (p.y - box.y) * k;
    out.push(`<rect x="${num(x)}" y="${num(y)}" width="${num(p.w * k)}" height="${num(p.h * k)}" style="fill:none;stroke:${palette.dim};stroke-width:${num(clamp(k * 0.4, 0.8, 1.4))};stroke-dasharray:3 4"/>`);
    out.push(`<rect x="${num(x - square / 2)}" y="${num(y - square / 2)}" width="${num(square)}" height="${num(square)}" style="fill:${palette.line}"/>`);
    out.push(`<text x="${num(x)}" y="${num(y + 0.5)}" text-anchor="middle" dominant-baseline="central" style="font:600 ${num(square * 0.7)}px ${palette.font};fill:${palette.fill}">${p.n}</text>`);
  }
  for (const dim of view.dims) {
    const letter = letters[dim.key];
    if (!letter) continue;
    const a: Pt = [pad + (dim.a[0] - box.x) * k, pad + (dim.a[1] - box.y) * k];
    const b: Pt = [pad + (dim.b[0] - box.x) * k, pad + (dim.b[1] - box.y) * k];
    const at: Pt = [pad + (dim.badge[0] - box.x) * k, pad + (dim.badge[1] - box.y) * k];
    const n = unit([-(b[1] - a[1]), b[0] - a[0]]);
    const t = clamp(k * 1.3, 3, 5);
    const tick = (p: Pt) => `M${num(p[0] - n[0] * t)} ${num(p[1] - n[1] * t)}L${num(p[0] + n[0] * t)} ${num(p[1] + n[1] * t)}`;
    const path = `M${num(a[0])} ${num(a[1])}L${num(b[0])} ${num(b[1])}` + (dim.leader ? '' : tick(a) + tick(b));
    out.push(`<path d="${path}" style="fill:none;stroke:${palette.dim};stroke-width:${num(clamp(k * 0.3, 0.8, 1.1))}"/>`);
    if (dim.leader) out.push(`<circle cx="${num(a[0])}" cy="${num(a[1])}" r="${num(clamp(k * 0.8, 2, 3))}" style="fill:${palette.badge}"/>`);
    out.push(`<circle cx="${num(at[0])}" cy="${num(at[1])}" r="${num(badge)}" style="fill:${palette.badge}"/>`);
    out.push(`<text x="${num(at[0])}" y="${num(at[1] + 0.5)}" text-anchor="middle" dominant-baseline="central" style="font:600 ${num(badge * 1.15)}px ${palette.font};fill:${palette.badgeText}">${letter}</text>`);
  }
  out.push('</svg>');
  return { svg: out.join(''), width, height };
}

/** A, B, C … for the points of measure, in the order of the chart. */
export const letter = (index: number) => (index < 26 ? String.fromCharCode(65 + index) : `A${String.fromCharCode(65 + index - 26)}`);
