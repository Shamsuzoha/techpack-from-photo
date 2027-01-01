// The three typefaces of clothingbangladesh.com, served from this site.
import localFont from 'next/font/local';

export const head = localFont({
  src: [
    { path: './fonts/big-shoulders-v4-latin-700.woff2', weight: '700', style: 'normal' },
    { path: './fonts/big-shoulders-v4-latin-800.woff2', weight: '800', style: 'normal' },
  ],
  variable: '--font-head',
  display: 'swap',
  fallback: ['Impact', 'Arial Narrow', 'sans-serif'],
  adjustFontFallback: false,
});

export const body = localFont({
  src: [
    { path: './fonts/ibm-plex-sans-v23-latin-regular.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-sans-v23-latin-600.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-body',
  display: 'swap',
});

export const mono = localFont({
  src: [
    { path: './fonts/ibm-plex-mono-v20-latin-regular.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-mono-v20-latin-500.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-mono',
  display: 'swap',
  adjustFontFallback: false,
});
