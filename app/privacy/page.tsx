import type { Metadata } from 'next';
import Link from 'next/link';
import { CB, QUOTE_LINKS, aiEnabled } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What happens to a photo you add, where your tech pack is saved, and who handles the data. No cookies, no ads, no tracking.',
  alternates: { canonical: '/privacy' },
};

const UPDATED = '2 January 2027';

export default function Privacy() {
  const ai = aiEnabled();
  return (
    <section className="band">
      <div className="wrap stack">
        <h1>Privacy</h1>
        <p className="lede">{ai ? 'The short version: your photo is read once and not kept by us, and your tech pack stays in your own browser.' : 'The short version: your photo and your tech pack stay in your own browser.'}</p>
        <dl className="spec" style={{ marginTop: '2.5rem' }}>
          {ai ? (
            <>
              <div><dt>Your photo</dt><dd>Before it leaves your device, your browser makes a smaller copy and drops the hidden data a camera adds, such as where the photo was taken. That copy is sent to our server, which passes it to an AI model to be read and then forgets it. We do not save photos and we do not look at them.</dd></div>
              <div><dt>Who reads it</dt><dd>Anthropic’s Claude model. The photo travels through Vercel, which hosts this site, to Anthropic. Anthropic’s terms for business use say it does not train its models on this data, and it may keep requests for up to 30 days before deleting them. The model is told to describe the garment only, never a person wearing it. Even so, please use photos that show clothes and not faces.</dd></div>
            </>
          ) : (
            <div><dt>Your photo</dt><dd>It is not uploaded. Your browser makes a smaller copy, drops the hidden data a camera adds, such as where the photo was taken, and shows that copy beside your drawing. It also goes into the spreadsheet and the PDF you make.</dd></div>
          )}
          <div><dt>Your tech pack</dt><dd>Everything you type, and a small copy of your photo, is saved in your own browser so that a reload loses nothing. It is not sent to us. “Start a new tech pack” deletes it, and so does clearing this site’s data in your browser.</dd></div>
          <div><dt>What our server records</dt><dd>{ai ? 'For each photo: that a reading happened, how long it took and whether it worked. Not the photo and not the answer. To stop abuse, the server counts requests per IP address in memory for up to a day. ' : 'Nothing about your photo or your tech pack. '}Vercel, which hosts this site, keeps ordinary request logs, which include IP addresses, as any web host does.</dd></div>
          <div><dt>Cookies and tracking</dt><dd>None. This site sets no cookies and has no ads, analytics or tracking scripts.</dd></div>
          {QUOTE_LINKS ? <div><dt>Links that send something</dt><dd>The WhatsApp and email buttons open your own app with a short summary of your tech pack already typed. Nothing is sent until you press send there.</dd></div> : null}
          <div><dt>Who runs this</dt><dd><a href={CB.url}>{CB.name}</a>. Questions, or anything you want removed: <a href={`mailto:${CB.email}`}>{CB.email}</a>.</dd></div>
        </dl>
        <p className="small">Last updated {UPDATED}. <Link href="/">Back to the tool</Link></p>
      </div>
    </section>
  );
}
