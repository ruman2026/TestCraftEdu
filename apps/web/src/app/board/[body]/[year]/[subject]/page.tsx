import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BoardPapersPageView } from '@/components/student/board-page-views';
import { getDict } from '@/i18n';
import { boardJsonLd, boardMetadata, loadBoardPapersPage, papersHead } from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';

// PUB-05 `/board/[body]/[year]/[subject]` (P2-S1c): paper rows straight to the paper page (the 4th tap). ISR (1 h).
export const revalidate = 3600;

export async function generateStaticParams(): Promise<
  Array<{ body: string; year: string; subject: string }>
> {
  return [];
}

type Params = { params: Promise<{ body: string; year: string; subject: string }> };
const t = getDict('bn');
const load = cache((body: string, year: string, subject: string) =>
  loadBoardPapersPage(getPrisma(), { body, year, subject }),
);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await params;
  const data = await load(p.body, p.year, p.subject);
  if (!data) return { robots: { index: false } };
  return boardMetadata(papersHead(data, t), getEnv().BETTER_AUTH_URL, t);
}

export default async function BoardPapersPage({ params }: Params) {
  const p = await params;
  const data = await load(p.body, p.year, p.subject);
  if (!data) notFound();
  return (
    <BoardPapersPageView
      data={data}
      jsonLd={boardJsonLd(papersHead(data, t), getEnv().BETTER_AUTH_URL)}
    />
  );
}
