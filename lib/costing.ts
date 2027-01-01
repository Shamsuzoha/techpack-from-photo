// The landed cost of a tech pack, from what has been filled in so far.
import { totalPieces } from './build';
import type { Landed, Rates } from './landed';
import { dutyClass, knownDestination, landed, usRate } from './landed';
import type { TechPack } from './types';

export interface Costing {
  to: string; // where it ships, always a place the rates cover
  auto: string; // the duty class the garment falls under by itself, or ''
  product: string; // the duty class in use, or '' when there is none we have checked
  pieces: number | null;
  rate: number | null; // import duty in percent, when it is known
  result: Landed | null; // the sums, once there are pieces and a price
}

export function costing(pack: TechPack, rates: Rates): Costing {
  const c = pack.cost;
  const to = knownDestination(rates, c.to) ? c.to : 'us';
  const auto = dutyClass(rates, pack.kind, pack.fabric.fibre, pack.gender);
  const product = c.product === 'auto' ? auto : c.product in rates.products ? c.product : '';
  const total = totalPieces(pack);
  const pieces = c.qty && c.qty >= 1 ? Math.floor(c.qty) : total >= 1 ? total : null;
  let rate: number | null = null;
  if (product) {
    if (to === 'us') rate = usRate(rates, product);
    else {
      const country = to in rates.eu.vat ? rates.eu : rates[to as 'uk' | 'ca' | 'au'];
      rate = c.origin ? country.preference : country.normal;
    }
  }
  const ready = Boolean(product) && pieces !== null && c.price !== null && c.price > 0;
  const result = ready ? landed(rates, { to, product, qty: pieces!, price: c.price!, freight: Math.max(c.freight ?? 0, 0), mode: c.mode, origin: c.origin }) : null;
  return { to, auto, product, pieces, rate, result };
}
