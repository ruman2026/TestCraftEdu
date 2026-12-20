import type { ReactNode } from 'react';
import { bn } from '@/i18n/bn';

export const metadata = { title: bn.app.name };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn">
      <body>{children}</body>
    </html>
  );
}
