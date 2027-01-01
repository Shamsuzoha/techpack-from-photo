// The reading behind "see an example", and behind local testing without AI.
import type { Analysis } from './analysis';

export const EXAMPLE_ANALYSIS: Analysis = {
  is_garment: true,
  problem: '',
  kind: 'hoodie',
  garment_name: 'Pullover hoodie with kangaroo pocket',
  style_name: 'Heavy fleece hoodie',
  description: 'A heavyweight pullover hoodie in brushed fleece with a double-layer hood, a kangaroo pocket and rib cuffs and hem. One large print on the chest and a small woven label at the hem.',
  gender: 'unisex',
  fit: 'relaxed',
  features: { neck: 'hood', sleeve: 'long', shoulder: 'drop', cuff: 'rib', hem: 'rib', opening: 'none', pocket: 'kangaroo', drawcord: true },
  fabric: { name: 'Brushed fleece', composition: '80% cotton, 20% polyester', weight_gsm: 320, mostly: 'cotton', lined_hood: true },
  colours: [{ name: 'Washed black', hex: '#24221f', where: 'Body, sleeves and hood' }],
  artwork: [
    { placement: 'front-centre', description: 'Block-letter wordmark', method: 'Screen print', width_cm: 28, height_cm: 9, colours: 'Bone', position: 'Centred, about 9 cm below the neck seam' },
    { placement: 'front-hem', description: 'Small folded brand label', method: 'Woven patch', width_cm: 3, height_cm: 2, colours: 'Bone on black', position: "Wearer's left side seam, 8 cm above the hem rib" },
  ],
  trims: [
    { part: 'Rib', description: '2x2 rib with elastane, for cuffs and hem', colour: 'Match body', size: '6.5 cm high', placement: 'Cuffs and hem' },
    { part: 'Drawcord', description: 'Flat woven cotton cord with metal tips', colour: 'Bone', size: '1 cm wide', placement: 'Hood' },
    { part: 'Eyelets', description: 'Metal eyelets', colour: 'Matt silver', size: '', placement: 'Hood, one each side' },
  ],
  construction: [
    'Dropped shoulder seam with twin-needle topstitch',
    'Kangaroo pocket bartacked at the four corners of the openings',
    'Hood made from two layers of the body fabric',
    'Cuffs and hem rib attached with a coverstitch',
  ],
  checks: [
    'The hood looks double-layered. Confirm whether it should be lined with the body fabric or with jersey.',
    'The back is not in the photo. Add any back print or label yourself.',
  ],
};
