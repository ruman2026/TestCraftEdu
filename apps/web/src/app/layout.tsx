import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import localFont from 'next/font/local';
import { bn } from '@/i18n/bn';
import './globals.css';

// DESIGN_SYSTEM §2.5.1 Option C: Hind Siliguri 400 (Bengali) + Inter variable (Latin), self-hosted.
// `unicode-range` keeps each file to the glyphs it covers, so a page downloads only what it renders.
const hind = localFont({
  src: [{ path: '../fonts/HindSiliguri-400-bengali.woff2', weight: '400', style: 'normal' }],
  variable: '--font-hind',
  display: 'swap',
  preload: true, // the Bengali 400 file is the only preloaded font
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0,U+1CD2,U+1CD5-1CD6,U+1CD8,U+1CE1,U+1CEA,U+1CED,U+1CF2,U+1CF5-1CF7,U+200C-200D,U+20B9,U+25CC,U+A8F1,U+11DF0-11DF1',
    },
  ],
});
const inter = localFont({
  src: [{ path: '../fonts/Inter-var-latin.woff2', weight: '400 700', style: 'normal' }],
  variable: '--font-inter',
  display: 'swap',
  preload: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
    },
  ],
});

/**
 * Public origin for canonical and OpenGraph URLs (PRD K.7). Read leniently, not through getEnv(): the image build has
 * no environment, and ISR regeneration at runtime picks up the real value.
 */
function siteOrigin(): URL | undefined {
  try {
    return new URL(process.env.BETTER_AUTH_URL ?? '');
  } catch {
    return undefined;
  }
}

export const metadata: Metadata = { title: bn.app.name, metadataBase: siteOrigin() };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" className={`${hind.variable} ${inter.variable}`}>
      <body>{children}</body>
    </html>
  );
}
