// What the photo reader sends back, and the cleaning it gets before anything is built from it.
//
// The shape is enforced by the API (structured outputs), so every field is
// always present. Structured outputs cannot enforce lengths or number ranges,
// so `sanitize` does that here: it is the one place a model answer is trusted.
import { z } from 'zod';
import { EDGES, FITS, GENDERS, KINDS, METHODS, NECKS, OPENINGS, PLACEMENTS, POCKETS, SHOULDERS, SLEEVES } from './types';

export const AnalysisSchema = z.object({
  is_garment: z.boolean().describe('False when the photo does not clearly show a piece of clothing.'),
  problem: z.string().describe('When is_garment is false: one short sentence, in plain words, saying what the photo shows instead. Otherwise an empty string.'),
  kind: z.enum(KINDS).describe('The closest garment type. Use "other" for anything not in the list (jackets, dresses, woven shirts, jeans and so on).'),
  garment_name: z.string().describe('What a factory would call it, for example "Pullover hoodie with kangaroo pocket".'),
  style_name: z.string().describe('A short working name of two to four words, for example "Heavy fleece hoodie".'),
  description: z.string().describe('One or two plain sentences describing the garment: shape, fabric, main details.'),
  gender: z.enum(GENDERS),
  fit: z.enum(FITS),
  features: z.object({
    neck: z.enum(NECKS),
    sleeve: z.enum(SLEEVES),
    shoulder: z.enum(SHOULDERS),
    cuff: z.enum(EDGES).describe('How the sleeve ends finish (leg ends for trousers and shorts): a rib band, or a plain turned hem.'),
    hem: z.enum(EDGES).describe('How the bottom edge of a top finishes.'),
    opening: z.enum(OPENINGS),
    pocket: z.enum(POCKETS),
    drawcord: z.boolean(),
  }),
  fabric: z.object({
    name: z.string().describe('The fabric construction, for example "Single jersey", "Brushed fleece", "French terry", "Pique".'),
    composition: z.string().describe('The most likely fibre mix, for example "100% cotton" or "80% cotton, 20% polyester".'),
    weight_gsm: z.number().describe('Best guess of the weight in grams per square metre, as a whole number.'),
    mostly: z.enum(['cotton', 'synthetic']).describe('"cotton" when cotton is more than half the weight, otherwise "synthetic".'),
    lined_hood: z.boolean().describe('True when the hood is clearly two layers.'),
  }),
  colours: z.array(z.object({
    name: z.string().describe('A plain colour name, for example "Washed black".'),
    hex: z.string().describe('The colour as #RRGGBB, judged from the fabric and not from shadows or highlights.'),
    where: z.string().describe('Where it is used, for example "Body and sleeves".'),
  })).describe('The colours of the fabric panels, main colour first. Most garments have one. Add another only for panels in a second fabric colour, such as contrast sleeves. Colours of prints, cords, ribs and other trims do not go here: they go under artwork and trims.'),
  artwork: z.array(z.object({
    placement: z.enum(PLACEMENTS).describe("Left and right are the wearer's left and right."),
    description: z.string().describe('What it shows, in a few words.'),
    method: z.enum(METHODS),
    width_cm: z.number().describe('Estimated width in centimetres, judged against the garment.'),
    height_cm: z.number().describe('Estimated height in centimetres.'),
    colours: z.string().describe('The colours in it, by name.'),
    position: z.string().describe('Where exactly it sits, for example "Centred, about 8 cm below the collar seam".'),
  })).describe('One entry for each print, embroidery or patch you can see.'),
  trims: z.array(z.object({
    part: z.string().describe('For example "Neck rib", "Drawcord", "Eyelets", "Zip", "Buttons".'),
    description: z.string(),
    colour: z.string(),
    size: z.string().describe('A size if it can be judged, otherwise an empty string.'),
    placement: z.string(),
  })).describe('Visible parts other than the main fabric. Leave out thread, care labels and packing: the app adds those.'),
  construction: z.array(z.string()).describe('Short notes on how it is sewn, one detail each, only for what you can see.'),
  checks: z.array(z.string()).describe('Things the photo could not settle and the owner must confirm, each one short sentence.'),
});

export type Analysis = z.infer<typeof AnalysisSchema>;

const clean = (text: string, max: number) => text.replace(/\s+/g, ' ').trim().slice(0, max);
const between = (n: number, min: number, max: number, fallback: number) => (Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback);
const hex = (value: string) => (/^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toLowerCase() : '#8a8a8a');

/** Trims, clamps and caps a model answer so that nothing downstream has to doubt it. */
export function sanitize(a: Analysis): Analysis {
  return {
    is_garment: a.is_garment,
    problem: clean(a.problem, 200),
    kind: a.kind,
    garment_name: clean(a.garment_name, 90),
    style_name: clean(a.style_name, 50),
    description: clean(a.description, 320),
    gender: a.gender,
    fit: a.fit,
    features: { ...a.features },
    fabric: {
      name: clean(a.fabric.name, 60),
      composition: clean(a.fabric.composition, 90),
      weight_gsm: Math.round(between(a.fabric.weight_gsm, 80, 600, 180) / 5) * 5,
      mostly: a.fabric.mostly,
      lined_hood: a.fabric.lined_hood,
    },
    colours: a.colours.slice(0, 6).map((c) => ({ name: clean(c.name, 40), hex: hex(c.hex), where: clean(c.where, 60) })).filter((c) => c.name),
    artwork: a.artwork.slice(0, 8).map((w) => ({
      placement: w.placement,
      description: clean(w.description, 140),
      method: w.method,
      width_cm: Math.round(between(w.width_cm, 0.5, 80, 10) * 2) / 2,
      height_cm: Math.round(between(w.height_cm, 0.5, 90, 10) * 2) / 2,
      colours: clean(w.colours, 90),
      position: clean(w.position, 140),
    })),
    trims: a.trims.slice(0, 12).map((t) => ({
      part: clean(t.part, 40),
      description: clean(t.description, 120),
      colour: clean(t.colour, 50),
      size: clean(t.size, 40),
      placement: clean(t.placement, 80),
    })).filter((t) => t.part),
    construction: a.construction.slice(0, 10).map((line) => clean(line, 180)).filter(Boolean),
    checks: a.checks.slice(0, 8).map((line) => clean(line, 200)).filter(Boolean),
  };
}
