// Landed cost: what an order costs once it has arrived and cleared customs.
// The sums are the same ones as the calculator on clothingbangladesh.com,
// and the rates come from the same file. Money is in US dollars, rates in percent.
import type { Fibre, Gender, Kind } from './types';

export interface Rates {
  checked: string; // the day the rates were last checked, as 2027-01-01
  products: Record<string, { name: string; hs: string; us: number }>;
  us: { extra: number; mpf: number; mpfMin: number; mpfMax: number; hmf: number };
  uk: { normal: number; preference: number; vat: number };
  eu: { normal: number; preference: number; vat: Record<string, number> };
  ca: { normal: number; preference: number; gst: number };
  au: { normal: number; preference: number; gst: number };
}

export interface LandedInput { to: string; product: string; qty: number; price: number; freight: number; mode: 'sea' | 'air'; origin: boolean }
export interface Landed { goods: number; freight: number; rate: number; duty: number; fees: number; tax: number; taxName: 'VAT' | 'GST'; taxRate: number; total: number; each: number }

/** US duty for a product: the normal rate plus the extra charge on every country. */
export const usRate = (rates: Rates, product: string) => +(rates.products[product].us + rates.us.extra).toFixed(1);

export function landed(rates: Rates, { to, product, qty, price, freight, mode, origin }: LandedInput): Landed {
  const goods = qty * price;
  const r: Landed = { goods, freight, rate: 0, duty: 0, fees: 0, tax: 0, taxName: 'VAT', taxRate: 0, total: 0, each: 0 };
  const eu = to in rates.eu.vat;
  if (to === 'us') {
    r.rate = usRate(rates, product);
    r.duty = (goods * r.rate) / 100;
    r.fees = Math.min(Math.max((goods * rates.us.mpf) / 100, rates.us.mpfMin), rates.us.mpfMax) + (mode === 'sea' ? (goods * rates.us.hmf) / 100 : 0);
  } else {
    const c = eu ? rates.eu : rates[to as 'uk' | 'ca' | 'au'];
    r.rate = origin ? c.preference : c.normal;
    // The UK and EU charge duty on price plus freight. Canada and Australia leave freight out.
    r.duty = ((goods + (eu || to === 'uk' ? freight : 0)) * r.rate) / 100;
    r.taxRate = eu ? rates.eu.vat[to] : 'vat' in c ? (c.vat as number) : (c as { gst: number }).gst;
    if ('gst' in c) r.taxName = 'GST';
    r.tax = ((goods + r.duty + (to === 'ca' ? 0 : freight)) * r.taxRate) / 100;
  }
  r.total = goods + freight + r.duty + r.fees;
  r.each = r.total / qty;
  return r;
}

export const DESTINATIONS: [string, string][] = [['us', 'United States'], ['uk', 'United Kingdom'], ['ca', 'Canada'], ['au', 'Australia']];

export function destinationName(rates: Rates, to: string) {
  return DESTINATIONS.find(([key]) => key === to)?.[1] ?? (to in rates.eu.vat ? to : '');
}

/** True when `to` is a place the rates cover. */
export const knownDestination = (rates: Rates, to: string) => DESTINATIONS.some(([key]) => key === to) || to in rates.eu.vat;

/**
 * The line of the duty table a garment falls under, or '' when we have no checked rate for it.
 * Only garments the table names are matched: a wrong duty class would be worse than none.
 */
export function dutyClass(rates: Rates, kind: Kind, fibre: Fibre, gender: Gender): string {
  let key = '';
  if (kind === 'tee' || kind === 'longsleeve' || kind === 'tank') key = `${fibre}-tee`;
  else if (kind === 'hoodie' || kind === 'zip-hoodie' || kind === 'sweatshirt') key = `${fibre}-hoodie`;
  else if (kind === 'polo' && fibre === 'cotton' && (gender === 'men' || gender === 'unisex')) key = 'cotton-polo';
  return key in rates.products ? key : '';
}

export const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export const niceDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
