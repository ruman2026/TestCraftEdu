import type { Metadata } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { notFound } from 'next/navigation';
import { BoardChooserPageView } from '@/components/student/board-page-views';
import type { BoardChooserDTO } from '@/dto/public/questions';
import { getDict } from '@/i18n';
import { boardJsonLd, boardMetadata, chooserHead, loadBoardChooserPage } from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';

// PUB-02 `/board` (P2-S1c, PRD C.3, K.5, K.7): every active board as a chip; recent papers appear after hydration.
// No dynamic segment, so Next prerenders it at image build, where there is no database and no runtime environment:
// the build renders no chips, no absolute origin (no JSON-LD, no metadataBase), and the short window (as Home)
// replaces that copy within seconds of the first visit after a deploy.
export const revalidate = 10;

const t = getDict('bn');
const building = () => process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
/** The site origin, or null at image build (getEnv() would throw: the build has no runtime env). */
const origin = () => (building() ? null : getEnv().BETTER_AUTH_URL);

export function generateMetadata(): Metadata {
  return boardMetadata(chooserHead(t), origin(), t);
}

async function boards(): Promise<BoardChooserDTO | null> {
  if (building()) return { items: [] };
  return loadBoardChooserPage(getPrisma());
}

export default async function BoardChooserPage() {
  const data = await boards(); // authorizes (public: guests allowed) before any data access
  if (!data) notFound();
  return <BoardChooserPageView data={data} jsonLd={boardJsonLd(chooserHead(t), origin())} />;
}
