// Duty and tax rates. clothingbangladesh.com keeps them in one file; we read
// that file once a day so both calculators always agree, and fall back to the
// copy in this project if it cannot be reached or does not look right.
import { z } from 'zod';
import bundled from '@/data/rates.json';
import type { Rates } from './landed';

export const RATES_URL = 'https://raw.githubusercontent.com/Shamsuzoha/clothingBangladesh/main/site/data.json';

const percent = z.number().min(0).max(100);
const country = z.object({ normal: percent, preference: percent });
const RatesSchema = z.object({
  checked: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  products: z.record(z.string(), z.object({ name: z.string().min(1), hs: z.string().min(1), us: percent })),
  us: z.object({ extra: percent, mpf: percent, mpfMin: z.number().min(0), mpfMax: z.number().min(0), hmf: percent }),
  uk: country.extend({ vat: percent }),
  eu: country.extend({ vat: z.record(z.string(), percent) }),
  ca: country.extend({ gst: percent }),
  au: country.extend({ gst: percent }),
});

export const parseRates = (value: unknown): Rates | null => {
  const result = RatesSchema.safeParse(value);
  if (!result.success || !Object.keys(result.data.products).length || !Object.keys(result.data.eu.vat).length) return null;
  return result.data;
};

export const bundledRates = (): Rates => {
  const rates = parseRates(bundled);
  if (!rates) throw new Error('data/rates.json is not a valid rates file');
  return rates;
};

export async function loadRates(): Promise<Rates> {
  const fallback = bundledRates();
  try {
    const response = await fetch(RATES_URL, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return fallback;
    const rates = parseRates(await response.json());
    // Never go back in time: an older file than the bundled one means something is off upstream.
    return rates && rates.checked >= fallback.checked ? rates : fallback;
  } catch {
    return fallback;
  }
}
