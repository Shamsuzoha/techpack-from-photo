// The short note that goes with a request for a quote.
import { fabricLine } from './build';
import type { TechPack } from './types';

export function quoteMessage(pack: TechPack, pieces: number | null, destination: string): string {
  const colours = pack.colours.map((c) => c.name).filter(Boolean).join(', ');
  const lines = [
    'Hello, I made a tech pack with your photo tool and would like a quote.',
    '',
    `Style: ${[pack.style.name, pack.style.garment].filter(Boolean).join(' - ') || 'not named yet'}`,
    fabricLine(pack.fabric) ? `Fabric: ${fabricLine(pack.fabric)}` : '',
    colours ? `Colours: ${colours}` : '',
    pieces ? `Quantity: ${pieces} pieces` : '',
    pack.artwork.length ? `Prints or embroidery: ${pack.artwork.length}` : '',
    destination ? `Ships to: ${destination}` : '',
    pack.style.neededBy ? `Needed by: ${pack.style.neededBy}` : '',
    '',
    'I can send the tech pack spreadsheet and the artwork.',
  ];
  return lines.filter((line, i) => line !== '' || i === 1 || i === lines.length - 2).join('\n');
}

/** The part of the contact page that matches the garment, where there is one. */
export function contactHash(pack: TechPack): string {
  if (pack.kind === 'tee' || pack.kind === 'longsleeve' || pack.kind === 'tank' || pack.kind === 'polo') return '#t-shirts';
  if (pack.kind === 'hoodie' || pack.kind === 'zip-hoodie' || pack.kind === 'sweatshirt') return '#hoodies';
  return '';
}
