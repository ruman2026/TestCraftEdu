'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { Dict } from '@/i18n';
import type { QuestionContent } from '@hsc/content-format';
import type { FilterOptionsDTO } from '@/dto/admin/questions';
import type { NavItem } from '@/lib/admin-nav';
import { emptyForm, toContent, type QuestionForm } from '@/lib/questions/form-model';
import { useOnline } from '@/lib/use-online';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { ContentForm } from './content-form';
import { PreviewPane } from './preview-pane';
import { RichTextarea } from './rich-textarea';
import type { EditorResult, FieldIssueDTO, PreviewResponse } from './types';
import { usePreview } from './use-preview';

export interface NewQuestionInput {
  content: QuestionContent;
  stimulus?:
    | { kind: 'new'; titleBn?: string | null; body: string }
    | { kind: 'join'; publicCode: string }
    | null;
  mapping?: { chapterId: string; topicId?: string | null } | null;
}

type Passage = 'none' | 'new' | 'join';

/**
 * ADM-10 new question (PRD J.3): choose MCQ or creative question, fill the same form as ADM-09, optionally start or
 * join a passage (MCQ) and pick a first chapter. Saving always creates a DRAFT; publishing happens from ADM-09.
 */
export function NewQuestionView({
  t,
  user,
  nav,
  options,
  signOutAction,
  onPreview,
  onCreate,
  onCreated,
  offline: offlineProp = false,
  preview: gallery,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  options: FilterOptionsDTO;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  onPreview?: (content: QuestionContent) => Promise<PreviewResponse>;
  onCreate?: (input: NewQuestionInput) => Promise<EditorResult>;
  /** After a successful create. The page default goes to the editor of the new question. */
  onCreated?: (publicCode: string) => void;
  /** Show the offline banner and block saving (gallery state; the real page also follows the browser). */
  offline?: boolean;
  /** Gallery only: start on a kind and passage choice, with preview HTML. */
  preview?: {
    kind?: 'MCQ' | 'CQ';
    passage?: 'none' | 'new' | 'join';
    html?: Record<string, string>;
    error?: boolean;
  };
}) {
  const router = useRouter();
  const online = useOnline() && !offlineProp;
  const e = t.contentAdmin.editor;
  const f = e.form;
  const [kind, setKind] = useState<'MCQ' | 'CQ'>(gallery?.kind ?? 'MCQ');
  const [form, setForm] = useState<QuestionForm>(() => emptyForm(gallery?.kind ?? 'MCQ'));
  const [passage, setPassage] = useState<Passage>(gallery?.passage ?? 'none');
  const [passageTitle, setPassageTitle] = useState('');
  const [passageBody, setPassageBody] = useState('');
  const [passageCode, setPassageCode] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'error' | 'success'; text: string } | null>(
    gallery?.error ? { tone: 'error', text: e.save.failed } : null,
  );
  const [serverIssues, setServerIssues] = useState<FieldIssueDTO[]>([]);

  const content = useMemo(() => toContent(null, form), [form]);
  const preview = usePreview(
    content,
    onPreview,
    online,
    gallery?.html ? { html: gallery.html, issues: [] } : undefined,
  );
  const issues = serverIssues.length > 0 ? serverIssues : preview.issues;
  const paper = new Map(options.papers.map((p) => [p.id, p.nameBn]));
  const topics = options.topics.filter((x) => x.chapterId === chapterId);

  const passageOk =
    kind === 'CQ' ||
    passage === 'none' ||
    (passage === 'new' && passageBody.trim() !== '') ||
    (passage === 'join' && /^Q[0-9A-HJKMNP-TV-Z]{6}$/.test(passageCode.trim()));

  function switchKind(next: 'MCQ' | 'CQ') {
    setKind(next);
    setForm(emptyForm(next));
    setPassage('none');
    setServerIssues([]);
    setBanner(null);
  }

  async function create() {
    if (!onCreate || busy || !passageOk) return;
    setBusy(true);
    setBanner(null);
    try {
      const input: NewQuestionInput = {
        content,
        ...(kind === 'MCQ' && passage === 'new'
          ? {
              stimulus: {
                kind: 'new' as const,
                titleBn: passageTitle.trim() === '' ? null : passageTitle.trim(),
                body: passageBody,
              },
            }
          : {}),
        ...(kind === 'MCQ' && passage === 'join'
          ? { stimulus: { kind: 'join' as const, publicCode: passageCode.trim() } }
          : {}),
        ...(chapterId ? { mapping: { chapterId, topicId: topicId === '' ? null : topicId } } : {}),
      };
      const r = await onCreate(input);
      if (r.ok && r.publicCode) {
        setBanner({ tone: 'success', text: e.save.created });
        if (onCreated) onCreated(r.publicCode);
        else router.push(`/admin/questions/${r.publicCode}/edit`);
      } else if (!r.ok && r.error === 'invalid') {
        setServerIssues(r.issues ?? []);
        setBanner({ tone: 'error', text: e.save.invalid });
      } else if (!r.ok) {
        setBanner({
          tone: 'error',
          text:
            r.error === 'forbidden'
              ? e.save.forbidden
              : r.error === 'chapter_unusable'
                ? e.save.chapterUnusable
                : r.error === 'stimulus_invalid'
                  ? e.save.stimulusInvalid
                  : e.save.failed,
        });
      }
    } catch {
      setBanner({ tone: 'error', text: e.save.failed });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/questions"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[1180px] flex-col gap-4">
        <h1 className="text-title text-ink desktop:text-display">{e.newTitle}</h1>
        {!online && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {banner && <Banner tone={banner.tone}>{banner.text}</Banner>}

        <div className="grid grid-cols-1 gap-6 desktop:grid-cols-2">
          <div className="flex flex-col gap-4">
            <SelectField
              label={t.questions.filters.type}
              value={kind}
              onChange={(ev) => switchKind(ev.target.value === 'CQ' ? 'CQ' : 'MCQ')}
              options={[
                { value: 'MCQ', label: t.questions.type.MCQ },
                { value: 'CQ', label: t.questions.type.CQ },
              ]}
            />

            {kind === 'MCQ' && (
              <section className="flex flex-col gap-3 rounded-control border border-hairline p-3">
                <SelectField
                  label={f.passage}
                  value={passage}
                  onChange={(ev) =>
                    setPassage(
                      ev.target.value === 'new'
                        ? 'new'
                        : ev.target.value === 'join'
                          ? 'join'
                          : 'none',
                    )
                  }
                  options={[
                    { value: 'none', label: f.passageNone },
                    { value: 'new', label: f.passageNew },
                    { value: 'join', label: f.passageJoin },
                  ]}
                />
                {passage === 'new' && (
                  <>
                    <TextField
                      label={f.passageTitle}
                      value={passageTitle}
                      maxLength={200}
                      onChange={(ev) => setPassageTitle(ev.target.value)}
                    />
                    <RichTextarea
                      label={f.passageBody}
                      value={passageBody}
                      rows={5}
                      lang={form.language === 'BN' ? 'bn' : 'en'}
                      onChange={(ev) => setPassageBody(ev.target.value)}
                    />
                  </>
                )}
                {passage === 'join' && (
                  <TextField
                    label={f.passageCode}
                    value={passageCode}
                    maxLength={7}
                    onChange={(ev) => setPassageCode(ev.target.value.toUpperCase())}
                  />
                )}
              </section>
            )}

            <ContentForm
              t={t}
              form={form}
              onChange={(next) => {
                setServerIssues([]);
                setForm(next);
              }}
              issues={issues}
            />

            <section className="flex flex-col gap-3 rounded-control border border-hairline p-3">
              <SelectField
                label={f.firstChapter}
                value={chapterId}
                onChange={(ev) => {
                  setChapterId(ev.target.value);
                  setTopicId('');
                }}
                options={[
                  { value: '', label: '—' },
                  ...options.chapters.map((c) => ({
                    value: c.id,
                    label: `${paper.get(c.paperId) ?? ''} · ${c.nameBn}`,
                  })),
                ]}
              />
              {topics.length > 0 && (
                <SelectField
                  label={e.mappings.topic}
                  value={topicId}
                  onChange={(ev) => setTopicId(ev.target.value)}
                  options={[
                    { value: '', label: '—' },
                    ...topics.map((x) => ({ value: x.id, label: x.nameBn })),
                  ]}
                />
              )}
            </section>
          </div>
          <div className="desktop:sticky desktop:top-4 desktop:self-start">
            <PreviewPane
              t={t}
              form={form}
              html={preview.html}
              issues={issues}
              state={preview.state}
            />
          </div>
        </div>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-hairline bg-surface p-3">
          <Button
            disabled={busy || !online || !onCreate || !passageOk}
            onClick={() => void create()}
          >
            {busy ? t.common.working : e.save.draft}
          </Button>
          <p className="text-caption text-ink-muted">{e.save.draftHint}</p>
        </div>
      </div>
    </AdminShell>
  );
}
