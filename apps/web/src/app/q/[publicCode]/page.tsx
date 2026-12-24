import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { QuestionAside, QuestionScreen } from '@/components/student/question-screen';
import { toQuestionIslandProps } from '@/dto/public/questions';
import { getDict } from '@/i18n';
import { getPrisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import {
  buildQuestionJsonLd,
  buildQuestionMetadata,
  loadQuestionDescription,
  loadQuestionPage,
  topBarTitle,
} from '@/lib/question-page';
import { signInGoogleAction } from '../../(auth)/actions';

// PUB-07 `/q/[publicCode]` (PRD K.7, P2-S1). ISR, rendered on first visit and cached for an hour; no path is built at
// image-build time (no database there). The HTML carries stem, options and "Appeared in" only: answers come from
// POST /api/questions/[publicCode]/reveal on tap. The N.7 leak test covers this page's data, metadata and JSON-LD.
export const revalidate = 3600;

export async function generateStaticParams(): Promise<Array<{ publicCode: string }>> {
  return [];
}

/** One query for metadata and page (React request cache). */
const load = cache((code: string) => loadQuestionPage(getPrisma(), code));

type Params = { params: Promise<{ publicCode: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { publicCode } = await params;
  const page = await load(publicCode);
  if (!page) return { robots: { index: false } };
  const description = await loadQuestionDescription(getPrisma(), page.question.publicCode);
  return buildQuestionMetadata(page, description, getEnv().BETTER_AUTH_URL, getDict('bn'));
}

export default async function QuestionPage({ params }: Params) {
  const { publicCode } = await params;
  const page = await load(publicCode);
  if (!page) notFound();
  const props = toQuestionIslandProps(page);
  const jsonLd = buildQuestionJsonLd(page, getEnv().BETTER_AUTH_URL, getDict('bn'));
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />}
      <StudentShell
        copy={studentCopyByLang()}
        title={byLang((t) => topBarTitle(page, t))}
        showBack
        aside={<QuestionAside aside={props.aside} />}
      >
        <QuestionScreen page={props.screen} googleAction={signInGoogleAction} />
      </StudentShell>
    </>
  );
}
