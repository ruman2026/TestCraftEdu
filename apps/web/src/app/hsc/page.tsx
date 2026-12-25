import type { Metadata } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { notFound } from 'next/navigation';
import { HscSubjectsPageView } from '@/components/student/hsc-page-views';
import type { HscSubjectListDTO } from '@/dto/public/questions';
import { getDict } from '@/i18n';
import { boardJsonLd, boardMetadata } from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { hscSubjectsHead, loadHscSubjectsPage } from '@/lib/hsc-pages';

// PUB-08 `/hsc` (P2-S1d, PRD C.2, K.7): the HSC subjects with published-question counts. No dynamic segment, so Next
// prerenders it at image build, where there is no database and no runtime environment: the build renders no rows
// and no absolute origin, and the short window (as Home and /board) replaces that copy within seconds of the first
// visit after a deploy.
export const revalidate = 10;

const t = getDict('bn');
const building = () => process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
/** The site origin, or null at image build (getEnv() would throw: the build has no runtime env). */
const origin = () => (building() ? null : getEnv().BETTER_AUTH_URL);

export function generateMetadata(): Metadata {
  return boardMetadata(hscSubjectsHead(t), origin(), t);
}

async function subjects(): Promise<HscSubjectListDTO | null> {
  if (building()) return { items: [] };
  return loadHscSubjectsPage(getPrisma());
}

export default async function HscSubjectsPage() {
  const data = await subjects(); // authorizes (public: guests allowed) before any data access
  if (!data) notFound();
  return <HscSubjectsPageView data={data} jsonLd={boardJsonLd(hscSubjectsHead(t), origin())} />;
}
