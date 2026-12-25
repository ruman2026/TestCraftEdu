import type { Metadata } from 'next';
import { AboutPageView } from '@/components/student/about-page-view';
import { getDict } from '@/i18n';

// PUB-15 `/about` (P2-S1d, PRD K.7: indexed, full content in HTML). No data and no environment, so it builds
// at image build; ISR regenerates it at runtime so the root layout's metadataBase (canonical origin) applies.
export const revalidate = 3600;

const t = getDict('bn');
const title = `${t.about.title} · ${t.app.name}`;

export const metadata: Metadata = {
  title,
  description: t.about.description,
  alternates: { canonical: '/about' },
  openGraph: {
    title,
    description: t.about.description,
    url: '/about',
    type: 'website',
    locale: 'bn_BD',
    siteName: t.app.name,
  },
  twitter: { card: 'summary', title, description: t.about.description },
};

export default function AboutPage() {
  return <AboutPageView />;
}
