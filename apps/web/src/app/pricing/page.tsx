import type { Metadata } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { notFound } from 'next/navigation';
import { PricingPageView } from '@/components/student/pricing-page-view';
import type { PricingDTO } from '@/dto/plans/pricing';
import { getDict } from '@/i18n';
import { getPrisma } from '@/lib/db';
import { loadPricing } from '@/lib/plans/pricing';

// PUB-14 `/pricing` (PRD I.1, I.2, K.7: indexed, full content in HTML). No dynamic segment, so Next prerenders it at image
// build, where there is no database: the build renders no plans, and the short window replaces that copy within seconds
// of the first visit after a deploy (same as /hsc). Plans, prices and limits are public data; nothing here depends on
// who is looking, and no answer, explanation or question content is on the page.
export const revalidate = 30;

const t = getDict('bn');
const title = `${t.student.plans.pricing.title} · ${t.app.name}`;
const description = t.student.plans.pricing.description;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/pricing' },
  openGraph: {
    title,
    description,
    url: '/pricing',
    type: 'website',
    locale: 'bn_BD',
    siteName: t.app.name,
  },
  twitter: { card: 'summary', title, description },
};

async function plans(): Promise<PricingDTO | null> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return { plans: [] };
  return loadPricing(getPrisma());
}

export default async function PricingPage() {
  const data = await plans();
  if (!data) notFound();
  return <PricingPageView data={data} />;
}
