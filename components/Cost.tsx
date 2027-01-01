'use client';
import { totalPieces } from '@/lib/build';
import { costing } from '@/lib/costing';
import type { Rates } from '@/lib/landed';
import { DESTINATIONS, destinationName, money, niceDate } from '@/lib/landed';
import { CB, cb } from '@/lib/site';
import type { CostInput, TechPack } from '@/lib/types';
import type { Update } from './Editor';
import { Section } from './Editor';
import { Field, NumberInput } from './Fields';

/** What the order costs once it has arrived: the same sums and rates as the landed cost calculator on clothingbangladesh.com. */
export function Cost({ pack, rates, update, quoteLinks }: { pack: TechPack; rates: Rates; update: Update; quoteLinks: boolean }) {
  const c = pack.cost;
  const cost = costing(pack, rates);
  const set = <K extends keyof CostInput>(key: K, value: CostInput[K]) => update((p) => ({ ...p, cost: { ...p.cost, [key]: value } }));
  const counted = totalPieces(pack);
  const r = cost.result;
  const place = destinationName(rates, cost.to);
  const product = cost.product ? rates.products[cost.product] : null;

  return (
    <Section id="cost" n={11} title="Landed cost" intro={<>What the order costs by the time it reaches you: price, freight, import duty and customs fees. The price has to come from a factory’s quote: we don’t guess one.</>}>
      <div className="calc">
        <div className="form">
          <Field label="Where is it going?" full>
            {(id) => (
              <select id={id} value={cost.to} onChange={(e) => set('to', e.target.value)}>
                {DESTINATIONS.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                <optgroup label="European Union">{Object.keys(rates.eu.vat).map((name) => <option key={name} value={name}>{name}</option>)}</optgroup>
              </select>
            )}
          </Field>
          <Field label="Duty class" full help={cost.product ? 'Follows the garment and the fabric above. Change it if your broker says otherwise.' : 'We have checked rates for T-shirts, hoodies, sweatshirts and men’s cotton polo shirts. For anything else, ask a customs broker for the code and the rate.'}>
            {(id) => (
              <select id={id} value={c.product === 'auto' || !(c.product in rates.products) ? 'auto' : c.product} onChange={(e) => set('product', e.target.value)}>
                <option value="auto">{cost.auto ? `Match the garment: ${rates.products[cost.auto].name}` : 'Match the garment: no checked rate for this one'}</option>
                {Object.entries(rates.products).map(([key, p]) => <option key={key} value={key}>{p.name}</option>)}
              </select>
            )}
          </Field>
          <Field label="Pieces" help={c.qty === null ? (counted ? 'From the quantities above. Type here to try another number.' : 'Or fill in the quantities above') : counted ? <button type="button" className="link" onClick={() => set('qty', null)}>Use the {counted} from the quantities above</button> : undefined}>
            {(id) => <NumberInput id={id} whole value={c.qty ?? (counted || null)} onChange={(n) => set('qty', n === null || n < 1 ? null : Math.min(n, 10_000_000))} />}
          </Field>
          <Field label="Price per piece, US$" help="From a quote, before freight (often written FOB)">
            {(id) => <NumberInput id={id} value={c.price} onChange={(n) => set('price', n === null ? null : Math.min(n, 100_000))} />}
          </Field>
          <Field label="Freight and insurance, US$" help="For the whole order. Leave empty if the quote includes it.">
            {(id) => <NumberInput id={id} value={c.freight} onChange={(n) => set('freight', n === null ? null : Math.min(n, 10_000_000))} />}
          </Field>
          <Field label="Selling price, US$" optional help="Before sales tax or VAT">
            {(id) => <NumberInput id={id} value={c.sell} onChange={(n) => set('sell', n === null ? null : Math.min(n, 100_000))} />}
          </Field>
          <fieldset className="full">
            <legend>How does it ship?</legend>
            <label className="choice"><input type="radio" name="mode" checked={c.mode === 'sea'} onChange={() => set('mode', 'sea')} />By sea</label>
            <label className="choice"><input type="radio" name="mode" checked={c.mode === 'air'} onChange={() => set('mode', 'air')} />By air</label>
          </fieldset>
          {cost.to !== 'us' ? (
            <div className="full"><label className="choice"><input type="checkbox" checked={c.origin} onChange={(e) => set('origin', e.target.checked)} /><span>I’ll have valid proof that it was made in Bangladesh. Without it you pay the normal duty rate.</span></label></div>
          ) : null}
        </div>

        <div className="slip paper" aria-live="polite">
          <h3 className="slip-title">Your estimate</h3>
          {r ? (
            <dl>
              <div><dt>Goods, {cost.pieces!.toLocaleString('en-US')} pieces</dt><dd>{money(r.goods)}</dd></div>
              <div><dt>Freight and insurance</dt><dd>{money(r.freight)}</dd></div>
              <div><dt>Import duty, {r.rate}%</dt><dd>{money(r.duty)}</dd></div>
              {r.fees ? <div><dt>US customs fees</dt><dd>{money(r.fees)}</dd></div> : null}
              <div><dt>Landed cost</dt><dd>{money(r.total)}</dd></div>
              <div className="sum"><dt>Per piece</dt><dd>{money(r.each)}</dd></div>
              {r.tax ? <div><dt>{r.taxName} to pay at the border, {r.taxRate}%</dt><dd>{money(r.tax)}</dd></div> : null}
              {c.sell && c.sell > 0 ? <div><dt>Margin at {money(c.sell)}</dt><dd>{money(c.sell - r.each)} ({Math.round(((c.sell - r.each) / c.sell) * 100)}%)</dd></div> : null}
            </dl>
          ) : (
            <dl>
              {cost.rate !== null ? <div className="sum"><dt>Import duty into {place === 'United States' || place === 'United Kingdom' ? `the ${place}` : place}{cost.to === 'us' ? '' : c.origin ? ', with proof of origin' : ', without proof of origin'}</dt><dd>{cost.rate}%</dd></div> : null}
              {product ? <div><dt>Customs code</dt><dd>HS {product.hs}</dd></div> : null}
            </dl>
          )}
          <p className="small">
            {r
              ? <>{r.tax ? `Businesses registered for ${r.taxName} can normally reclaim it, so it isn’t in the landed cost. ` : ''}{c.freight === null ? 'No freight is added yet. ' : ''}</>
              : cost.product
                ? <>Add {cost.pieces ? '' : 'the number of pieces and '}a price per piece to see the full sum. </>
                : <>There is no estimate for this garment yet: we only show duty rates we have checked. </>}
            An estimate using rates checked on {niceDate(rates.checked)}. Your customs broker confirms the final figures.
          </p>
          <p className="small"><a href={cb('/landed-cost-calculator/')}>How it’s worked out</a> · <a href={cb('/guides/clothing-manufacturing-cost-bangladesh/')}>What clothing costs to make</a>{quoteLinks ? <> · <a href={cb('/contact/')}>Ask {CB.name} for a price</a></> : null}</p>
        </div>
      </div>
    </Section>
  );
}
