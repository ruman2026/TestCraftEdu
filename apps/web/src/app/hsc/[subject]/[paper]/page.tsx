import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { HscChaptersPageView } from '@/components/student/hsc-page-views';
import { getDict } from '@/i18n';
import { boardJsonLd, boardMetadata } from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { hscChaptersHead, loadHscChaptersPage } from '@/lib/hsc-pages';

// PUB-10 `/hsc/[subject]/[paper]` (P2-S1d): chapters in order with counts; a chapter with none keeps its row (C.2).
// A one-paper subject's paper is `single` (PRD K.7). ISR, an hour; nothing built at image-build time.
export const revalidate = 3600;

export async function generateStaticParams(): Promise<Array<{ subject: string; paper: string }>> {
  return [];
}

type P = { subject: string; paper: string };
type Params = { params: Promise<P> };
const t = getDict('bn');
const load = cache((subject: string, paper: string) =>
  loadHscChaptersPage(getPrisma(), { subject, paper }),
);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await params;
  const data = await load(p.subject, p.paper);
  if (!data) return { robots: { index: false } };
  return boardMetadata(hscChaptersHead(data, t), getEnv().BETTER_AUTH_URL, t);
}

export default async function HscChaptersPage({ params }: Params) {
  const p = await params;
  const data = await load(p.subject, p.paper);
  if (!data) notFound();
  return (
    <HscChaptersPageView
      data={data}
      jsonLd={boardJsonLd(hscChaptersHead(data, t), getEnv().BETTER_AUTH_URL)}
    />
  );
}
