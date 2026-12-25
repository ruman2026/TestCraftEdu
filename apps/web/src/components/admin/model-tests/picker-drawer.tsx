'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import type { PickerFiltersDTO, PickerItemDTO, PickerPageDTO } from '@/dto/admin/model-tests';
import { fmt, formatCount, type Dict } from '@/i18n';
import type { ModelTestActionResponse } from '@/app/admin/model-tests/actions';

// OV-42 Model test question picker (PRD D.3.1, D.3.8; drawer: full screen on mobile, 720 px on desktop). Lists published
// MCQs with an answer key, `examOnly` ones included and filterable. Adding a passage question adds its WHOLE block.
// Filters: search, subject, paper, chapter, টাইপ (topic), scope. Nothing answer-bearing is shown or fetched.

export type PickerSearch = (input: {
  examId: string;
  q?: string;
  subject?: string;
  paperId?: string;
  chapterId?: string;
  topicId?: string;
  scope: 'any' | 'only' | 'exclude';
  cursor?: string;
}) => Promise<{ ok: true; page: PickerPageDTO } | { ok: false; error: string }>;

export function QuestionPickerDrawer({
  t,
  examId,
  filters,
  search,
  add,
  onClose,
  offline,
  preview,
}: {
  t: Dict;
  examId: string;
  filters: PickerFiltersDTO;
  search?: PickerSearch;
  add?: (input: { examId: string; publicCodes: string[] }) => Promise<ModelTestActionResponse>;
  onClose: (changed: boolean) => void;
  offline: boolean;
  /** Gallery: a fixed result instead of the network. */
  preview?: PickerPageDTO | 'loading' | 'error';
}) {
  const p = t.modelTestsAdmin.picker;
  const [q, setQ] = useState('');
  const [subject, setSubject] = useState('');
  const [paperId, setPaperId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [scope, setScope] = useState<'any' | 'only' | 'exclude'>('any');
  const [items, setItems] = useState<PickerItemDTO[]>(
    preview && preview !== 'loading' && preview !== 'error' ? preview.items : [],
  );
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(
    preview === 'loading'
      ? 'loading'
      : preview === 'error'
        ? 'error'
        : preview
          ? 'ready'
          : 'loading',
  );
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const changed = useRef(false);
  const seq = useRef(0);

  const papers = filters.papers.filter((x) => !subject || x.subjectCode === subject);
  const chapters = filters.chapters.filter((x) => !paperId || x.paperId === paperId);
  const topics = filters.topics.filter((x) => !chapterId || x.chapterId === chapterId);

  const run = useCallback(
    async (cursor?: string) => {
      if (!search || preview) return;
      const mine = ++seq.current;
      if (!cursor) setState('loading');
      try {
        const r = await search({
          examId,
          ...(q.trim() ? { q: q.trim() } : {}),
          ...(subject ? { subject } : {}),
          ...(paperId ? { paperId } : {}),
          ...(chapterId ? { chapterId } : {}),
          ...(topicId ? { topicId } : {}),
          scope,
          ...(cursor ? { cursor } : {}),
        });
        if (mine !== seq.current) return;
        if (!r.ok) return setState('error');
        setItems((prev) => (cursor ? [...prev, ...r.page.items] : r.page.items));
        setNext(r.page.nextCursor);
        setState('ready');
      } catch {
        if (mine === seq.current) setState('error');
      }
    },
    [search, preview, examId, q, subject, paperId, chapterId, topicId, scope],
  );
  useEffect(() => {
    const id = setTimeout(() => void run(), q ? 300 : 0);
    return () => clearTimeout(id);
  }, [run, q]);

  async function addOne(item: PickerItemDTO) {
    if (!add) return;
    setBusy(item.publicCode);
    setMessage('');
    try {
      const r = await add({ examId, publicCodes: [item.publicCode] });
      if (r.ok) {
        changed.current = true;
        // A passage block was added whole: mark every row of that block.
        setItems((prev) =>
          prev.map((x) =>
            x.publicCode === item.publicCode ||
            (item.stimulusGroupId !== null && x.stimulusGroupId === item.stimulusGroupId)
              ? { ...x, alreadyAdded: true }
              : x,
          ),
        );
      } else {
        const text = t.modelTestsAdmin.errors[r.error] ?? t.modelTestsAdmin.errors.failed;
        setMessage(fmt(text, { codes: (r.codes ?? []).join(', ') }));
      }
    } catch {
      setMessage(t.modelTestsAdmin.errors.failed);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Drawer
      open
      wide
      onRequestClose={() => onClose(changed.current)}
      title={p.title}
      closeLabel={t.common.close}
      footer={
        <Button fullWidth onClick={() => onClose(changed.current)}>
          {p.done}
        </Button>
      }
    >
      <div className="flex flex-col gap-4" data-testid="question-picker">
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <TextField
          label={p.search}
          value={q}
          placeholder={p.searchPlaceholder}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
        />
        <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
          <SelectField
            label={p.subject}
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setPaperId('');
              setChapterId('');
              setTopicId('');
            }}
            options={[
              { value: '', label: p.all },
              ...filters.subjects.map((s) => ({ value: s.code, label: s.nameBn })),
            ]}
          />
          <SelectField
            label={p.paper}
            value={paperId}
            onChange={(e) => {
              setPaperId(e.target.value);
              setChapterId('');
              setTopicId('');
            }}
            options={[
              { value: '', label: p.all },
              ...papers.map((x) => ({ value: x.id, label: x.nameBn })),
            ]}
          />
          <SelectField
            label={p.chapter}
            value={chapterId}
            onChange={(e) => {
              setChapterId(e.target.value);
              setTopicId('');
            }}
            options={[
              { value: '', label: p.all },
              ...chapters.map((x) => ({ value: x.id, label: x.nameBn })),
            ]}
          />
          <SelectField
            label={p.topic}
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
            options={[
              { value: '', label: p.all },
              ...topics.map((x) => ({ value: x.id, label: x.nameBn })),
            ]}
          />
        </div>
        <SelectField
          label={p.scopeLabel}
          value={scope}
          onChange={(e) => setScope(e.target.value as typeof scope)}
          options={[
            { value: 'any', label: p.scope.any },
            { value: 'only', label: p.scope.only },
            { value: 'exclude', label: p.scope.exclude },
          ]}
        />
        {message && (
          <p role="alert" className="text-ui text-danger-text" data-testid="picker-message">
            {message}
          </p>
        )}

        {state === 'loading' && (
          <DelayedSkeleton label={p.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          </DelayedSkeleton>
        )}
        {state === 'error' && (
          <div className="flex flex-col items-start gap-3" role="alert">
            <p className="text-ui text-ink">{p.failed}</p>
            <Button variant="secondary" onClick={() => void run()}>
              {t.common.retry}
            </Button>
          </div>
        )}
        {state === 'ready' && items.length === 0 && <EmptyState message={p.empty} />}
        {state === 'ready' && items.length > 0 && (
          <ul
            className="flex flex-col divide-y divide-hairline border-y border-hairline"
            data-testid="picker-rows"
          >
            {items.map((x) => (
              <li
                key={x.publicCode}
                className="flex items-start gap-3 py-3"
                data-testid="picker-row"
                data-exam-only={x.examOnly || undefined}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="num text-ui text-ink">{x.publicCode}</span>
                    {x.examOnly && (
                      <span className="rounded-pill bg-warning-tint px-2 py-0.5 text-caption text-warning-text">
                        {t.modelTestsAdmin.editor.examOnly}
                      </span>
                    )}
                  </span>
                  <span className="line-clamp-2 text-ui text-ink">{x.excerpt}</span>
                  {x.chapterLabel && (
                    <span className="text-caption text-ink-muted">{x.chapterLabel}</span>
                  )}
                  {x.stimulusGroupId && x.blockSize > 1 && (
                    <span className="text-caption text-ink-muted">
                      {fmt(p.blockNote, { n: formatCount(x.blockSize, 'bn') })}
                    </span>
                  )}
                </div>
                {x.alreadyAdded ? (
                  <span className="text-caption text-success-text">{p.added}</span>
                ) : (
                  <Button
                    variant="secondary"
                    loading={busy === x.publicCode}
                    loadingLabel={p.add}
                    disabled={offline || !add || busy !== null}
                    onClick={() => void addOne(x)}
                  >
                    {p.add}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {state === 'ready' && next && (
          <div>
            <Button variant="secondary" onClick={() => void run(next)}>
              {p.more}
            </Button>
          </div>
        )}
      </div>
    </Drawer>
  );
}
