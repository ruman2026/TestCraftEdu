import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BoardSubjectsPageView } from '@/components/student/board-page-views';
import { getDict } from '@/i18n';
import { boardJsonLd, boardMetadata, loadBoardSubjectsPage, subjectsHead } from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';

// PUB-04 `/board/[body]/[year]` (P2-S1c): subjects with published papers that year; honest empty state. ISR (1 h).
export const revalidate = 3600;

export async function generateStaticParams(): Promise<Array<{ body: string; year: string }>> {
  return [];
}

type Params = { params: Promise<{ body: string; year: string }> };
const t = getDict('bn');
const load = cache((body: string, year: string) =>
  loadBoardSubjectsPage(getPrisma(), { body, year }),
);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await params;
  const data = await load(p.body, p.year);
  if (!data) return { robots: { index: false } };
  return boardMetadata(subjectsHead(data, t), getEnv().BETTER_AUTH_URL, t);
}

export default async function BoardSubjectsPage({ params }: Params) {
  const p = await params;
  const data = await load(p.body, p.year);
  if (!data) notFound();
  return (
    <BoardSubjectsPageView
      data={data}
      jsonLd={boardJsonLd(subjectsHead(data, t), getEnv().BETTER_AUTH_URL)}
    />
  );
}
