// Everything a tech pack holds. Lengths are stored in centimetres.

export const KINDS = ['tee', 'longsleeve', 'polo', 'sweatshirt', 'hoodie', 'zip-hoodie', 'tank', 'joggers', 'shorts', 'other'] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAMES: Record<Kind, string> = {
  tee: 'T-shirt',
  longsleeve: 'Long-sleeve T-shirt',
  polo: 'Polo shirt',
  sweatshirt: 'Sweatshirt',
  hoodie: 'Hoodie',
  'zip-hoodie': 'Zip hoodie',
  tank: 'Tank top',
  joggers: 'Joggers',
  shorts: 'Shorts',
  other: 'Something else',
};
export const isBottom = (kind: Kind) => kind === 'joggers' || kind === 'shorts';

export const GENDERS = ['men', 'women', 'unisex', 'kids'] as const;
export type Gender = (typeof GENDERS)[number];
export const GENDER_NAMES: Record<Gender, string> = { men: "Men's", women: "Women's", unisex: 'Unisex', kids: "Kids'" };

export const FITS = ['slim', 'regular', 'relaxed', 'oversized'] as const;
export type Fit = (typeof FITS)[number];

export const NECKS = ['crew', 'v', 'scoop', 'mock', 'polo', 'hood'] as const;
export type Neck = (typeof NECKS)[number];
export const NECK_NAMES: Record<Neck, string> = { crew: 'Crew neck', v: 'V-neck', scoop: 'Scoop neck', mock: 'Mock neck', polo: 'Polo collar', hood: 'Hood' };

export const SLEEVES = ['sleeveless', 'short', 'long'] as const;
export type Sleeve = (typeof SLEEVES)[number];
export const SLEEVE_NAMES: Record<Sleeve, string> = { sleeveless: 'Sleeveless', short: 'Short sleeves', long: 'Long sleeves' };

export const SHOULDERS = ['set-in', 'drop', 'raglan'] as const;
export type Shoulder = (typeof SHOULDERS)[number];
export const SHOULDER_NAMES: Record<Shoulder, string> = { 'set-in': 'Normal shoulder', drop: 'Drop shoulder', raglan: 'Raglan sleeve' };

export const EDGES = ['hemmed', 'rib'] as const;
export type Edge = (typeof EDGES)[number];

export const OPENINGS = ['none', 'full-zip', 'half-zip', 'buttons'] as const;
export type Opening = (typeof OPENINGS)[number];
export const OPENING_NAMES: Record<Opening, string> = { none: 'No opening', 'full-zip': 'Full zip', 'half-zip': 'Half zip', buttons: 'Button placket' };

export const POCKETS = ['none', 'kangaroo', 'chest', 'side'] as const;
export type Pocket = (typeof POCKETS)[number];
export const POCKET_NAMES: Record<Pocket, string> = { none: 'No pocket', kangaroo: 'Kangaroo pocket', chest: 'Chest pocket', side: 'Side pockets' };

export interface Features {
  neck: Neck;
  sleeve: Sleeve;
  shoulder: Shoulder;
  cuff: Edge; // sleeve ends on tops, leg ends on bottoms
  hem: Edge;
  opening: Opening;
  pocket: Pocket;
  drawcord: boolean;
}

// The points of measure the drawing understands.
export const DIM_KEYS = [
  'chest', 'length', 'shoulder', 'sleeve', 'sleeveOpening', 'cuffWidth', 'cuffHeight', 'armhole', 'hem', 'hemRib',
  'neckWidth', 'neckRib', 'neckDrop', 'hoodHeight', 'hoodWidth', 'collar', 'placket',
  'waist', 'hip', 'thigh', 'legOpening', 'inseam', 'outseam', 'frontRise', 'backRise', 'waistband',
] as const;
export type DimKey = (typeof DIM_KEYS)[number];
export type Dims = Record<DimKey, number>;

export interface MeasureRow {
  id: string;
  key: DimKey | ''; // '' for a point the person added themselves
  label: string;
  base: number | null; // the base size, in cm
  grade: number | null; // step per size, in cm
  tol: number | null; // plus or minus, in cm
  edited?: boolean; // the person changed it, so a new standard chart must not overwrite it
}

export interface MaterialRow { id: string; part: string; description: string; colour: string; size: string; placement: string; note: string }

export interface ColourRow { id: string; name: string; hex: string; pantone: string; qty: Record<string, number> }

export const PLACEMENTS = [
  'front-centre', 'left-chest', 'right-chest', 'front-hem', 'back-centre', 'back-neck',
  'left-sleeve', 'right-sleeve', 'hood', 'left-leg', 'right-leg', 'other',
] as const;
export type Placement = (typeof PLACEMENTS)[number];
export const PLACEMENT_NAMES: Record<Placement, string> = {
  'front-centre': 'Front, centre',
  'left-chest': 'Left chest',
  'right-chest': 'Right chest',
  'front-hem': 'Front, near the hem',
  'back-centre': 'Back, centre',
  'back-neck': 'Back, below the collar',
  'left-sleeve': 'Left sleeve',
  'right-sleeve': 'Right sleeve',
  hood: 'Hood',
  'left-leg': 'Left leg',
  'right-leg': 'Right leg',
  other: 'Somewhere else',
};

export const METHODS = ['Screen print', 'Embroidery', 'Digital print', 'Heat transfer', 'Woven patch', 'Applique', 'Not sure'] as const;
export type Method = (typeof METHODS)[number];

export interface ArtworkRow {
  id: string;
  placement: Placement;
  description: string;
  method: Method;
  width: number | null; // cm
  height: number | null; // cm
  position: string;
  colours: string;
  file: string;
}

export interface NoteRow { id: string; text: string }
export interface LabelRow { id: string; item: string; instruction: string }
export interface CheckRow { id: string; text: string; done: boolean }

export type Unit = 'cm' | 'in';
export type Fibre = 'cotton' | 'synthetic';

export interface CostInput {
  to: string; // 'us', 'uk', 'ca', 'au' or the name of an EU country
  product: string; // 'auto' follows the garment; otherwise a key in the duty table, or '' for none
  qty: number | null; // null follows the size breakdown
  price: number | null;
  freight: number | null;
  mode: 'sea' | 'air';
  origin: boolean;
  sell: number | null;
}

export interface TechPack {
  v: 1;
  source: 'photo' | 'blank' | 'example';
  style: {
    name: string;
    number: string;
    brand: string;
    version: string;
    garment: string;
    description: string;
    destination: string;
    neededBy: string;
    contact: string;
  };
  kind: Kind;
  gender: Gender;
  fit: Fit;
  features: Features;
  fabric: { name: string; composition: string; gsm: number | null; fibre: Fibre; lined: boolean; note: string };
  unit: Unit;
  sizes: string[];
  baseSize: string;
  measures: MeasureRow[];
  materials: MaterialRow[];
  colours: ColourRow[];
  artwork: ArtworkRow[];
  construction: NoteRow[];
  labels: LabelRow[];
  checks: CheckRow[];
  cost: CostInput;
}

let counter = 0;
/** A short id that is unique within this browser tab or server process. */
export const uid = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
