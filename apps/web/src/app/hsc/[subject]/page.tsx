import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { HscPapersPageView } from '@/components/student/hsc-page-views';
import { getDict } from '@/i18n';
import { boardJsonLd, boardMetadata } from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { hscPapersHead, loadHscPapersPage } from '@/lib/hsc-pages';

// PUB-09 `/hsc/[subject]` (P2-S1d): the subject's papers with counts; a paper with none keeps its row (C.2). ISR, an
// hour (PRD K.7); nothing is built at image-build time (no database there).
export const revalidate = 3600;

export async function generateStaticParams(): Promise<Array<{ subject: string }>> {
  return [];
}

type Params = { params: Promise<{ subject: string }> };
const t = getDict('bn');
const load = cache((subject: string) => loadHscPapersPage(getPrisma(), { subject }));

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const data = await load((await params).subject);
  if (!data) return { robots: { index: false } };
  return boardMetadata(hscPapersHead(data, t), getEnv().BETTER_AUTH_URL, t);
}

export default async function HscPapersPage({ params }: Params) {
  const data = await load((await params).subject);
  if (!data) notFound();
  return (
    <HscPapersPageView
      data={data}
      jsonLd={boardJsonLd(hscPapersHead(data, t), getEnv().BETTER_AUTH_URL)}
    />
  );
}
