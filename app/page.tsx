import Link from 'next/link';
import type { ReactNode } from 'react';
import { Tool } from '@/components/Tool';
import { niceDate } from '@/lib/landed';
import { loadRates } from '@/lib/rates';
import { CB, QUOTE_LINKS, SITE_NAME, SITE_URL, aiEnabled, cb } from '@/lib/site';

// The page is built ahead of time and rebuilt once a day, which is when the duty rates are read again.
export const revalidate = 86400;

interface Question { q: string; a: string; more?: ReactNode }

export default async function Page() {
  const rates = await loadRates();
  const checked = niceDate(rates.checked);

  const questions: Question[] = [
    {
      q: 'What is a tech pack?',
      a: 'The document that tells a factory exactly what to make: a drawing of the garment, the materials, the measurements for every size, the artwork, and how each piece is labelled and packed. A factory quotes from it and checks its samples against it.',
      more: <a href={cb('/guides/tech-pack-template/')}>How to fill one in, step by step</a>,
    },
    {
      q: 'How far can I trust what it reads from the photo?',
      a: 'Treat it as a first draft. An AI model reads the photo and it can be wrong, so every line can be changed and the doubtful ones are collected in a “to confirm” list. Measurements are never taken from the photo, because a photo has no scale: you get a standard size chart to correct against a real garment.',
    },
    {
      q: 'Is my photo kept?',
      a: 'No. It is made smaller in your browser, sent once to be read, and not saved by us. The AI provider may keep it for up to 30 days and does not use it to train its models. The tech pack itself is saved only in your own browser.',
      more: <Link href="/privacy">How photos are handled</Link>,
    },
    {
      q: 'What does it cost?',
      a: 'Nothing, and there is no sign-up. Reading photos costs us money, so there is a limit on how many one person can send in a day, and a shared daily allowance that can run out. Building a tech pack by hand has no limit.',
    },
    {
      q: 'Which garments does it know?',
      a: 'T-shirts, long-sleeve T-shirts, polo shirts, sweatshirts, hoodies, zip hoodies, tank tops, joggers and shorts get a drawing and a standard size chart. Anything else still gets the rest of the tech pack, with the measurements left for you to fill in.',
    },
    {
      q: 'Can I use a photo of another brand’s product?',
      a: 'As a reference for what you like, yes. Not as something to copy: logos, brand names and artwork belong to their owners, and a factory should not make them without permission. The reader leaves them out and reminds you to use your own artwork.',
    },
    {
      q: 'Where do the duty rates come from?',
      a: `From the landed cost calculator on clothingbangladesh.com, where each rate is listed with its source. They were last checked on ${checked} and cover T-shirts, hoodies, sweatshirts and men’s cotton polo shirts made in Bangladesh and shipped to the United States, the United Kingdom, the European Union, Canada or Australia.`,
      more: <a href={cb('/guides/import-duty-clothing-from-bangladesh/')}>The rates and their sources</a>,
    },
    {
      q: 'What can I open the download with?',
      a: 'The spreadsheet is a standard .xlsx file, the format used by Excel, Google Sheets, Numbers and LibreOffice. The PDF comes from your browser’s own print window.',
    },
  ];

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: SITE_NAME,
      url: SITE_URL,
      description: 'Turns a photo of a garment into a first-draft tech pack: drawing, size chart, materials list and a landed cost estimate.',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher: { '@type': 'Organization', name: CB.name, url: CB.url },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: questions.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <Tool rates={rates} ai={aiEnabled()} quoteLinks={QUOTE_LINKS}>
        <section className="band split" id="how">
          <div className="wrap">
            <div className="head">
              <h2>How it works</h2>
              <p>About a minute from photo to first draft. The checking is the part that takes care.</p>
            </div>
            <ol className="steps">
              <li><strong>Add a photo</strong><p>A front view of one garment. It is made smaller in your browser and read once by an AI model, Anthropic’s Claude.</p></li>
              <li><strong>Get a first draft</strong><p>The garment and its details, fabric, colours, prints and trims, with a front and back drawing and a standard size chart.</p></li>
              <li><strong>Correct it</strong><p>Change any line. The drawing, the size chart and the cost estimate follow along, and the draft saves in your browser.</p></li>
              <li><strong>Download it</strong><p>As a spreadsheet to send to factories, with a size chart that works itself out, or as a PDF.</p></li>
            </ol>
          </div>
        </section>

        <section className="band split" id="inside">
          <div className="wrap">
            <div className="head">
              <h2>What’s in the tech pack</h2>
              <p>The same sheets as the <a href={cb('/guides/tech-pack-template/')}>free tech pack template</a> from {CB.name}, filled in for your garment.</p>
            </div>
            <dl className="spec">
              <div><dt>Style</dt><dd>Name, garment, fabric, fit and the quantity of each colour in each size.</dd></div>
              <div><dt>Drawing</dt><dd>Front and back, drawn to your measurements, with lettered measurement lines and numbered artwork positions.</dd></div>
              <div><dt>Materials</dt><dd>Main fabric, rib, trims, thread, labels and the bag: everything that ends up on the garment.</dd></div>
              <div><dt>Measurements</dt><dd>Every point of measure for every size, in centimetres or inches, with the step between sizes and a tolerance.</dd></div>
              <div><dt>Artwork</dt><dd>Each print or embroidery: where it goes, how big, which method and which colours.</dd></div>
              <div><dt>Sewing, labels, packing</dt><dd>How it is put together, what the labels say and how each piece is folded, bagged and boxed.</dd></div>
              <div><dt>Sample check</dt><dd>Type what you measure on a sample and each point is marked pass or fail against your tolerance.</dd></div>
              <div><dt>Landed cost</dt><dd>Price, freight, import duty and customs fees for the United States, United Kingdom, European Union, Canada or Australia.</dd></div>
            </dl>
          </div>
        </section>

        <section className="band" id="limits">
          <div className="wrap">
            <div className="head">
              <h2>What a photo can and can’t tell</h2>
              <p>Knowing the limits is what makes the draft useful instead of misleading.</p>
            </div>
            <div className="cols">
              <div>
                <h3>Read from the photo</h3>
                <ul className="ticks" style={{ marginTop: '1rem' }}>
                  <li>The kind of garment and its cut: neck, sleeves, cuffs, hem, pockets, openings</li>
                  <li>How loosely it fits</li>
                  <li>Colours, as a name and an on-screen shade</li>
                  <li>Prints, embroidery and patches, with a rough size and position</li>
                  <li>Trims and stitching you can see</li>
                </ul>
              </div>
              <div>
                <h3>Left for you to confirm</h3>
                <ul className="ticks" style={{ marginTop: '1rem' }}>
                  <li>Measurements. You get a standard size chart, not numbers from the photo</li>
                  <li>Fabric weight and fibre. The draft is a guess from how the fabric hangs</li>
                  <li>Exact colours. Pick those from a Pantone book or a swatch</li>
                  <li>The back and the inside, unless your photo shows them</li>
                  <li>Your own artwork, in place of anyone else’s logo</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="band split" id="questions">
          <div className="wrap">
            <h2>Questions</h2>
            <div>
              {questions.map(({ q, a, more }) => (
                <details className="faq" key={q}>
                  <summary>{q}</summary>
                  <p>{a}{more ? <> {more}</> : null}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {QUOTE_LINKS ? (
          <section className="cta">
            <div className="wrap">
              <div><h2>Find out what yours would cost</h2><p>Send a sketch, a tech pack or a garment you like, with a rough quantity. The quote is free.</p></div>
              <div className="acts"><a className="btn" href={cb('/contact/')}>Get a quote</a><a className="btn ghost" href={CB.whatsapp} rel="noopener">Ask on WhatsApp</a></div>
            </div>
          </section>
        ) : null}
      </Tool>
    </>
  );
}
