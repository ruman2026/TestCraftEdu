'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { ErrorState, EmptyState } from '@/components/ui/messages';
import { TextField } from '@/components/ui/text-field';
import {
  modelTestSettingsSchema,
  type ModelTestEditorDTO,
  type PickerFiltersDTO,
  type PickerPageDTO,
} from '@/dto/admin/model-tests';
import { fmt, formatCount, type Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { dhakaLocalToIso, isoToDhakaLocal } from '@/lib/exams/dhaka-time';
import { useOnline } from '@/lib/use-online';
import type { ModelTestActionResponse } from '@/app/admin/model-tests/actions';
import { QuestionPickerDrawer, type PickerSearch } from './picker-drawer';
import { PublishModelTestDialog } from './publish-dialog';
import { StatusChip } from './status-chip';

// ADM-24 Model test editor (PRD C.9, G.1, G.12). Settings and the question list change only while DRAFT; "প্রশ্ন যোগ
// করো" opens OV-42, "প্রকাশ করো" opens OV-43. After publishing the page is read-only except Close / Archive. The server
// actions authorize and validate again; nothing here is a security boundary.

export interface EditorActions {
  update: (input: { examId: string; settings: unknown }) => Promise<ModelTestActionResponse>;
  add: (input: { examId: string; publicCodes: string[] }) => Promise<ModelTestActionResponse>;
  remove: (input: { examId: string; publicCode: string }) => Promise<ModelTestActionResponse>;
  move: (input: {
    examId: string;
    publicCode: string;
    direction: 'up' | 'down';
  }) => Promise<ModelTestActionResponse>;
  publish: (input: { examId: string }) => Promise<ModelTestActionResponse>;
  close: (input: { examId: string }) => Promise<ModelTestActionResponse>;
  archive: (input: { examId: string }) => Promise<ModelTestActionResponse>;
  search: PickerSearch;
}

export type EditorStatus = 'success' | 'loading' | 'error' | 'offline';

interface Form {
  title: string;
  duration: string;
  marks: string;
  negative: string;
  windowStart: string;
  windowEnd: string;
  release: string;
  maxAttempts: string;
  ranked: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  premium: boolean;
}

const toForm = (s: ModelTestEditorDTO['settings']): Form => ({
  title: s.title,
  duration: String(s.durationMinutes),
  marks: String(s.marksPerCorrect),
  negative: String(s.negativeMarksPerWrong),
  windowStart: isoToDhakaLocal(s.windowStartAt),
  windowEnd: isoToDhakaLocal(s.windowEndAt),
  release: isoToDhakaLocal(s.resultReleaseAt),
  maxAttempts: String(s.maxAttemptsPerUser),
  ranked: s.ranked,
  shuffleQuestions: s.shuffleQuestions,
  shuffleOptions: s.shuffleOptions,
  premium: s.requiredFeature === 'MODEL_TEST_ACCESS',
});

/** The form as the server schema wants it; `null` = some value cannot be read. */
function toSettings(f: Form) {
  const ws = dhakaLocalToIso(f.windowStart);
  const we = dhakaLocalToIso(f.windowEnd);
  const rr = dhakaLocalToIso(f.release);
  if (ws === undefined || we === undefined || rr === undefined) return null;
  const parsed = modelTestSettingsSchema.safeParse({
    title: f.title,
    durationMinutes: Number(f.duration),
    marksPerCorrect: Number(f.marks),
    negativeMarksPerWrong: Number(f.negative),
    ranked: f.ranked,
    shuffleQuestions: f.shuffleQuestions,
    shuffleOptions: f.shuffleOptions,
    maxAttemptsPerUser: Number(f.maxAttempts),
    windowStartAt: ws,
    windowEndAt: we,
    resultReleaseAt: rr,
    requiredFeature: f.premium ? 'MODEL_TEST_ACCESS' : null,
  });
  return parsed.success ? parsed.data : null;
}

function Check({
  label,
  helper,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  helper?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-12 items-start gap-3 py-2">
      <input
        type="checkbox"
        className="mt-1 size-5 shrink-0"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="flex flex-col">
        <span className="text-ui text-ink">{label}</span>
        {helper && <span className="text-caption text-ink-muted">{helper}</span>}
      </span>
    </label>
  );
}

export function ModelTestEditorView({
  t,
  user,
  nav,
  data,
  filters,
  actions,
  signOutAction,
  status = 'success',
  referenceId,
  overlay,
  pickerPreview,
  publishError,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  data: ModelTestEditorDTO;
  filters: PickerFiltersDTO;
  actions?: EditorActions;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  status?: EditorStatus;
  referenceId?: string;
  /** Gallery: open an overlay on first render. */
  overlay?: 'picker' | 'publish';
  pickerPreview?: PickerPageDTO | 'loading' | 'error';
  publishError?: string;
}) {
  const m = t.modelTestsAdmin;
  const e = m.editor;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const draft = data.status === 'DRAFT';
  const [form, setForm] = useState<Form>(toForm(data.settings));
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(false);
  const [picker, setPicker] = useState(overlay === 'picker');
  const [publishing, setPublishing] = useState(overlay === 'publish');
  const [publishMsg, setPublishMsg] = useState(publishError ?? '');
  const [pending, start] = useTransition();

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((p) => ({ ...p, [k]: v }));
    setDirty(true);
    setSaved(false);
  };
  const errText = (r: Extract<ModelTestActionResponse, { ok: false }>) =>
    fmt(m.errors[r.error] ?? m.errors.failed, { codes: (r.codes ?? []).join(', ') });

  const act = (job: () => Promise<ModelTestActionResponse> | undefined, then?: () => void) =>
    start(async () => {
      setMessage('');
      try {
        const r = await job();
        if (!r) return;
        if (r.ok) {
          then?.();
          router.refresh();
        } else setMessage(errText(r));
      } catch {
        setMessage(m.errors.failed);
      }
    });

  const save = () => {
    const settings = toSettings(form);
    if (!settings) return setMessage(m.errors.invalid);
    act(
      () => actions?.update({ examId: data.id, settings }),
      () => {
        setDirty(false);
        setSaved(true);
      },
    );
  };
  const publish = () => {
    if (dirty) return setPublishMsg(e.confirmDiscard);
    setPublishMsg('');
    start(async () => {
      try {
        const r = await actions?.publish({ examId: data.id });
        if (!r) return;
        if (r.ok) {
          setPublishing(false);
          router.refresh();
        } else setPublishMsg(errText(r));
      } catch {
        setPublishMsg(m.errors.failed);
      }
    });
  };

  const ineligibleCount = data.questions.filter((q) => !q.eligible).length;
  const off = offline || !actions;

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/model-tests"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[860px] flex-col gap-6" data-testid="model-test-editor">
        <div className="flex flex-col gap-2">
          <Link href="/admin/model-tests" className="text-ui text-brand underline">
            {e.back}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-title text-ink desktop:text-display">{data.settings.title}</h1>
            <StatusChip t={t} status={data.status} />
          </div>
          {data.attemptCount > 0 && (
            <p className="num text-caption text-ink-muted">
              {fmt(e.attempts, { n: formatCount(data.attemptCount, 'bn') })}
            </p>
          )}
        </div>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {message && (
          <p role="alert" className="text-ui text-danger-text" data-testid="editor-message">
            {message}
          </p>
        )}

        {status === 'loading' && (
          <DelayedSkeleton label={m.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-48" />
              <Skeleton className="h-40" />
            </div>
          </DelayedSkeleton>
        )}
        {status === 'error' && (
          <ErrorState
            message={m.failed}
            referenceLabel={m.reference}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={() => router.refresh()}>
                {t.common.retry}
              </Button>
            }
          />
        )}

        {(status === 'success' || status === 'offline') && (
          <>
            <section className="flex flex-col gap-3" aria-labelledby="mt-settings">
              <h2 id="mt-settings" className="text-section text-ink">
                {e.settings}
              </h2>
              {!draft && <Banner tone="info">{e.locked}</Banner>}
              <form
                className="flex flex-col gap-3"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  save();
                }}
              >
                <fieldset disabled={!draft} className="flex flex-col gap-3 disabled:opacity-80">
                  <TextField
                    label={e.title}
                    value={form.title}
                    maxLength={160}
                    onChange={(ev) => set('title', ev.target.value)}
                  />
                  <div className="grid grid-cols-1 gap-3 tablet:grid-cols-3">
                    <TextField
                      label={e.duration}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={600}
                      value={form.duration}
                      onChange={(ev) => set('duration', ev.target.value)}
                    />
                    <TextField
                      label={e.marks}
                      type="number"
                      inputMode="decimal"
                      step="0.25"
                      min={0}
                      value={form.marks}
                      onChange={(ev) => set('marks', ev.target.value)}
                    />
                    <TextField
                      label={e.negative}
                      type="number"
                      inputMode="decimal"
                      step="0.25"
                      min={0}
                      value={form.negative}
                      onChange={(ev) => set('negative', ev.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
                    <TextField
                      label={e.windowStart}
                      type="datetime-local"
                      value={form.windowStart}
                      onChange={(ev) => set('windowStart', ev.target.value)}
                    />
                    <TextField
                      label={e.windowEnd}
                      type="datetime-local"
                      value={form.windowEnd}
                      helper={e.windowHelper}
                      onChange={(ev) => set('windowEnd', ev.target.value)}
                    />
                  </div>
                  <TextField
                    label={e.release}
                    type="datetime-local"
                    value={form.release}
                    helper={e.releaseHelper}
                    onChange={(ev) => set('release', ev.target.value)}
                  />
                  <TextField
                    label={e.maxAttempts}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    value={form.maxAttempts}
                    onChange={(ev) => set('maxAttempts', ev.target.value)}
                  />
                  <Check
                    label={e.ranked}
                    helper={e.rankedHelper}
                    checked={form.ranked}
                    disabled={!draft}
                    onChange={(v) => set('ranked', v)}
                  />
                  <Check
                    label={e.shuffleQuestions}
                    checked={form.shuffleQuestions}
                    disabled={!draft}
                    onChange={(v) => set('shuffleQuestions', v)}
                  />
                  <Check
                    label={e.shuffleOptions}
                    checked={form.shuffleOptions}
                    disabled={!draft}
                    onChange={(v) => set('shuffleOptions', v)}
                  />
                  <Check
                    label={e.premium}
                    helper={e.premiumHelper}
                    checked={form.premium}
                    disabled={!draft}
                    onChange={(v) => set('premium', v)}
                  />
                </fieldset>
                {draft && (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      type="submit"
                      loading={pending}
                      loadingLabel={e.saving}
                      disabled={off || !dirty}
                    >
                      {e.save}
                    </Button>
                    {saved && (
                      <span role="status" className="text-ui text-success-text">
                        {e.saved}
                      </span>
                    )}
                  </div>
                )}
              </form>
            </section>

            <section className="flex flex-col gap-3" aria-labelledby="mt-questions">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="mt-questions" className="text-section text-ink">
                  {e.questionsTitle}{' '}
                  <span className="num text-ui text-ink-muted">
                    ({formatCount(data.questions.length, 'bn')})
                  </span>
                </h2>
                {draft && (
                  <Button variant="secondary" disabled={off} onClick={() => setPicker(true)}>
                    {e.addQuestions}
                  </Button>
                )}
              </div>
              {data.questions.length === 0 ? (
                <EmptyState message={e.noQuestions} />
              ) : (
                <ol
                  className="flex flex-col divide-y divide-hairline border-y border-hairline"
                  data-testid="editor-questions"
                >
                  {data.questions.map((q, i) => {
                    const nextQ = data.questions[i + 1];
                    const inBlock = q.stimulusGroupId !== null;
                    return (
                      <li
                        key={q.publicCode}
                        className="flex flex-col gap-2 py-3"
                        data-testid="editor-question"
                        data-block={q.stimulusGroupId ?? undefined}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="num text-caption text-ink-muted">
                            {formatCount(q.position, 'bn')}
                          </span>
                          <Link
                            href={`/admin/questions/${q.publicCode}`}
                            className="num text-ui text-brand underline"
                          >
                            {q.publicCode}
                          </Link>
                          <span className="num text-caption text-ink-muted">
                            {fmt(e.version, { n: formatCount(q.pinnedVersionNo, 'bn') })}
                          </span>
                          {q.examOnly && (
                            <span className="rounded-pill bg-warning-tint px-2 py-0.5 text-caption text-warning-text">
                              {e.examOnly}
                            </span>
                          )}
                          {inBlock && (
                            <span className="rounded-pill bg-tint px-2 py-0.5 text-caption text-ink-muted">
                              {e.block}
                            </span>
                          )}
                        </div>
                        <p className="line-clamp-2 text-ui text-ink">{q.excerpt}</p>
                        {q.chapterLabel && (
                          <p className="text-caption text-ink-muted">{q.chapterLabel}</p>
                        )}
                        {q.outdated && draft && (
                          <p className="text-caption text-warning-text">{e.outdated}</p>
                        )}
                        {!q.eligible && (
                          <p role="alert" className="text-caption text-danger-text">
                            {e.ineligible}
                          </p>
                        )}
                        {draft && (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="ghost"
                              disabled={off || pending || i === 0}
                              onClick={() =>
                                act(() =>
                                  actions?.move({
                                    examId: data.id,
                                    publicCode: q.publicCode,
                                    direction: 'up',
                                  }),
                                )
                              }
                            >
                              {e.moveUp}
                            </Button>
                            <Button
                              variant="ghost"
                              disabled={off || pending || !nextQ}
                              onClick={() =>
                                act(() =>
                                  actions?.move({
                                    examId: data.id,
                                    publicCode: q.publicCode,
                                    direction: 'down',
                                  }),
                                )
                              }
                            >
                              {e.moveDown}
                            </Button>
                            <Button
                              variant="ghost"
                              disabled={off || pending}
                              onClick={() =>
                                act(() =>
                                  actions?.remove({ examId: data.id, publicCode: q.publicCode }),
                                )
                              }
                            >
                              {e.remove}
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            <div className="flex flex-col gap-3 tablet:flex-row">
              {draft && (
                <Button
                  disabled={off || pending || data.questions.length === 0 || ineligibleCount > 0}
                  onClick={() => {
                    setPublishMsg(dirty ? e.confirmDiscard : '');
                    setPublishing(true);
                  }}
                >
                  {e.publish}
                </Button>
              )}
              {data.status === 'PUBLISHED' && (
                <Button
                  variant="secondary"
                  disabled={off || pending}
                  onClick={() => act(() => actions?.close({ examId: data.id }))}
                >
                  {e.close}
                </Button>
              )}
              {(data.status === 'DRAFT' || data.status === 'CLOSED') && (
                <Button
                  variant="ghost"
                  disabled={off || pending}
                  onClick={() => act(() => actions?.archive({ examId: data.id }))}
                >
                  {e.archive}
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      {picker && (
        <QuestionPickerDrawer
          t={t}
          examId={data.id}
          filters={filters}
          {...(actions ? { search: actions.search, add: actions.add } : {})}
          offline={offline}
          {...(pickerPreview ? { preview: pickerPreview } : {})}
          onClose={(changed) => {
            setPicker(false);
            if (changed) router.refresh();
          }}
        />
      )}
      <PublishModelTestDialog
        t={t}
        data={data}
        open={publishing}
        working={pending}
        error={publishMsg}
        offline={offline}
        onConfirm={publish}
        onClose={() => setPublishing(false)}
      />
    </AdminShell>
  );
}
