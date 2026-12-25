'use client';

import { useEffect, useMemo, useState } from 'react';
import { useStudent } from '@/components/student/student-context';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { SelectField } from '@/components/ui/select-field';
import { examPreviewSchema, examTopicsSchema, type ExamPreviewDTO } from '@/dto/exam/builder';
import type { PracticeHubDTO } from '@/dto/student/practice-hub';
import { fmt, formatCount } from '@/i18n';
import { numberedTopicName } from '@/lib/hsc-nav';
import { useOnline } from '@/lib/use-online';
import { createAndStart, StartSheet } from './start-exam';

// STU-04 `/exams/new`: subject → paper → chapters → টাইপ (one chapter only) → count, minutes, negative marking. The
// subject/paper/chapter tree is the practice hub payload (names and counts only). The summary line asks the server for
// the real pool size so "পুরো প্যাসেজ রাখতে প্রশ্ন একটু বেশি" and POOL_TOO_SMALL are honest before the sheet opens.

const COUNTS = [10, 20, 30, 40, 50, 100] as const;
const DURATIONS = [10, 15, 20, 30, 45, 60, 90, 120] as const;
const NEG = [0, 0.25, 0.5] as const;

export function ExamBuilderScreen({
  hub,
  previewState,
}: {
  hub: PracticeHubDTO;
  /** Preview gallery: open the OV-14 sheet. */
  previewState?: { sheet?: boolean; subject?: string };
}) {
  const { c, lang } = useStudent();
  const t = c.student.exams;
  const b = t.builder;
  const online = useOnline();

  const [subjectSlug, setSubjectSlug] = useState(
    previewState?.subject ?? hub.subjects[0]?.slug ?? '',
  );
  const subject = hub.subjects.find((s) => s.slug === subjectSlug);
  const [paperSlug, setPaperSlug] = useState(subject?.papers[0]?.slug ?? '');
  const paper = subject?.papers.find((p) => p.slug === paperSlug) ?? subject?.papers[0];
  const [chapters, setChapters] = useState<string[]>([]);
  const [topic, setTopic] = useState('');
  const [topics, setTopics] = useState<{ slug: string; nameBn: string }[]>([]);
  const [count, setCount] = useState<number>(30);
  const [minutes, setMinutes] = useState<number>(30);
  const [neg, setNeg] = useState<number>(0);
  const [pool, setPool] = useState<ExamPreviewDTO | 'loading' | 'error' | null>(null);
  const [sheet, setSheet] = useState(previewState?.sheet ?? false);

  // টাইপ list: only for exactly one chapter (the server refuses a topic with several).
  const onlyChapter = chapters.length === 1 ? chapters[0] : undefined;
  useEffect(() => {
    if (!onlyChapter || !subject || !paper) return;
    let live = true;
    const ctl = new AbortController();
    fetch(`/api/exams/topics?subject=${subject.slug}&paper=${paper.slug}&chapter=${onlyChapter}`, {
      credentials: 'same-origin',
      signal: ctl.signal,
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('topics'))))
      .then((j: unknown) => live && setTopics(examTopicsSchema.parse(j).topics))
      .catch(() => live && setTopics([]));
    return () => {
      live = false;
      ctl.abort();
    };
  }, [onlyChapter, subject, paper]);
  const topicOptions = onlyChapter ? topics : [];
  const topicValue = onlyChapter && topicOptions.some((x) => x.slug === topic) ? topic : '';

  // pool size for the summary line (debounced)
  useEffect(() => {
    if (!subject || !paper || chapters.length === 0) return;
    const id = setTimeout(() => {
      setPool('loading');
      const q = new URLSearchParams({
        subject: subject.slug,
        paper: paper.slug,
        chapters: chapters.join(','),
        count: String(count),
      });
      if (topicValue) q.set('topic', topicValue);
      fetch(`/api/exams/preview?${q}`, { credentials: 'same-origin', cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('preview'))))
        .then((j: unknown) => setPool(examPreviewSchema.parse(j)))
        .catch(() => setPool('error'));
    }, 400);
    return () => clearTimeout(id);
  }, [subject, paper, chapters, topicValue, count]);

  const toggle = (slug: string) =>
    setChapters((cur) => (cur.includes(slug) ? cur.filter((x) => x !== slug) : [...cur, slug]));

  const poolObj = typeof pool === 'object' && pool !== null ? pool : null;
  const tooSmall = poolObj !== null && poolObj.selected < Math.min(count, 10);
  const ready = chapters.length > 0 && subject && paper && !tooSmall;

  const summary = useMemo(() => {
    if (chapters.length === 0) return b.pickChapter;
    if (pool === 'loading' || pool === null) return b.checking;
    if (pool === 'error')
      return fmt(b.summary, {
        count: formatCount(count, lang),
        minutes: formatCount(minutes, lang),
      });
    if (pool.selected < count && pool.available < count)
      return fmt(b.poolSmall, { n: formatCount(pool.available, lang) });
    return fmt(pool.overshoot ? b.summaryBlock : b.summary, {
      count: formatCount(pool.selected || count, lang),
      minutes: formatCount(minutes, lang),
    });
  }, [b, chapters.length, pool, count, minutes, lang]);

  if (hub.subjects.length === 0 || !subject || !paper) {
    return (
      <div className="flex flex-col gap-4" data-testid="exam-builder">
        <h1 className="text-title text-ink">{b.title}</h1>
        <Banner tone="info">{b.pickSubject}</Banner>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      data-testid="exam-builder"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) setSheet(true);
      }}
    >
      <h1 className="text-title text-ink">{b.title}</h1>
      {!online && <Banner tone="offline">{b.needsNet}</Banner>}

      <SelectField
        label={b.subject}
        value={subjectSlug}
        onChange={(e) => {
          const next = hub.subjects.find((s) => s.slug === e.target.value);
          setSubjectSlug(e.target.value);
          setPaperSlug(next?.papers[0]?.slug ?? '');
          setChapters([]);
          setTopic('');
        }}
        options={hub.subjects.map((s) => ({ value: s.slug, label: s.nameBn }))}
      />
      {subject.papers.length > 1 && (
        <SelectField
          label={b.paper}
          value={paper.slug}
          onChange={(e) => {
            setPaperSlug(e.target.value);
            setChapters([]);
            setTopic('');
          }}
          options={subject.papers.map((p) => ({ value: p.slug, label: p.nameBn }))}
        />
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="text-ui text-ink">{b.chapters}</legend>
        <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
          {paper.chapters.map((ch) => (
            <li key={ch.slug}>
              <label className="tap flex min-h-14 cursor-pointer items-center gap-3 py-2 hover:bg-tint">
                <input
                  type="checkbox"
                  className="size-5 accent-brand"
                  checked={chapters.includes(ch.slug)}
                  onChange={() => toggle(ch.slug)}
                />
                <span className="min-w-0 flex-1 text-ui text-ink">
                  {fmt(c.student.hsc.chapterName, {
                    n: formatCount(ch.chapterNo, lang),
                    name: ch.nameBn,
                  })}
                </span>
                <span className="num text-caption text-ink-muted">
                  {formatCount(ch.questionCount, lang)}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      {onlyChapter && topicOptions.length > 0 && (
        <SelectField
          label={b.topic}
          value={topicValue}
          onChange={(e) => setTopic(e.target.value)}
          options={[
            { value: '', label: b.allTopics },
            ...topicOptions.map((x, i) => ({
              value: x.slug,
              label: numberedTopicName(i + 1, x.nameBn, c.student, lang),
            })),
          ]}
        />
      )}

      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label={b.count}
          value={String(count)}
          onChange={(e) => setCount(Number(e.target.value))}
          options={COUNTS.map((n) => ({ value: String(n), label: formatCount(n, lang) }))}
        />
        <SelectField
          label={b.duration}
          value={String(minutes)}
          onChange={(e) => setMinutes(Number(e.target.value))}
          options={DURATIONS.map((n) => ({ value: String(n), label: formatCount(n, lang) }))}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-ui text-ink">{b.negative}</legend>
        <div role="radiogroup" className="flex flex-wrap gap-2">
          {NEG.map((n) => (
            <label
              key={n}
              className={cn(
                'tap inline-flex min-h-12 cursor-pointer items-center rounded-pill border-[1.5px] px-4 text-ui has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand',
                neg === n
                  ? 'border-brand bg-brand-tint text-ink'
                  : 'border-control bg-surface text-ink',
              )}
            >
              <input
                type="radio"
                name="neg"
                className="sr-only"
                checked={neg === n}
                onChange={() => setNeg(n)}
              />
              {n === 0 ? b.negNone : n === 0.25 ? b.neg025 : b.neg05}
            </label>
          ))}
        </div>
      </fieldset>

      <p className="text-ui text-ink-muted" role="status" data-testid="exam-summary">
        {summary}
      </p>
      <Button type="submit" fullWidth disabled={!ready || !online}>
        {b.start}
      </Button>

      {sheet && subject && paper && (
        <StartSheet
          facts={{ count: poolObj?.selected || count, minutes, negativeMarks: neg }}
          onClose={() => setSheet(false)}
          begin={() =>
            createAndStart({
              kind: 'CUSTOM',
              subject: subject.slug,
              paper: paper.slug,
              chapters,
              ...(topicValue ? { topic: topicValue } : {}),
              count,
              durationMinutes: minutes,
              negativeMarks: neg,
            })
          }
        />
      )}
    </form>
  );
}
