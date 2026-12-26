'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import type { EditorDTO, SourceOptionDTO } from '@/dto/admin/editor';
import type { FilterOptionsDTO } from '@/dto/admin/questions';
import type { NavItem } from '@/lib/admin-nav';
import { isDirty, toContent, toForm, type QuestionForm } from '@/lib/questions/form-model';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { richLabels } from '@/components/question/question-view';
import { Rich } from '@/components/question/rich';
import { Banner } from '@/components/ui/banner';
import { Button, buttonClass } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { Tabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { QuestionStatusChip } from '@/components/admin/questions/badges';
import { ContentForm } from './content-form';
import { PreviewPane } from './preview-pane';
import { KeyChangeDialog, SaveDialog, type SaveChoice } from './save-dialogs';
import { AppearancesPanel, FamilyPanel, MappingsPanel } from './side-panels';
import type {
  CompareResponse,
  EditorResult,
  FieldIssueDTO,
  LinkResult,
  PreviewResponse,
  SaveInput,
} from './types';
import { usePreview } from './use-preview';
import { VersionsPanel } from './versions-panel';

export type EditorViewStatus = 'success' | 'loading' | 'error' | 'offline';

/** Gallery only: which tab and overlay the first render shows. */
export interface EditorGalleryPreview {
  tab?: 'content' | 'mappings' | 'appearances' | 'family' | 'versions' | 'reports' | 'audit';
  overlay?: 'save' | 'key' | 'conflict';
  /** Submitted exams affected, shown by the OV-22 sheet (default 4). */
  keyImpact?: number;
  versions?: ComponentProps<typeof VersionsPanel>['preview'];
  /** Server-rendered preview HTML to show without calling the server. */
  html?: Record<string, string>;
  issues?: FieldIssueDTO[];
}

/** What the editor calls on the server. Every callback is optional so the preview gallery can run without a backend. */
export interface EditorActions {
  preview?: (content: import('@hsc/content-format').QuestionContent) => Promise<PreviewResponse>;
  save?: (input: SaveInput) => Promise<EditorResult>;
  restore?: (input: Record<string, unknown>) => Promise<EditorResult>;
  compare?: (input: { publicCode: string; from: number; to: number }) => Promise<CompareResponse>;
  meta?: (input: Record<string, unknown>) => Promise<EditorResult>;
  transition?: (input: {
    publicCode: string;
    action: 'publish' | 'unpublish' | 'archive' | 'restore';
  }) => Promise<EditorResult>;
  mapping?: (input: Record<string, unknown>) => Promise<LinkResult>;
  appearance?: (input: Record<string, unknown>) => Promise<LinkResult>;
  family?: (input: Record<string, unknown>) => Promise<LinkResult>;
}

const RIGHTS = [
  'UNKNOWN',
  'ORIGINAL',
  'OFFICIAL_EXAM_PAPER',
  'LICENSED',
  'TEACHER_OWNED',
  'THIRD_PARTY_UNLICENSED',
] as const;
const SOURCES = [
  'BOARD_PAPER',
  'UNIVERSITY_PAPER',
  'TEXTBOOK',
  'GUIDE_BOOK',
  'TEST_PAPER',
  'TEAM_ORIGINAL',
  'OTHER',
] as const;

// ───────── rights and source (not content: no new version, PRD E.2) ─────────

function MetaCard({
  t,
  dto,
  canManage,
  onMeta,
  onChanged,
}: {
  t: Dict;
  dto: EditorDTO;
  canManage: boolean;
  onMeta?: EditorActions['meta'];
  onChanged: () => void;
}) {
  const m = t.contentAdmin.editor.meta;
  const [rights, setRights] = useState(dto.rights.status);
  const [source, setSource] = useState(dto.rights.sourceType ?? '');
  const [note, setNote] = useState(dto.rights.sourceNote ?? '');
  const [examOnly, setExamOnly] = useState(dto.examOnly);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  async function save() {
    if (!onMeta || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await onMeta({
        publicCode: dto.publicCode,
        rightsStatus: rights,
        sourceType: source === '' ? null : source,
        sourceNote: note.trim() === '' ? null : note.trim(),
        ...(canManage && examOnly !== dto.examOnly ? { examOnly } : {}),
      });
      if (r.ok) {
        setMsg({ tone: 'success', text: m.saved });
        onChanged();
      } else
        setMsg({
          tone: 'error',
          text:
            r.error === 'forbidden'
              ? t.contentAdmin.editor.save.forbidden
              : t.contentAdmin.editor.save.failed,
        });
    } catch {
      setMsg({ tone: 'error', text: t.contentAdmin.editor.save.failed });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label={m.title}
      className="flex flex-col gap-3 rounded-control border border-hairline p-3"
    >
      <h2 className="text-ui text-ink">{m.title}</h2>
      <p className="text-caption text-ink-muted">{m.hint}</p>
      <SelectField
        label={m.rightsStatus}
        value={rights}
        onChange={(e) => setRights(e.target.value)}
        options={RIGHTS.map((v) => ({ value: v, label: t.contentAdmin.list.rights[v] }))}
      />
      <SelectField
        label={m.sourceType}
        value={source}
        onChange={(e) => setSource(e.target.value)}
        options={[
          { value: '', label: '—' },
          ...SOURCES.map((v) => ({ value: v, label: t.contentAdmin.list.source[v] })),
        ]}
      />
      <TextField
        label={m.sourceNote}
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
      />
      <label className="flex min-h-11 items-center gap-3 text-ui text-ink">
        <input
          type="checkbox"
          checked={examOnly}
          disabled={!canManage}
          onChange={(e) => setExamOnly(e.target.checked)}
          className="size-6 accent-[var(--color-brand)]"
        />
        <span>
          {m.examOnly}
          {!canManage && (
            <span className="block text-caption text-ink-muted">{m.examOnlyLocked}</span>
          )}
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={busy || !onMeta} onClick={() => void save()}>
          {busy ? t.common.working : m.save}
        </Button>
        {msg && (
          <span
            role="status"
            className={
              msg.tone === 'error' ? 'text-ui text-danger-text' : 'text-ui text-success-text'
            }
          >
            {msg.text}
          </span>
        )}
      </div>
    </section>
  );
}

// ───────── the page body ─────────

export type EditorBanner = {
  tone: 'success' | 'warning' | 'error';
  text: string;
  conflict?: boolean;
};

function EditorBody({
  t,
  dto,
  options,
  sources,
  fromReports,
  canPublish,
  canManage,
  actions,
  onChanged,
  online,
  banner,
  setBanner,
  preview: gallery,
}: {
  t: Dict;
  dto: EditorDTO;
  options: FilterOptionsDTO;
  sources: SourceOptionDTO[];
  fromReports: boolean;
  canPublish: boolean;
  canManage: boolean;
  actions: EditorActions;
  onChanged: () => void;
  online: boolean;
  /** Lives in the parent: the body remounts on every new version, and the success banner must outlive that. */
  banner: EditorBanner | null;
  setBanner: (b: EditorBanner | null) => void;
  preview: EditorGalleryPreview | undefined;
}) {
  const e = t.contentAdmin.editor;
  const [form, setForm] = useState<QuestionForm>(() => toForm(dto.content));
  const dirty = useMemo(() => isDirty(dto.content, form), [dto.content, form]);
  const content = useMemo(() => toContent(dto.content, form), [dto.content, form]);
  const preview = usePreview(
    content,
    actions.preview,
    online,
    gallery?.html ? { html: gallery.html, issues: gallery.issues ?? [] } : undefined,
  );
  const [serverIssues, setServerIssues] = useState<FieldIssueDTO[]>([]);
  const issues = serverIssues.length > 0 ? serverIssues : preview.issues;
  const [saveOpen, setSaveOpen] = useState(gallery?.overlay === 'save');
  const [keyImpact, setKeyImpact] = useState<number | null>(
    gallery?.overlay === 'key' ? (gallery.keyImpact ?? 4) : null,
  );
  const [choice, setChoice] = useState<SaveChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const openReports = fromReports
    ? (dto.reports?.filter((r) => r.status === 'OPEN' || r.status === 'IN_REVIEW').length ?? 0)
    : null;
  const labels = richLabels({
    scrollMath: t.questions.preview.scrollMath,
    scrollTable: t.questions.preview.scrollTable,
  });

  // A refreshed page (new version saved elsewhere) must not be clobbered silently, and unsaved text must not vanish.
  useEffect(() => {
    if (!dirty) return;
    const warn = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function change(next: QuestionForm) {
    setServerIssues([]);
    setBanner(null);
    setForm(next);
  }

  async function save(c: SaveChoice, confirmKey: boolean) {
    if (!actions.save || busy) return;
    setBusy(true);
    setDialogError(null);
    try {
      const r = await actions.save({
        publicCode: dto.publicCode,
        content,
        changeKind: c.kind,
        changeNote: c.note,
        expectedVersionNo: dto.latestVersionNo,
        ...(confirmKey ? { confirmAnswerKeyChange: true } : {}),
        ...(c.closeReports ? { closeReports: true } : {}),
      });
      if (r.ok) {
        setSaveOpen(false);
        setKeyImpact(null);
        setChoice(null);
        const closed = r.reportsClosed ?? 0;
        setBanner({
          tone: 'success',
          text:
            fmt(e.save.saved, { n: String(r.versionNo ?? '') }) +
            (closed > 0 ? ` · ${closed}` : ''),
        });
        onChanged();
      } else if (r.error === 'answer_key_changed') {
        setChoice(c);
        setSaveOpen(false);
        setKeyImpact(r.impact ?? 0);
      } else if (r.error === 'version_conflict') {
        setSaveOpen(false);
        setKeyImpact(null);
        setBanner({ tone: 'warning', text: e.save.conflict, conflict: true });
      } else if (r.error === 'invalid') {
        setSaveOpen(false);
        setKeyImpact(null);
        setServerIssues(r.issues ?? []);
        setBanner({ tone: 'error', text: e.save.invalid });
      } else {
        setDialogError(
          r.error === 'forbidden'
            ? e.save.forbidden
            : r.error === 'not_found'
              ? e.save.notFound
              : e.save.failed,
        );
      }
    } catch {
      setDialogError(e.save.failed);
    } finally {
      setBusy(false);
    }
  }

  async function transition(action: 'publish' | 'unpublish' | 'archive' | 'restore') {
    if (!actions.transition || busy) return;
    setBusy(true);
    try {
      const r = await actions.transition({ publicCode: dto.publicCode, action });
      if (r.ok) {
        setBanner({ tone: 'success', text: e.actions.done });
        onChanged();
      } else
        setBanner({
          tone: 'error',
          text:
            r.error === 'not_publishable'
              ? e.actions.notPublishable
              : r.error === 'verification_required'
                ? r.issues?.[0]?.code === 'requireExplanationToPublish'
                  ? e.actions.verificationExplanation
                  : r.issues?.[0]?.code === 'requireChapterMappingToPublish'
                    ? e.actions.verificationMapping
                    : e.actions.verificationRequired
                : r.error === 'invalid_transition'
                  ? e.actions.invalidTransition
                  : r.error === 'forbidden'
                    ? e.save.forbidden
                    : e.save.failed,
        });
    } catch {
      setBanner({ tone: 'error', text: e.save.failed });
    } finally {
      setBusy(false);
    }
  }

  const lifecycle = canPublish && (
    <div className="flex flex-wrap gap-2">
      {(dto.status === 'DRAFT' || dto.status === 'HIDDEN_PENDING_REVIEW') && (
        <Button disabled={busy || dirty} onClick={() => void transition('publish')}>
          {e.actions.publish}
        </Button>
      )}
      {dto.status === 'PUBLISHED' && (
        <Button variant="secondary" disabled={busy} onClick={() => void transition('unpublish')}>
          {e.actions.unpublish}
        </Button>
      )}
      {dto.status !== 'ARCHIVED' && (
        <Button variant="ghost" disabled={busy} onClick={() => void transition('archive')}>
          {e.actions.archive}
        </Button>
      )}
      {dto.status === 'ARCHIVED' && (
        <Button variant="secondary" disabled={busy} onClick={() => void transition('restore')}>
          {e.actions.restore}
        </Button>
      )}
    </div>
  );

  const contentTab = (
    <div className="grid grid-cols-1 gap-6 desktop:grid-cols-2" data-testid="editor-content-tab">
      <div className="flex flex-col gap-4">
        {dto.stimulus && (
          <section className="flex flex-col gap-2 rounded-control border border-hairline p-3">
            <h2 className="text-ui text-ink">
              {e.form.stimulus}
              {dto.stimulus.titleBn ? ` · ${dto.stimulus.titleBn}` : ''}
            </h2>
            <Rich html={dto.stimulus.bodyHtml} labels={labels} />
          </section>
        )}
        <ContentForm t={t} form={form} onChange={change} issues={issues} />
        <MetaCard
          t={t}
          dto={dto}
          canManage={canManage}
          onMeta={actions.meta}
          onChanged={onChanged}
        />
      </div>
      <div className="desktop:sticky desktop:top-4 desktop:self-start">
        <PreviewPane t={t} form={form} html={preview.html} issues={issues} state={preview.state} />
      </div>
    </div>
  );

  const items = [
    { id: 'content', title: e.tabs.content, panel: contentTab },
    {
      id: 'mappings',
      title: e.tabs.mappings,
      panel: (
        <MappingsPanel
          t={t}
          publicCode={dto.publicCode}
          mappings={dto.mappings}
          options={options}
          canEdit
          {...(actions.mapping ? { onAction: actions.mapping } : {})}
          onChanged={onChanged}
        />
      ),
    },
    {
      id: 'appearances',
      title: e.tabs.appearances,
      panel: (
        <AppearancesPanel
          t={t}
          publicCode={dto.publicCode}
          appearances={dto.appearances}
          sources={sources}
          canEdit
          {...(actions.appearance ? { onAction: actions.appearance } : {})}
          onChanged={onChanged}
        />
      ),
    },
    {
      id: 'family',
      title: e.tabs.family,
      panel: (
        <FamilyPanel
          t={t}
          publicCode={dto.publicCode}
          family={dto.family}
          canEdit
          {...(actions.family ? { onAction: actions.family } : {})}
          onChanged={onChanged}
        />
      ),
    },
    {
      id: 'versions',
      title: e.tabs.versions,
      panel: (
        <VersionsPanel
          t={t}
          publicCode={dto.publicCode}
          versions={dto.versions}
          latestVersionNo={dto.latestVersionNo}
          canEdit
          {...(actions.compare ? { onCompare: actions.compare } : {})}
          {...(actions.restore ? { onRestore: actions.restore } : {})}
          onDone={(text) => {
            setBanner({ tone: 'success', text });
            onChanged();
          }}
          {...(gallery?.versions ? { preview: gallery.versions } : {})}
        />
      ),
    },
    ...(dto.reports
      ? [
          {
            id: 'reports',
            title: e.tabs.reports,
            panel: (
              <section aria-label={e.reports.title} className="flex flex-col gap-3">
                <h2 className="text-ui text-ink">{e.reports.title}</h2>
                {dto.reports.length === 0 ? (
                  <p className="text-ui text-ink-muted">{e.reports.none}</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
                    {dto.reports.map((r) => (
                      <li key={r.id} className="flex flex-col gap-1 py-3 text-ui">
                        <span className="text-ink">
                          {t.student.reports.category[
                            r.category as keyof typeof t.student.reports.category
                          ] ?? r.category}
                          {' · '}
                          {t.student.reports.status[
                            r.status as keyof typeof t.student.reports.status
                          ] ?? r.status}{' '}
                          <span className="text-caption text-ink-muted">
                            {fmt(e.reports.versionLabel, { n: String(r.versionNo) })}
                          </span>
                        </span>
                        {r.comment && (
                          <span className="text-caption text-ink-muted">{r.comment}</span>
                        )}
                        <span className="num text-caption text-ink-subtle">
                          {r.createdAt.slice(0, 10)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href="/admin/reports" className={buttonClass('secondary')}>
                  {e.reports.goQueue}
                </Link>
              </section>
            ),
          },
        ]
      : []),
    {
      id: 'audit',
      title: e.tabs.audit,
      panel: (
        <section aria-label={e.audit.title} className="flex flex-col gap-3">
          <h2 className="text-ui text-ink">{e.audit.title}</h2>
          {dto.audit.length === 0 ? (
            <p className="text-ui text-ink-muted">{e.audit.none}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
              {dto.audit.map((a, i) => (
                <li
                  key={i}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-ui"
                >
                  <span className="text-ink">
                    <span className="num">{a.action}</span> · {a.actorName}
                  </span>
                  <span className="num text-caption text-ink-subtle">
                    {a.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Link
            href={`/admin/questions/${dto.publicCode}`}
            className="text-ui text-brand underline"
          >
            {e.back}
          </Link>
          <span className="num text-ui text-ink">{dto.publicCode}</span>
          <QuestionStatusChip t={t} status={dto.status} />
          <span className="num text-caption text-ink-muted">v{dto.currentVersionNo}</span>
        </div>
        {lifecycle}
      </div>
      {fromReports && <Banner tone="info">{e.fromReports}</Banner>}
      {banner && (
        <Banner
          tone={banner.tone}
          action={
            banner.conflict ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setBanner(null);
                  onChanged();
                }}
              >
                {e.save.conflictOpen}
              </Button>
            ) : undefined
          }
        >
          {banner.text}
        </Banner>
      )}
      <Tabs label={e.title} items={items} {...(gallery?.tab ? { initialId: gallery.tab } : {})} />

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-hairline bg-surface p-3">
        {dirty && (
          <span role="status" className="text-ui text-warning-text">
            {e.save.unsaved}
          </span>
        )}
        <Button
          disabled={busy || !online || !actions.save}
          onClick={() => {
            if (!dirty) setBanner({ tone: 'warning', text: e.save.noChange });
            else {
              setDialogError(null);
              setSaveOpen(true);
            }
          }}
        >
          {e.save.button}
        </Button>
      </div>

      <SaveDialog
        t={t}
        open={saveOpen}
        live={dto.status === 'PUBLISHED'}
        openReports={openReports}
        busy={busy}
        error={dialogError}
        onClose={() => {
          setSaveOpen(false);
          setDialogError(null);
        }}
        onConfirm={(c) => void save(c, false)}
      />
      <KeyChangeDialog
        t={t}
        open={keyImpact !== null}
        impact={keyImpact ?? 0}
        busy={busy}
        error={dialogError}
        onBack={() => {
          setKeyImpact(null);
          setChoice(null);
          setDialogError(null);
        }}
        onConfirm={() => choice && void save(choice, true)}
      />
    </div>
  );
}

/** ADM-09 question editor (PRD J.3, J.4): content form + live preview, mappings, appearances, family, versions, audit. */
export function QuestionEditorView({
  t,
  user,
  nav,
  status,
  dto,
  options,
  sources,
  fromReports = false,
  canPublish = true,
  canManage = false,
  actions = {},
  referenceId,
  signOutAction,
  onRetry,
  onChanged,
  preview,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: EditorViewStatus;
  dto: EditorDTO | null;
  options: FilterOptionsDTO;
  sources: SourceOptionDTO[];
  /** Opened from the reports queue (`?from=reports`): offers to close the open reports as Fixed on save. */
  fromReports?: boolean;
  /** `question.publish`: publish, unpublish, archive and restore buttons. */
  canPublish?: boolean;
  /** `question.manage` (Content Admin): the exam-only switch. */
  canManage?: boolean;
  actions?: EditorActions;
  referenceId?: string;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onRetry?: () => void;
  /** Reload the data after a write. The page default is `router.refresh()`. */
  onChanged?: () => void;
  preview?: EditorGalleryPreview;
}) {
  const router = useRouter();
  const online = useOnline();
  const offline = status === 'offline' || !online;
  const refresh = onChanged ?? (() => router.refresh());
  const [banner, setBanner] = useState<EditorBanner | null>(() =>
    preview?.overlay === 'conflict'
      ? { tone: 'warning', text: t.contentAdmin.editor.save.conflict, conflict: true }
      : null,
  );

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/questions"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[1180px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{t.contentAdmin.editor.title}</h1>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {status === 'loading' && (
          <DelayedSkeleton label={t.common.working} delayMs={0}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-12" />
              <Skeleton className="h-40" />
              <Skeleton className="h-40" />
            </div>
          </DelayedSkeleton>
        )}
        {status === 'error' && (
          <ErrorState
            message={t.system.error.title}
            referenceLabel={t.common.reference}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={onRetry}>
                {t.common.retry}
              </Button>
            }
          />
        )}
        {(status === 'success' || status === 'offline') &&
          (dto ? (
            <EditorBody
              key={`${dto.publicCode}:${dto.latestVersionNo}`}
              t={t}
              dto={dto}
              options={options}
              sources={sources}
              fromReports={fromReports}
              canPublish={canPublish}
              canManage={canManage}
              actions={actions}
              onChanged={refresh}
              online={!offline}
              banner={banner}
              setBanner={setBanner}
              preview={preview}
            />
          ) : (
            <EmptyState message={t.contentAdmin.editor.save.notFound} />
          ))}
      </div>
    </AdminShell>
  );
}
