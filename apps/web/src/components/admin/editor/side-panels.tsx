'use client';

import { useState } from 'react';
import type { Dict } from '@/i18n';
import { fmt } from '@/i18n';
import type { EditorDTO, SourceOptionDTO } from '@/dto/admin/editor';
import type { FilterOptionsDTO } from '@/dto/admin/questions';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import type { LinkResult, VariantType } from './types';

const VARIANTS: VariantType[] = [
  'EXACT_REPEAT',
  'REWORDED',
  'OPTIONS_CHANGED',
  'NUMBERS_CHANGED',
  'CONCEPT_SAME',
];

/** Runs one link action, tracks busy and a plain-language error, and tells the page to reload on success. */
function useLink(
  message: (error: string) => string,
  onChanged: (() => void) | undefined,
): {
  busy: boolean;
  error: string | null;
  saved: boolean;
  run: (fn: () => Promise<LinkResult>) => Promise<boolean>;
} {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  async function run(fn: () => Promise<LinkResult>): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const r = await fn();
      if (r.ok) {
        setSaved(true);
        onChanged?.();
        return true;
      }
      setError(message(r.error));
      return false;
    } catch {
      setError(message('failed'));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, saved, run };
}

function Status({
  error,
  saved,
  savedText,
}: {
  error: string | null;
  saved: boolean;
  savedText: string;
}) {
  if (error) return <Banner tone="error">{error}</Banner>;
  if (saved)
    return (
      <p role="status" className="text-caption text-success-text">
        {savedText}
      </p>
    );
  return null;
}

// ───────── OV-24 mappings ─────────

export function MappingsPanel({
  t,
  publicCode,
  mappings,
  options,
  canEdit,
  onAction,
  onChanged,
}: {
  t: Dict;
  publicCode: string;
  mappings: EditorDTO['mappings'];
  options: FilterOptionsDTO;
  canEdit: boolean;
  onAction?: (input: Record<string, unknown>) => Promise<LinkResult>;
  onChanged?: () => void;
}) {
  const m = t.contentAdmin.editor.mappings;
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');
  const link = useLink(
    (e) =>
      e === 'mapping_exists'
        ? m.exists
        : e === 'forbidden'
          ? t.contentAdmin.editor.save.forbidden
          : m.failed,
    onChanged,
  );
  const paper = new Map(options.papers.map((p) => [p.id, p.nameBn]));
  const topics = options.topics.filter((x) => x.chapterId === chapterId);
  const call = (input: Record<string, unknown>) => () =>
    onAction
      ? onAction({ publicCode, ...input })
      : Promise.resolve({ ok: false, error: 'failed' } as LinkResult);

  return (
    <section aria-label={m.title} className="flex flex-col gap-3">
      <h2 className="text-ui text-ink">{m.title}</h2>
      {mappings.length === 0 ? (
        <p className="text-ui text-ink-muted">{m.none}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
          {mappings.map((x) => (
            <li key={x.id} className="flex flex-col gap-2 py-3 tablet:flex-row tablet:items-center">
              <p className="min-w-0 flex-1 text-ui text-ink">
                {x.label}{' '}
                {x.isPrimary && (
                  <span className="rounded-pill bg-brand-tint px-2 py-0.5 text-caption text-brand">
                    {m.primary}
                  </span>
                )}
              </p>
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {!x.isPrimary && (
                    <Button
                      variant="secondary"
                      disabled={link.busy}
                      onClick={() => void link.run(call({ op: 'primary', mappingId: x.id }))}
                    >
                      {m.makePrimary}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    disabled={link.busy}
                    onClick={() => void link.run(call({ op: 'remove', mappingId: x.id }))}
                  >
                    {m.remove}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form
          className="flex flex-col gap-3 rounded-control border border-hairline p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (chapterId === '') return;
            void link
              .run(call({ op: 'add', chapterId, ...(topicId ? { topicId } : {}) }))
              .then((ok) => {
                if (ok) {
                  setChapterId('');
                  setTopicId('');
                }
              });
          }}
        >
          <SelectField
            label={m.chapter}
            value={chapterId}
            onChange={(e) => {
              setChapterId(e.target.value);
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
              label={m.topic}
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              options={[
                { value: '', label: '—' },
                ...topics.map((x) => ({ value: x.id, label: x.nameBn })),
              ]}
            />
          )}
          <div>
            <Button type="submit" disabled={link.busy || chapterId === ''}>
              {m.add}
            </Button>
          </div>
        </form>
      )}
      <Status error={link.error} saved={link.saved} savedText={m.saved} />
    </section>
  );
}

// ───────── OV-25 appearances ─────────

/** One appearance row. "Edit" changes the number, order and citation in place, so the printed version stays pinned. */
function AppearanceRow({
  t,
  x,
  canEdit,
  busy,
  onRemove,
  onUpdate,
}: {
  t: Dict;
  x: EditorDTO['appearances'][number];
  canEdit: boolean;
  busy: boolean;
  onRemove: () => void;
  onUpdate: (input: Record<string, unknown>) => Promise<boolean>;
}) {
  const a = t.contentAdmin.editor.appearances;
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(x.questionNumberLabel);
  const [order, setOrder] = useState(String(x.sortKey));
  const [citation, setCitation] = useState(x.citation ?? '');
  const sortKey = Number(order);
  const valid = label.trim() !== '' && Number.isInteger(sortKey) && sortKey > 0;
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-col gap-2 tablet:flex-row tablet:items-center">
        <div className="min-w-0 flex-1">
          <p className="text-ui text-ink">
            {x.sourceLabel} · <span className="num">{x.questionNumberLabel}</span>
          </p>
          <p className="text-caption text-ink-muted">
            {a.order} <span className="num">{x.sortKey}</span> ·{' '}
            {fmt(a.printed, { n: String(x.printedVersionNo) })}
            {x.citation ? ` · ${x.citation}` : ''}
          </p>
        </div>
        {canEdit && !editing && (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                // Start from what is saved: text typed before a Cancel must not reappear.
                setLabel(x.questionNumberLabel);
                setOrder(String(x.sortKey));
                setCitation(x.citation ?? '');
                setEditing(true);
              }}
            >
              {a.edit}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={onRemove}>
              {a.remove}
            </Button>
          </div>
        )}
      </div>
      {canEdit && editing && (
        <form
          className="flex flex-col gap-3 rounded-control border border-hairline p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            void onUpdate({
              op: 'update',
              appearanceId: x.id,
              questionNumberLabel: label.trim(),
              sortKey,
              citation: citation.trim() === '' ? null : citation.trim(),
            }).then((ok) => {
              if (ok) setEditing(false);
            });
          }}
        >
          <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
            <TextField
              label={a.number}
              value={label}
              maxLength={40}
              onChange={(e) => setLabel(e.target.value)}
            />
            <TextField
              label={a.order}
              inputMode="numeric"
              value={order}
              onChange={(e) => setOrder(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <TextField
            label={a.citation}
            value={citation}
            maxLength={500}
            onChange={(e) => setCitation(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || !valid}>
              {a.update}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
              {t.common.cancel}
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

export function AppearancesPanel({
  t,
  publicCode,
  appearances,
  sources,
  canEdit,
  onAction,
  onChanged,
}: {
  t: Dict;
  publicCode: string;
  appearances: EditorDTO['appearances'];
  sources: SourceOptionDTO[];
  canEdit: boolean;
  onAction?: (input: Record<string, unknown>) => Promise<LinkResult>;
  onChanged?: () => void;
}) {
  const a = t.contentAdmin.editor.appearances;
  const [sourceId, setSourceId] = useState('');
  const [label, setLabel] = useState('');
  const [order, setOrder] = useState('');
  const [citation, setCitation] = useState('');
  const link = useLink(
    (e) =>
      e === 'appearance_exists'
        ? a.exists
        : e === 'sort_key_taken'
          ? a.sortTaken
          : e === 'forbidden'
            ? t.contentAdmin.editor.save.forbidden
            : a.failed,
    onChanged,
  );
  const call = (input: Record<string, unknown>) => () =>
    onAction
      ? onAction({ publicCode, ...input })
      : Promise.resolve({ ok: false, error: 'failed' } as LinkResult);
  const sortKey = Number(order);
  const valid = sourceId !== '' && label.trim() !== '' && Number.isInteger(sortKey) && sortKey > 0;

  return (
    <section aria-label={a.title} className="flex flex-col gap-3">
      <h2 className="text-ui text-ink">{a.title}</h2>
      {appearances.length === 0 ? (
        <p className="text-ui text-ink-muted">{a.none}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline border-y border-hairline">
          {appearances.map((x) => (
            <AppearanceRow
              key={x.id}
              t={t}
              x={x}
              canEdit={canEdit}
              busy={link.busy}
              onRemove={() => void link.run(call({ op: 'remove', appearanceId: x.id }))}
              onUpdate={(input) => link.run(call(input))}
            />
          ))}
        </ul>
      )}
      {canEdit &&
        (sources.length === 0 ? (
          <p className="text-ui text-ink-muted">{a.noSources}</p>
        ) : (
          <form
            className="flex flex-col gap-3 rounded-control border border-hairline p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!valid) return;
              void link
                .run(
                  call({
                    op: 'add',
                    examSourceId: sourceId,
                    questionNumberLabel: label.trim(),
                    sortKey,
                    ...(citation.trim() ? { citation: citation.trim() } : {}),
                  }),
                )
                .then((ok) => {
                  if (ok) {
                    setSourceId('');
                    setLabel('');
                    setOrder('');
                    setCitation('');
                  }
                });
            }}
          >
            <SelectField
              label={a.source}
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              options={[
                { value: '', label: '—' },
                ...sources.map((s) => ({ value: s.id, label: s.label })),
              ]}
            />
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
              <TextField
                label={a.number}
                value={label}
                maxLength={40}
                onChange={(e) => setLabel(e.target.value)}
              />
              <TextField
                label={a.order}
                inputMode="numeric"
                value={order}
                onChange={(e) => setOrder(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            <TextField
              label={a.citation}
              value={citation}
              maxLength={500}
              onChange={(e) => setCitation(e.target.value)}
            />
            <div>
              <Button type="submit" disabled={link.busy || !valid}>
                {a.add}
              </Button>
            </div>
          </form>
        ))}
      <Status error={link.error} saved={link.saved} savedText={a.saved} />
    </section>
  );
}

// ───────── OV-26 family ─────────

export function FamilyPanel({
  t,
  publicCode,
  family,
  canEdit,
  onAction,
  onChanged,
}: {
  t: Dict;
  publicCode: string;
  family: EditorDTO['family'];
  canEdit: boolean;
  onAction?: (input: Record<string, unknown>) => Promise<LinkResult>;
  onChanged?: () => void;
}) {
  const f = t.contentAdmin.editor.family;
  const [variant, setVariant] = useState<VariantType>('REWORDED');
  const [key, setKey] = useState('');
  const link = useLink(
    (e) =>
      e === 'family_not_found' || e === 'not_found'
        ? f.notFound
        : e === 'forbidden'
          ? t.contentAdmin.editor.save.forbidden
          : f.failed,
    onChanged,
  );
  const call = (input: Record<string, unknown>) => () =>
    onAction
      ? onAction({ publicCode, ...input })
      : Promise.resolve({ ok: false, error: 'failed' } as LinkResult);
  const variantOptions = VARIANTS.map((v) => ({ value: v, label: f.type[v] }));
  const typeOf = (v: string) => f.type[v as VariantType] ?? v;

  return (
    <section aria-label={f.title} className="flex flex-col gap-3">
      <h2 className="text-ui text-ink">{f.title}</h2>
      {family ? (
        <>
          <p className="text-ui text-ink">
            <span className="num">{family.familyKey}</span> · {typeOf(family.variantType)}
          </p>
          <div>
            <p className="text-caption text-ink-muted">{f.members}</p>
            <ul className="mt-1 flex flex-wrap gap-2">
              {family.members.map((m) => (
                <li key={m.publicCode}>
                  <span
                    className={`num inline-flex min-h-8 items-center rounded-pill px-3 text-ui ${
                      m.isThis ? 'bg-brand-tint text-brand' : 'bg-tint text-ink'
                    }`}
                  >
                    {m.publicCode}
                    {m.publicCode === family.representativeCode && (
                      <span className="ms-2 text-caption">{f.representative}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {family.variantType === 'EXACT_REPEAT' && (
            <p className="text-caption text-ink-muted">{f.warnExact}</p>
          )}
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              {family.representativeCode !== publicCode && (
                <Button
                  variant="secondary"
                  disabled={link.busy}
                  onClick={() => void link.run(call({ op: 'representative' }))}
                >
                  {f.makeRep}
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={link.busy}
                onClick={() => void link.run(call({ op: 'remove' }))}
              >
                {f.remove}
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="text-ui text-ink-muted">{f.none}</p>
          {canEdit && (
            <div className="flex flex-col gap-4 rounded-control border border-hairline p-3">
              <SelectField
                label={f.variantType}
                value={variant}
                onChange={(e) =>
                  setVariant(VARIANTS.find((v) => v === e.target.value) ?? 'REWORDED')
                }
                options={variantOptions}
              />
              <div>
                <Button
                  variant="secondary"
                  disabled={link.busy}
                  onClick={() => void link.run(call({ op: 'create', variantType: variant }))}
                >
                  {f.create}
                </Button>
              </div>
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (key.trim() === '') return;
                  void link.run(call({ op: 'join', familyKey: key.trim(), variantType: variant }));
                }}
              >
                <TextField
                  label={f.joinKey}
                  value={key}
                  maxLength={80}
                  onChange={(e) => setKey(e.target.value)}
                />
                <div>
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={link.busy || key.trim() === ''}
                  >
                    {f.join}
                  </Button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
      <Status error={link.error} saved={link.saved} savedText={f.saved} />
    </section>
  );
}
