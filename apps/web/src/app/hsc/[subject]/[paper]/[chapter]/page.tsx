import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { HscChapterPageView } from '@/components/student/hsc-page-views';
import { getDict } from '@/i18n';
import { boardJsonLd, boardMetadata } from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { hscChapterHead, loadHscChapterPage } from '@/lib/hsc-pages';

// PUB-11 `/hsc/[subject]/[paper]/[chapter]` (P2-S1d; canonical, PRD K.7): chapter title, count, topic chips, and the first 10 stems in the HTML (no options, no answers); "আরও দেখাও" pages come from GET /api/hsc/…. The
// page reads no search params (that would make it dynamic). ISR, an hour; nothing built at image-build time. Covered
// by the N.7 leak test (HTML, island props, metadata, JSON-LD).
export const revalidate = 3600;

type P = { subject: string; paper: string; chapter: string };
export async function generateStaticParams(): Promise<P[]> {
  return [];
}

type Params = { params: Promise<P> };
const t = getDict('bn');
const load = cache((subject: string, paper: string, chapter: string) =>
  loadHscChapterPage(getPrisma(), { subject, paper, chapter }),
);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await params;
  const page = await load(p.subject, p.paper, p.chapter);
  if (!page) return { robots: { index: false } };
  return boardMetadata(hscChapterHead(page, t), getEnv().BETTER_AUTH_URL, t);
}

export default async function HscChapterPage({ params }: Params) {
  const p = await params;
  const page = await load(p.subject, p.paper, p.chapter);
  if (!page) notFound();
  return (
    <HscChapterPageView
      page={page}
      jsonLd={boardJsonLd(hscChapterHead(page, t), getEnv().BETTER_AUTH_URL)}
    />
  );
}
