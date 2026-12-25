'use client';

import Link from 'next/link';
import { fmt, formatCount, type Lang } from '@/i18n';
import type { QuestionAsideDTO, QuestionPageDTO } from '@/dto/public/questions';
import { publicContent } from '@/components/question/public-content';
import { questionHeading } from '@/lib/question-heading';
import type { StudentCopy } from './copy';
import { Breadcrumbs } from './breadcrumbs';
import {
  Badges,
  RevealableQuestion,
  WhereList,
  type QuestionScreenPreview,
} from './revealable-question';
import { useStudent } from './student-context';
import { PersonalStatusProvider, type PersonalPreview } from './personal-status';
import { PracticeQuestion, type PracticeQuestionPreview } from './practice-question';
import { VariationsList } from './variations';
import { useSignedIn } from '@/lib/use-signed-in';

// PUB-07 (P2-S1): the question in Public/SEO mode. The server HTML holds stem, options and "Appeared in" only; the
// answer arrives on tap from the reveal API (RevealableQuestion, shared with the board paper page; PRD K.7,
// DESIGN_SYSTEM §4.4.1).

export { WhereList, type QuestionScreenPreview };

function SiblingList({ aside, c, lang }: { aside: QuestionAsideDTO; c: StudentCopy; lang: Lang }) {
  const q = c.student.question;
  const own =
    aside.stimulusOrder === null
      ? []
      : [{ publicCode: aside.publicCode, stimulusOrder: aside.stimulusOrder }];
  const all = [...own, ...aside.stimulusSiblings].sort((a, b) => a.stimulusOrder - b.stimulusOrder);
  return (
    <ul className="flex flex-col divide-y divide-hairline">
      {all.map((s) => {
        const label = fmt(q.siblingRow, { n: formatCount(s.stimulusOrder, lang) });
        return (
          <li key={s.publicCode}>
            {s.publicCode === aside.publicCode ? (
              <p aria-current="page" className="flex min-h-12 items-center gap-2 text-ui text-ink">
                {label}
                <span className="text-caption text-ink-subtle">· {q.thisOne}</span>
              </p>
            ) : (
              <Link
                href={`/q/${s.publicCode}`}
                className="flex min-h-12 items-center text-ui text-brand hover:bg-tint"
              >
                {label}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Desktop right column / mobile section below the question: "কোথায় এসেছে" and the rest of the passage (§3.5). */
export function QuestionAsideView({
  aside,
  c,
  lang,
}: {
  aside: QuestionAsideDTO;
  c: StudentCopy;
  lang: Lang;
}) {
  const q = c.student.question;
  if (
    aside.appearances.length === 0 &&
    aside.stimulusSiblings.length === 0 &&
    aside.variations.length === 0
  )
    return null;
  return (
    <div className="flex flex-col gap-6">
      {aside.appearances.length > 0 && (
        <section aria-labelledby="q-where" className="flex flex-col gap-1">
          <h2 id="q-where" className="text-section text-ink">
            {q.whereTitle}
          </h2>
          <WhereList appearances={aside.appearances} c={c} lang={lang} />
        </section>
      )}
      {aside.stimulusSiblings.length > 0 && (
        <section aria-labelledby="q-siblings" className="flex flex-col gap-1">
          <h2 id="q-siblings" className="text-section text-ink">
            {q.siblingsTitle}
          </h2>
          <SiblingList aside={aside} c={c} lang={lang} />
        </section>
      )}
      {aside.variations.length > 0 && (
        <section aria-labelledby="q-variations" className="flex flex-col gap-1">
          <h2 id="q-variations" className="text-section text-ink">
            {c.student.practice.variationsTitle}
          </h2>
          <VariationsList variations={aside.variations} c={c} />
        </section>
      )}
    </div>
  );
}

export function QuestionAside({ aside }: { aside: QuestionAsideDTO }) {
  const { lang, c } = useStudent();
  return <QuestionAsideView aside={aside} c={c} lang={lang} />;
}

function chapterCrumbs(page: QuestionPageDTO, c: StudentCopy) {
  const ch = page.chapter;
  if (!ch) return null;
  return [
    { href: '/', label: c.student.nav.home },
    { href: `/hsc/${ch.subjectSlug}`, label: ch.subjectNameBn },
    { href: `/hsc/${ch.subjectSlug}/${ch.paperSlug}`, label: ch.paperNameBn },
    { href: `/hsc/${ch.subjectSlug}/${ch.paperSlug}/${ch.chapterSlug}`, label: ch.chapterNameBn },
  ];
}

export interface QuestionScreenProps {
  page: QuestionPageDTO;
  /** Google sign-in server action for OV-09 / OV-10; absent in the preview gallery. */
  googleAction?: (formData: FormData) => void | Promise<void>;
  /** Preview gallery and tests: a fixed state, no network. */
  preview?: QuestionScreenPreview;
  /** Preview gallery and tests: the signed-in "চেক করো" mode instead of the reveal. */
  practicePreview?: PracticeQuestionPreview;
  /** Preview gallery and tests: fixed personal state, no network. */
  personalPreview?: PersonalPreview;
}

export function QuestionScreen({
  page,
  googleAction,
  preview,
  practicePreview,
  personalPreview,
}: QuestionScreenProps) {
  const { lang, c } = useStudent();
  const qc = c.student.question;
  const crumbs = chapterCrumbs(page, c);
  // P2-S2 (PUB-07): a signed-in student chooses an option and checks it; guests keep "উত্তর দেখো" (reveal).
  // Known only after hydration (the ISR HTML is the guest view, K.7).
  const signedIn = useSignedIn(preview || practicePreview ? !!practicePreview : undefined);
  const content = publicContent(page);
  const practise = signedIn === true && page.question.type === 'MCQ';
  return (
    <PersonalStatusProvider codes={[page.question.publicCode]} preview={personalPreview}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          {crumbs && <Breadcrumbs items={crumbs} label={qc.breadcrumb} />}
          <h1 className="text-title text-ink">{questionHeading(page, qc, lang)}</h1>
          <Badges appearances={page.appearances} c={c} lang={lang} />
        </div>

        {practise ? (
          <PracticeQuestion
            question={page.question}
            content={content}
            appearances={page.appearances}
            variations={page.variations}
            signInNext={`/q/${page.question.publicCode}`}
            googleAction={googleAction}
            preview={practicePreview}
          />
        ) : (
          <RevealableQuestion
            question={page.question}
            content={content}
            appearances={page.appearances}
            variations={page.variations}
            googleAction={googleAction}
            preview={preview}
            resumeFromUrl
          />
        )}

        {/* Reference for mistake reports and support only; the heading never shows the code. */}
        <p className="text-caption text-ink-subtle" data-testid="question-code">
          {fmt(qc.codeRef, { code: page.question.publicCode })}
        </p>
      </div>
    </PersonalStatusProvider>
  );
}
