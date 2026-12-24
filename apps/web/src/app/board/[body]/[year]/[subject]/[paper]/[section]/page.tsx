import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BoardPaperPageView } from '@/components/student/board-page-views';
import { getDict } from '@/i18n';
import {
  boardMetadata,
  boardPaperJsonLd,
  loadBoardPaperSection,
  loadPaperStems,
  paperHead,
  type BoardPaperParams,
} from '@/lib/board-pages';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { signInGoogleAction } from '../../../../../../(auth)/actions';

// PUB-06 `/board/[body]/[year]/[subject]/[paper]/[section]` (P2-S1c; PRD C.3, K.7, L.3). Canonical board paper page.
// ISR: rendered on first visit, cached for an hour; no path is built at image-build time (no database there). The
// HTML carries the first page of stems, options and "Appeared in" in printed order: never an answer, explanation,
// option note or CQ answer (answers come from POST /api/questions/[publicCode]/reveal on tap). The page reads no
// search params (that would make it dynamic): further pages come from GET /api/board/… ("আরও দেখাও"). The N.7
// leak test covers this page's HTML, island props, metadata and JSON-LD, and the API.
export const revalidate = 3600;

export async function generateStaticParams(): Promise<BoardPaperParams[]> {
  return [];
}

type Params = { params: Promise<BoardPaperParams> };
const t = getDict('bn');
const load = cache((body: string, year: string, subject: string, paper: string, section: string) =>
  loadBoardPaperSection(getPrisma(), { body, year, subject, paper, section }),
);
const fromParams = async (params: Params['params']) => {
  const p = await params;
  return load(p.body, p.year, p.subject, p.paper, p.section);
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const page = await fromParams(params);
  if (!page) return { robots: { index: false } };
  return boardMetadata(paperHead(page, t), getEnv().BETTER_AUTH_URL, t);
}

export default async function BoardPaperPage({ params }: Params) {
  const page = await fromParams(params);
  if (!page) notFound();
  const stems = await loadPaperStems(
    getPrisma(),
    page.items.map((i) => i.question.publicCode),
  );
  const jsonLd = boardPaperJsonLd(page, paperHead(page, t), stems, getEnv().BETTER_AUTH_URL, t);
  return <BoardPaperPageView page={page} jsonLd={jsonLd} googleAction={signInGoogleAction} />;
}
