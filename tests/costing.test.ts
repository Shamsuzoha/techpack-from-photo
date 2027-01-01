import { describe, expect, it } from 'vitest';
import { blankPack, examplePack } from '@/lib/build';
import { costing } from '@/lib/costing';
import { usRate } from '@/lib/landed';
import { bundledRates } from '@/lib/rates';

const rates = bundledRates();
const day = new Date('2027-01-02T10:00:00Z');

describe('the cost of a tech pack', () => {
  it('shows the duty rate before there is a price, and no sums', () => {
    const c = costing(blankPack('hoodie', day), rates);
    expect(c).toMatchObject({ to: 'us', auto: 'cotton-hoodie', product: 'cotton-hoodie', pieces: null, result: null });
    expect(c.rate).toBe(usRate(rates, 'cotton-hoodie'));
  });

  it('works out the sums once there are pieces and a price', () => {
    const pack = examplePack(day);
    pack.cost = { ...pack.cost, to: 'us', price: 9.5, freight: 450 };
    const c = costing(pack, rates);
    expect(c.pieces).toBe(75);
    expect(c.result!.goods).toBe(712.5);
    expect(c.result!.total).toBeGreaterThan(712.5 + 450);
  });

  it('lets a typed quantity override the size breakdown', () => {
    const pack = examplePack(day);
    pack.cost = { ...pack.cost, qty: 300.7, price: 8 };
    expect(costing(pack, rates).pieces).toBe(300);
    pack.cost.qty = 0;
    expect(costing(pack, rates).pieces).toBe(75);
  });

  it('follows the fabric: a polyester hoodie is a different class', () => {
    const pack = blankPack('hoodie', day);
    pack.fabric.fibre = 'synthetic';
    expect(costing(pack, rates).product).toBe('synthetic-hoodie');
  });

  it('gives no estimate for a garment without a checked duty rate', () => {
    const pack = blankPack('joggers', day);
    pack.cost = { ...pack.cost, qty: 100, price: 9 };
    expect(costing(pack, rates)).toMatchObject({ auto: '', product: '', rate: null, result: null });
  });

  it('accepts a class the person picked, and ignores one that does not exist', () => {
    const pack = blankPack('joggers', day);
    pack.cost = { ...pack.cost, product: 'cotton-tee', qty: 100, price: 9 };
    expect(costing(pack, rates).product).toBe('cotton-tee');
    expect(costing(pack, rates).result).not.toBeNull();
    pack.cost.product = 'made-up';
    expect(costing(pack, rates).product).toBe('');
  });

  it('uses the preference rate only with proof of origin', () => {
    const pack = blankPack('tee', day);
    pack.cost = { ...pack.cost, to: 'Germany' };
    expect(costing(pack, rates).rate).toBe(rates.eu.preference);
    pack.cost.origin = false;
    expect(costing(pack, rates).rate).toBe(rates.eu.normal);
  });

  it('falls back to the United States for a place it does not know, and never takes a negative freight', () => {
    const pack = blankPack('tee', day);
    pack.cost = { ...pack.cost, to: 'Atlantis', qty: 100, price: 5, freight: -50 };
    const c = costing(pack, rates);
    expect(c.to).toBe('us');
    expect(c.result!.freight).toBe(0);
  });
});
