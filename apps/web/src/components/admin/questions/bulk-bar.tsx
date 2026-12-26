'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import type { FilterOptionsDTO, RightsStatusDTO } from '@/dto/admin/questions';
import type { BulkInput, BulkSkip } from '@/lib/questions/bulk';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';

/** What a bulk run returns to the bar (structurally the `bulkRunAction` response). */
export type BulkRunResult =
  { ok: true; changed: number; skipped: BulkSkip[] } | { ok: false; error: string };
export type BulkRun = (input: BulkInput) => Promise<BulkRunResult>;

const RIGHTS: RightsStatusDTO[] = [
  'UNKNOWN',
  'ORIGINAL',
  'OFFICIAL_EXAM_PAPER',
  'LICENSED',
  'TEACHER_OWNED',
  'THIRD_PARTY_UNLICENSED',
];
const SOURCES = [
  'BOARD_PAPER',
  'UNIVERSITY_PAPER',
  'TEXTBOOK',
  'GUIDE_BOOK',
  'TEST_PAPER',
  'TEAM_ORIGINAL',
  'OTHER',
] as const;
export const BULK_MAX = 100;

type Panel = null | 'archive' | 'map' | 'rights';

/**
 * ADM-07 bulk bar (PRD J.3, J.5): publish / unpublish / archive / map chapter / set rights over the selected rows, at
 * most 100 at a time. The service decides what can change; this bar only collects the input and reports the result
 * with a link to ADM-13, where the 24-hour undo lives.
 */
export function BulkBar({
  t,
  codes,
  options,
  canPublish,
  onRun,
  onClear,
}: {
  t: Dict;
  codes: string[];
  options: FilterOptionsDTO;
  /** Publish, unpublish and archive need `question.publish`; mapping and rights only `question.edit`. */
  canPublish: boolean;
  onRun?: BulkRun;
  onClear: () => void;
}) {
  const b = t.contentAdmin.list.bulk;
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<null | {
    tone: 'success' | 'warning' | 'error';
    text: string;
    skipped: BulkSkip[];
  }>(null);
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [mode, setMode] = useState<'add' | 'replace'>('add');
  const [rightsStatus, setRightsStatus] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [sourceNote, setSourceNote] = useState('');

  const tooMany = codes.length > BULK_MAX;
  const keep = { value: '', label: b.keep };
  const paperName = new Map(options.papers.map((p) => [p.id, p.nameBn]));
  const chapterOptions = options.chapters.map((c) => ({
    value: c.id,
    label: `${paperName.get(c.paperId) ?? ''} · ${c.nameBn}`,
  }));
  const topicOptions = options.topics.filter((x) => x.chapterId === chapterId);

  async function run(input: BulkInput) {
    if (!onRun || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const r = await onRun(input);
      if (r.ok) {
        setPanel(null);
        setResult({
          tone: r.changed === 0 ? 'warning' : 'success',
          text:
            r.changed === 0
              ? b.nothing
              : fmt(b.done, { n: String(r.changed) }) +
                (r.skipped.length > 0
                  ? ` · ${fmt(b.skipped, { n: String(r.skipped.length) })}`
                  : ''),
          skipped: r.skipped,
        });
        if (r.changed > 0) onClear();
      } else {
        const text =
          r.error === 'chapter_unusable'
            ? b.chapterUnusable
            : r.error === 'forbidden'
              ? b.forbidden
              : b.failed;
        setPanel(null);
        setResult({ tone: 'error', text, skipped: [] });
      }
    } catch {
      setPanel(null);
      setResult({ tone: 'error', text: b.failed, skipped: [] });
    } finally {
      setBusy(false);
    }
  }

  const n = codes.length;
  return (
    <div
      className={
        n === 0 && !result
          ? 'hidden'
          : 'sticky bottom-0 z-10 -mx-1 flex flex-col gap-2 border-t border-hairline bg-surface p-3'
      }
    >
      {result && (
        <Banner
          tone={result.tone}
          action={
            result.tone === 'error' ? undefined : (
              <Link href="/admin/bulk-actions" className="text-ui text-brand underline">
                {b.undo}
              </Link>
            )
          }
        >
          <p>{result.text}</p>
          {result.skipped.length > 0 && (
            <details className="mt-1 text-caption">
              <summary className="cursor-pointer">
                {fmt(b.skipped, { n: String(result.skipped.length) })}
              </summary>
              <ul className="mt-1 flex flex-col gap-1">
                {result.skipped.map((s) => (
                  <li key={s.publicCode}>
                    <span className="num">{s.publicCode}</span> · {b.reason[s.reason]}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Banner>
      )}
      {n > 0 && (
        <div role="toolbar" aria-label={b.title} className="flex flex-wrap items-center gap-2">
          <span className="num text-ui text-ink" aria-live="polite">
            {fmt(t.contentAdmin.list.selected, { n: String(n) })}
          </span>
          {canPublish && (
            <>
              <Button
                variant="secondary"
                disabled={busy || tooMany || !onRun}
                onClick={() => void run({ kind: 'PUBLISH', publicCodes: codes })}
              >
                {b.publish}
              </Button>
              <Button
                variant="secondary"
                disabled={busy || tooMany || !onRun}
                onClick={() => void run({ kind: 'UNPUBLISH', publicCodes: codes })}
              >
                {b.unpublish}
              </Button>
              <Button
                variant="secondary"
                disabled={busy || tooMany || !onRun}
                onClick={() => setPanel('archive')}
              >
                {b.archive}
              </Button>
            </>
          )}
          <Button
            variant="secondary"
            disabled={busy || tooMany || !onRun}
            onClick={() => setPanel('map')}
          >
            {b.mapChapter}
          </Button>
          <Button
            variant="secondary"
            disabled={busy || tooMany || !onRun}
            onClick={() => setPanel('rights')}
          >
            {b.setRights}
          </Button>
          <Button variant="ghost" onClick={onClear}>
            {t.contentAdmin.list.clearSelection}
          </Button>
          {tooMany && <span className="text-caption text-danger-text">{b.tooMany}</span>}
        </div>
      )}

      <Dialog
        open={panel === 'archive'}
        onClose={() => setPanel(null)}
        title={fmt(b.confirmArchiveTitle, { n: String(n) })}
      >
        <div className="flex flex-col gap-4">
          <p className="text-ui text-ink">{b.confirmArchiveBody}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setPanel(null)}>
              {t.common.cancel}
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => void run({ kind: 'ARCHIVE', publicCodes: codes })}
            >
              {b.confirm}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={panel === 'map'} onClose={() => setPanel(null)} title={b.mapChapter}>
        <div className="flex flex-col gap-3">
          <SelectField
            label={b.chapter}
            value={chapterId}
            onChange={(e) => {
              setChapterId(e.target.value);
              setTopicId('');
            }}
            options={[{ value: '', label: '—' }, ...chapterOptions]}
          />
          {topicOptions.length > 0 && (
            <SelectField
              label={b.topic}
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              options={[
                { value: '', label: '—' },
                ...topicOptions.map((x) => ({ value: x.id, label: x.nameBn })),
              ]}
            />
          )}
          <SelectField
            label={b.mode}
            value={mode}
            onChange={(e) => setMode(e.target.value === 'replace' ? 'replace' : 'add')}
            options={[
              { value: 'add', label: b.add },
              { value: 'replace', label: b.replace },
            ]}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setPanel(null)}>
              {t.common.cancel}
            </Button>
            <Button
              disabled={busy || chapterId === ''}
              onClick={() =>
                void run({
                  kind: 'MAP_CHAPTER',
                  publicCodes: codes,
                  chapterId,
                  topicId: topicId === '' ? null : topicId,
                  mode,
                })
              }
            >
              {b.run}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={panel === 'rights'} onClose={() => setPanel(null)} title={b.setRights}>
        <div className="flex flex-col gap-3">
          <SelectField
            label={b.rightsStatus}
            value={rightsStatus}
            onChange={(e) => setRightsStatus(e.target.value)}
            options={[
              keep,
              ...RIGHTS.map((v) => ({ value: v, label: t.contentAdmin.list.rights[v] })),
            ]}
          />
          <SelectField
            label={b.sourceType}
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            options={[
              keep,
              ...SOURCES.map((v) => ({ value: v, label: t.contentAdmin.list.source[v] })),
            ]}
          />
          <TextField
            label={b.sourceNote}
            value={sourceNote}
            maxLength={500}
            onChange={(e) => setSourceNote(e.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setPanel(null)}>
              {t.common.cancel}
            </Button>
            <Button
              disabled={
                busy || (rightsStatus === '' && sourceType === '' && sourceNote.trim() === '')
              }
              onClick={() => {
                const input: BulkInput = {
                  kind: 'SET_RIGHTS',
                  publicCodes: codes,
                  ...(rightsStatus !== '' ? { rightsStatus: rightsStatus as RightsStatusDTO } : {}),
                  ...(sourceType !== ''
                    ? { sourceType: sourceType as (typeof SOURCES)[number] }
                    : {}),
                  ...(sourceNote.trim() !== '' ? { sourceNote: sourceNote.trim() } : {}),
                };
                void run(input);
              }}
            >
              {b.run}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
