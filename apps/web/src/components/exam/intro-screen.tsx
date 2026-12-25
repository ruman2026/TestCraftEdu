'use client';

import { useStudent } from '@/components/student/student-context';
import { LinkButton } from '@/components/ui/button';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ExamIntroDTO } from '@/dto/exam/intro';
import { fmt, formatCount } from '@/i18n';
import { numText } from './format';
import { startAttemptFor, StartSheet } from './start-exam';

// STU-05 `/exams/[examId]` (PROPOSED in UI_PAGE_INVENTORY: [LD-PENDING] founder approval): the facts of the student's
// own exam, then OV-14. Resumes the open attempt when there is one.
export function ExamIntroScreen({ intro }: { intro: ExamIntroDTO }) {
  const { c, lang } = useStudent();
  const t = c.student.exams;
  const [sheet, setSheet] = useState(false);
  return (
    <div className="flex flex-col gap-5" data-testid="exam-intro">
      <h1 className="text-title text-ink">{intro.title}</h1>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-ui">
        <dt className="text-ink-muted">{t.intro.questions}</dt>
        <dd className="num text-ink">{formatCount(intro.questionCount, lang)}</dd>
        <dt className="text-ink-muted">{t.intro.duration}</dt>
        <dd className="text-ink">
          {fmt(t.intro.minutes, { n: formatCount(intro.durationMinutes, lang) })}
        </dd>
        <dt className="text-ink-muted">{t.intro.marks}</dt>
        <dd className="num text-ink">{numText(intro.marksPerCorrect, lang)}</dd>
        <dt className="text-ink-muted">{t.intro.negative}</dt>
        <dd className="num text-ink">{numText(intro.negativeMarks, lang)}</dd>
      </dl>
      <p className="text-ui text-ink-muted">{t.startSheet.timerNote}</p>
      {intro.ranked && (
        <p className="text-caption text-ink-muted">{c.student.exams.runner.rankedNote}</p>
      )}
      {intro.openAttemptId ? (
        <LinkButton href={`/exams/attempt/${intro.openAttemptId}`} fullWidth>
          {t.intro.resume}
        </LinkButton>
      ) : (
        <Button fullWidth onClick={() => setSheet(true)}>
          {t.intro.start}
        </Button>
      )}
      {sheet && (
        <StartSheet
          facts={{
            count: intro.questionCount,
            minutes: intro.durationMinutes,
            negativeMarks: intro.negativeMarks,
          }}
          onClose={() => setSheet(false)}
          begin={() => startAttemptFor(intro.examId)}
        />
      )}
    </div>
  );
}
