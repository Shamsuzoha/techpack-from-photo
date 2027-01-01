import { describe, expect, it } from 'vitest';
import { DESTINATIONS, destinationName, dutyClass, knownDestination, landed, money, niceDate, usRate } from '@/lib/landed';
import { bundledRates } from '@/lib/rates';

const rates = bundledRates();
const order = { product: 'cotton-hoodie', qty: 100, price: 10, freight: 200, mode: 'sea' as const, origin: true };

describe('landed cost', () => {
  it('adds the extra charge to the normal US rate', () => {
    expect(usRate(rates, 'cotton-hoodie')).toBe(rates.products['cotton-hoodie'].us + rates.us.extra);
  });

  it('works out a US order by sea: duty on the goods, the processing fee at its minimum, the harbour fee', () => {
    const r = landed(rates, { ...order, to: 'us', qty: 150, price: 9.5, freight: 450 });
    const rate = usRate(rates, 'cotton-hoodie');
    expect(r.goods).toBe(1425);
    expect(r.rate).toBe(rate);
    expect(r.duty).toBeCloseTo((1425 * rate) / 100, 6);
    expect(r.fees).toBeCloseTo(rates.us.mpfMin + (1425 * rates.us.hmf) / 100, 6);
    expect(r.tax).toBe(0);
    expect(r.total).toBeCloseTo(1425 + 450 + r.duty + r.fees, 6);
    expect(r.each).toBeCloseTo(r.total / 150, 6);
  });

  it('leaves the harbour fee out by air, and caps the processing fee on a large order', () => {
    const air = landed(rates, { ...order, to: 'us', mode: 'air' });
    expect(air.fees).toBeCloseTo(rates.us.mpfMin, 6);
    const large = landed(rates, { ...order, to: 'us', qty: 100000, price: 10, mode: 'air' });
    expect(large.fees).toBeCloseTo(rates.us.mpfMax, 6);
  });

  it('charges no UK duty with proof of origin, and VAT on goods plus freight', () => {
    const r = landed(rates, { ...order, to: 'uk' });
    expect(r.rate).toBe(rates.uk.preference);
    expect(r.duty).toBe(0);
    expect(r.taxName).toBe('VAT');
    expect(r.tax).toBeCloseTo((1200 * rates.uk.vat) / 100, 6);
    expect(r.total).toBe(1200);
    expect(r.each).toBe(12);
  });

  it('charges the normal UK rate on goods plus freight without proof of origin', () => {
    const r = landed(rates, { ...order, to: 'uk', origin: false });
    const duty = (1200 * rates.uk.normal) / 100;
    expect(r.duty).toBeCloseTo(duty, 6);
    expect(r.tax).toBeCloseTo(((1200 + duty) * rates.uk.vat) / 100, 6);
    expect(r.total).toBeCloseTo(1200 + duty, 6);
  });

  it('leaves freight out of Canadian duty and GST', () => {
    const r = landed(rates, { ...order, to: 'ca', origin: false });
    const duty = (1000 * rates.ca.normal) / 100;
    expect(r.duty).toBeCloseTo(duty, 6);
    expect(r.taxName).toBe('GST');
    expect(r.tax).toBeCloseTo(((1000 + duty) * rates.ca.gst) / 100, 6);
    expect(r.total).toBeCloseTo(1200 + duty, 6);
  });

  it('leaves freight out of Australian duty but not out of GST', () => {
    const r = landed(rates, { ...order, to: 'au', origin: false });
    const duty = (1000 * rates.au.normal) / 100;
    expect(r.duty).toBeCloseTo(duty, 6);
    expect(r.tax).toBeCloseTo(((1000 + duty + 200) * rates.au.gst) / 100, 6);
  });

  it('uses each EU country’s own VAT', () => {
    const germany = landed(rates, { ...order, to: 'Germany' });
    const hungary = landed(rates, { ...order, to: 'Hungary' });
    expect(germany.taxRate).toBe(rates.eu.vat.Germany);
    expect(hungary.taxRate).toBe(rates.eu.vat.Hungary);
    expect(germany.duty).toBe(0);
    expect(germany.tax).toBeCloseTo((1200 * rates.eu.vat.Germany) / 100, 6);
  });

  it('never counts sales tax in the landed cost', () => {
    for (const to of ['uk', 'ca', 'au', 'France']) {
      const r = landed(rates, { ...order, to, origin: false });
      expect(r.tax).toBeGreaterThan(0);
      expect(r.total).toBeCloseTo(r.goods + r.freight + r.duty + r.fees, 6);
    }
  });
});

describe('duty class', () => {
  it('matches only the garments the rates table names', () => {
    expect(dutyClass(rates, 'tee', 'cotton', 'men')).toBe('cotton-tee');
    expect(dutyClass(rates, 'tank', 'synthetic', 'women')).toBe('synthetic-tee');
    expect(dutyClass(rates, 'longsleeve', 'cotton', 'kids')).toBe('cotton-tee');
    expect(dutyClass(rates, 'zip-hoodie', 'synthetic', 'kids')).toBe('synthetic-hoodie');
    expect(dutyClass(rates, 'sweatshirt', 'cotton', 'unisex')).toBe('cotton-hoodie');
    expect(dutyClass(rates, 'polo', 'cotton', 'men')).toBe('cotton-polo');
  });

  it('gives no class rather than a wrong one', () => {
    expect(dutyClass(rates, 'polo', 'cotton', 'women')).toBe('');
    expect(dutyClass(rates, 'polo', 'synthetic', 'men')).toBe('');
    expect(dutyClass(rates, 'joggers', 'cotton', 'men')).toBe('');
    expect(dutyClass(rates, 'shorts', 'cotton', 'men')).toBe('');
    expect(dutyClass(rates, 'other', 'cotton', 'men')).toBe('');
  });

  it('copes with a rates file that has lost a product', () => {
    const fewer = { ...rates, products: { 'cotton-tee': rates.products['cotton-tee'] } };
    expect(dutyClass(fewer, 'hoodie', 'cotton', 'men')).toBe('');
  });
});

describe('places and formatting', () => {
  it('knows the four countries and every EU member in the rates', () => {
    for (const [key, name] of DESTINATIONS) {
      expect(knownDestination(rates, key)).toBe(true);
      expect(destinationName(rates, key)).toBe(name);
    }
    expect(knownDestination(rates, 'Germany')).toBe(true);
    expect(destinationName(rates, 'Germany')).toBe('Germany');
    expect(knownDestination(rates, 'Mars')).toBe(false);
    expect(destinationName(rates, 'Mars')).toBe('');
  });

  it('writes money and dates the way the page shows them', () => {
    expect(money(1234.5)).toBe('$1,234.50');
    expect(money(0)).toBe('$0.00');
    expect(niceDate('2027-01-01')).toBe('1 January 2027');
  });
});
