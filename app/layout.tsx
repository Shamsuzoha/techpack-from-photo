import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Mark } from '@/components/Mark';
import { CB, REPO_URL, SITE_NAME, SITE_URL, cb } from '@/lib/site';
import { body, head, mono } from './fonts';
import './globals.css';

const description = 'Upload a photo of a garment and get a first-draft tech pack to correct: front and back drawing, size chart, materials list and a landed cost estimate. Free, no sign-up.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Tech pack from a photo: free garment tech pack maker', template: `%s | ${SITE_NAME}` },
  description,
  applicationName: SITE_NAME,
  alternates: { canonical: '/' },
  openGraph: { type: 'website', siteName: SITE_NAME, title: 'Turn a photo of a garment into a tech pack', description, url: '/', locale: 'en_GB' },
  twitter: { card: 'summary_large_image', title: 'Turn a photo of a garment into a tech pack', description },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: '#0c0b09', colorScheme: 'dark', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${head.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <a className="skip" href="#main">Skip to the content</a>
        <header className="top">
          <div className="wrap">
            <Link className="brand" href="/"><Mark /><span>Tech pack <b>from a photo</b></span></Link>
            <nav aria-label="Site">
              <Link href="/#how">How it works</Link>
              <Link href="/#questions">Questions</Link>
              <Link href="/privacy">Privacy</Link>
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="foot">
          <div className="wrap">
            <p>A free tool from <a href={CB.url}>{CB.name}</a>. Duty rates come from its <a href={cb('/landed-cost-calculator/')}>landed cost calculator</a>, and the spreadsheet follows its <a href={cb('/guides/tech-pack-template/')}>tech pack template</a>.</p>
            <ul>
              <li><Link href="/privacy">Privacy</Link></li>
              <li><a href={REPO_URL}>Source code</a></li>
              <li><a href={`mailto:${CB.email}`}>{CB.email}</a></li>
            </ul>
          </div>
        </footer>
      </body>
    </html>
  );
}
