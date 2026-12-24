import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BoardYearsPageView } from '@/components/student/board-page-views';
import { getDict } from '@/i18n';
import { boardJsonLd, boardMetadata, loadBoardYearsPage, yearsHead } from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';

// PUB-03 `/board/[body]` (P2-S1c): years newest first with published paper counts; honest empty state. ISR, rendered on
// first visit and cached for an hour (PRD K.7); no path is built at image-build time (no database there).
export const revalidate = 3600;

export async function generateStaticParams(): Promise<Array<{ body: string }>> {
  return [];
}

type Params = { params: Promise<{ body: string }> };
const t = getDict('bn');
const load = cache((body: string) => loadBoardYearsPage(getPrisma(), { body }));

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const data = await load((await params).body);
  if (!data) return { robots: { index: false } };
  return boardMetadata(yearsHead(data, t), getEnv().BETTER_AUTH_URL, t);
}

export default async function BoardYearsPage({ params }: Params) {
  const data = await load((await params).body);
  if (!data) notFound();
  return (
    <BoardYearsPageView
      data={data}
      jsonLd={boardJsonLd(yearsHead(data, t), getEnv().BETTER_AUTH_URL)}
    />
  );
}
