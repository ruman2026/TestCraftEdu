'use client';

import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { fmt, formatCount, type Dict, type Lang } from '@/i18n';
import type {
  AcademicActions,
  AcademicNodeDTO,
  ArchiveImpactDTO,
  FieldKey,
  GroupOptionDTO,
  NodeFormValues,
  NodeKind,
  NodeStatus,
} from '@/dto/admin/academic';
import { moveBefore, moveSibling, orderedIds } from '@/lib/academic/reorder';
import { safe } from '@/lib/academic/safe';
import { useOnline } from '@/lib/use-online';
import {
  CHILD_KIND,
  countDescendants,
  findNode,
  mapNode,
  parentIds,
  setChildren,
} from '@/lib/academic/tree';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  GripIcon,
  PencilIcon,
  PlusIcon,
} from '@/components/ui/icons';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { ArchiveImpactDialog, useImpact, type ImpactState } from './archive-impact-dialog';
import { EMPTY_NODE_FORM, NodeDrawer } from './node-drawer';
import { StatusBadge, statusOptions } from './status-badge';

export type TreeOverlay =
  | { type: 'node'; mode: 'create'; kind: NodeKind; parentId: string | null }
  | { type: 'node'; mode: 'edit'; id: string }
  | { type: 'archive'; id: string }
  | null;

/** Gallery-only switches that open an overlay in a given state. Real pages never pass this. */
export interface TreePreview {
  overlay?: TreeOverlay;
  expandAll?: boolean;
  drawerErrors?: Partial<Record<FieldKey, string>>;
  drawerFormError?: string;
  drawerSaving?: boolean;
  drawerConfirmClose?: boolean;
  impact?: ImpactState;
}

function formFromNode(n: AcademicNodeDTO): NodeFormValues {
  return {
    ...EMPTY_NODE_FORM,
    nameBn: n.nameBn,
    nameEn: n.nameEn,
    code: n.code ?? '',
    slug: n.slug ?? '',
    number: n.number === null ? '' : String(n.number),
    status: n.status,
    effectiveFromYear: n.effectiveFromYear === undefined ? '' : String(n.effectiveFromYear),
    effectiveToYear:
      n.effectiveToYear === undefined || n.effectiveToYear === null
        ? ''
        : String(n.effectiveToYear),
    freePreviewPercent:
      n.freePreviewPercent === undefined || n.freePreviewPercent === null
        ? ''
        : String(n.freePreviewPercent),
    groups: n.groups ?? [],
  };
}

const iconBtn =
  'tap flex size-12 items-center justify-center rounded-control text-ink-muted hover:bg-tint disabled:cursor-not-allowed disabled:opacity-40';

/**
 * ADM-02 tree: Level > Curriculum > Subject > Paper > Chapter > Topic. Order changes by drag
 * (mouse, desktop) AND by up/down buttons (keyboard, touch, WCAG 2.5.7). Status never cascades:
 * a node under a hidden or archived ancestor only shows a note (founder decision Q5).
 * With no `actions` the tree simulates locally, which is what the Gate 1 gallery uses.
 */
export function AcademicTree({
  t,
  lang,
  nodes: initialNodes,
  groupOptions,
  actions,
  offline: offlineProp,
  preview,
}: {
  t: Dict;
  lang: Lang;
  nodes: AcademicNodeDTO[];
  groupOptions: readonly GroupOptionDTO[];
  actions?: AcademicActions;
  offline?: boolean;
  preview?: TreePreview;
}) {
  const online = useOnline();
  const offline = offlineProp || !online;
  const [nodes, setNodes] = useState(initialNodes);
  // After a server action revalidates the page, new props arrive: the server is the truth.
  useEffect(() => setNodes(initialNodes), [initialNodes]);
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(preview?.expandAll ? parentIds(initialNodes) : initialNodes.map((n) => n.id)),
  );
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<TreeOverlay>(preview?.overlay ?? null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [archiving, setArchiving] = useState(false);

  const toggle = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };

  async function reorder(
    parentId: string | null,
    siblings: AcademicNodeDTO[],
    next: AcademicNodeDTO[],
  ) {
    if (orderedIds(next).join() === orderedIds(siblings).join()) return;
    const kind = siblings[0]?.kind;
    setNodes((prev) => setChildren(prev, parentId, next));
    if (actions?.reorder && kind) {
      const r = await safe(actions.reorder(parentId, kind, orderedIds(next)));
      if (r && !r.ok) {
        setNodes((prev) => setChildren(prev, parentId, siblings)); // roll back
        setError(t.academic.dialogs.errGeneric);
      }
    }
  }

  async function applyStatus(n: AcademicNodeDTO, status: NodeStatus) {
    setNodes((prev) => mapNode(prev, n.id, (x) => ({ ...x, status })));
    const r = await safe(actions?.setStatus?.(n.id, n.kind, status));
    if (r && !r.ok) {
      setNodes((prev) => mapNode(prev, n.id, (x) => ({ ...x, status: n.status })));
      setError(t.academic.dialogs.errGeneric);
    } else setToast(status === 'ARCHIVED' ? t.academic.archivedDone : t.academic.saved);
  }

  async function saveRename(n: AcademicNodeDTO, nameBn: string, nameEn: string) {
    if (!nameBn.trim() || !nameEn.trim()) return;
    setNodes((prev) => mapNode(prev, n.id, (x) => ({ ...x, nameBn, nameEn })));
    setRenaming(null);
    const r = await safe(actions?.rename?.(n.id, n.kind, nameBn, nameEn));
    if (r && !r.ok) {
      setNodes((prev) =>
        mapNode(prev, n.id, (x) => ({ ...x, nameBn: n.nameBn, nameEn: n.nameEn })),
      );
      setError(t.academic.dialogs.errGeneric);
    } else setToast(t.academic.saved);
  }

  const overlayNode = overlay && overlay.type !== 'node' ? findNode(nodes, overlay.id) : null;
  const editNode =
    overlay?.type === 'node' && overlay.mode === 'edit' ? findNode(nodes, overlay.id) : null;
  const archiveTarget = overlay?.type === 'archive' ? overlayNode : null;

  const fallbackImpact: ArchiveImpactDTO = {
    questionCount: archiveTarget?.questionCount ?? 0,
    descendantCount: archiveTarget ? countDescendants(archiveTarget) : 0,
    sourceCount: 0,
  };
  const impact = useImpact(
    archiveTarget !== null,
    archiveTarget && actions?.loadImpact
      ? () => actions.loadImpact!(archiveTarget.id, archiveTarget.kind)
      : undefined,
    fallbackImpact,
    preview?.impact,
  );

  /** A plain render function (not a nested component) so rows keep their DOM and state across renders. */
  function renderRow(
    n: AcademicNodeDTO,
    parentId: string | null,
    siblings: AcademicNodeDTO[],
    depth: number,
    hiddenAbove: boolean,
  ): ReactNode {
    const childKind = CHILD_KIND[n.kind];
    const isOpen = expanded.has(n.id);
    const tools = open.has(n.id);
    const idx = siblings.findIndex((s) => s.id === n.id);
    const label = lang === 'bn' ? n.nameBn : n.nameEn;
    const hasKids = n.children.length > 0;
    const hiddenHere = hiddenAbove || n.status !== 'ACTIVE';
    const below = countDescendants(n);

    return (
      <li key={n.id}>
        <div
          data-row
          onDragOver={(e: DragEvent) => {
            if (dragId && siblings.some((s) => s.id === dragId)) e.preventDefault();
          }}
          onDrop={() => {
            if (dragId && dragId !== n.id) {
              void reorder(parentId, siblings, moveBefore(siblings, dragId, n.id));
            }
            setDragId(null);
          }}
          className={cn(
            'rounded-control border border-hairline bg-surface',
            dragId === n.id && 'opacity-50',
          )}
          style={{ marginInlineStart: Math.min(depth, 5) * 12 }}
        >
          <div className="flex items-start gap-1 p-1">
            <button
              type="button"
              aria-expanded={hasKids ? isOpen : undefined}
              aria-label={isOpen ? t.academic.collapse : t.academic.expand}
              disabled={!hasKids}
              onClick={() => setExpanded((s) => toggle(s, n.id))}
              className={cn(iconBtn, !hasKids && 'invisible')}
            >
              <ChevronRightIcon
                size={18}
                className={cn('transition-transform', isOpen && 'rotate-90')}
              />
            </button>

            <span
              draggable={!offline && n.kind !== 'curriculum'}
              aria-hidden="true"
              onDragStart={(e) => {
                const row = (e.currentTarget as HTMLElement).closest('[data-row]');
                if (row) e.dataTransfer.setDragImage(row, 16, 16);
                setDragId(n.id);
              }}
              onDragEnd={() => setDragId(null)}
              title={t.academic.drag}
              className="mt-3 hidden size-6 shrink-0 cursor-grab items-center justify-center text-ink-subtle desktop:flex"
            >
              <GripIcon size={18} />
            </span>

            <div className="min-w-0 flex-1 py-2">
              <p className="flex flex-wrap items-center gap-x-2 text-caption text-ink-muted">
                <span className="rounded-pill bg-tint px-2 py-0.5">{t.academic.kinds[n.kind]}</span>
                {n.number !== null && <span className="num">#{formatCount(n.number, lang)}</span>}
                {n.code && <span className="num">{n.code}</span>}
                {n.kind === 'curriculum' && n.effectiveToYear === null && (
                  <span className="text-success-text">{t.academic.current}</span>
                )}
              </p>

              {renaming === n.id ? (
                <RenameFields
                  t={t}
                  node={n}
                  onSave={(bn, en) => void saveRename(n, bn, en)}
                  onCancel={() => setRenaming(null)}
                />
              ) : (
                <>
                  <p lang="bn" className="text-ui text-ink [overflow-wrap:anywhere]">
                    {n.nameBn}
                  </p>
                  <p lang="en" className="text-caption text-ink-muted [overflow-wrap:anywhere]">
                    {n.nameEn}
                  </p>
                </>
              )}

              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-muted">
                <StatusBadge t={t} status={n.status} />
                {n.questionCount > 0 && (
                  <span>{fmt(t.academic.mapped, { n: formatCount(n.questionCount, lang) })}</span>
                )}
                {below > 0 && <span>{fmt(t.academic.below, { n: formatCount(below, lang) })}</span>}
                {n.groups && n.groups.length > 0 && (
                  <span>
                    {t.academic.groups}: {n.groups.length}
                  </span>
                )}
              </p>
              {hiddenAbove && n.status === 'ACTIVE' && (
                <p className="mt-1 text-caption text-warning-text">{t.academic.hiddenByParent}</p>
              )}
            </div>

            <button
              type="button"
              aria-expanded={tools}
              aria-label={fmt(t.academic.actions, { name: label })}
              onClick={() => setOpen((s) => toggle(s, n.id))}
              className={cn(iconBtn, tools && 'bg-brand-tint text-brand')}
            >
              <PencilIcon size={18} />
            </button>
          </div>

          {tools && (
            <div className="flex flex-wrap items-end gap-1 border-t border-hairline p-1">
              <button
                type="button"
                className={iconBtn}
                disabled={idx <= 0 || offline || n.kind === 'curriculum'}
                aria-label={t.academic.moveUp}
                title={t.academic.moveUp}
                onClick={() => void reorder(parentId, siblings, moveSibling(siblings, n.id, -1))}
              >
                <ArrowUpIcon size={18} />
              </button>
              <button
                type="button"
                className={iconBtn}
                disabled={idx === siblings.length - 1 || offline || n.kind === 'curriculum'}
                aria-label={t.academic.moveDown}
                title={t.academic.moveDown}
                onClick={() => void reorder(parentId, siblings, moveSibling(siblings, n.id, 1))}
              >
                <ArrowDownIcon size={18} />
              </button>
              <Button variant="ghost" disabled={offline} onClick={() => setRenaming(n.id)}>
                {t.academic.rename}
              </Button>
              <Button
                variant="ghost"
                disabled={offline}
                onClick={() => setOverlay({ type: 'node', mode: 'edit', id: n.id })}
              >
                {t.academic.edit}
              </Button>
              {childKind && (
                <Button
                  variant="ghost"
                  disabled={offline}
                  onClick={() =>
                    setOverlay({ type: 'node', mode: 'create', kind: childKind, parentId: n.id })
                  }
                >
                  <span className="inline-flex items-center gap-2">
                    <PlusIcon size={16} />
                    {t.academic.addChild}
                  </span>
                </Button>
              )}
              <SelectField
                className="min-w-40"
                label={t.academic.status.label}
                hideLabel
                value={n.status}
                disabled={offline}
                onChange={(e) => {
                  const next = e.target.value as NodeStatus;
                  if (next === 'ARCHIVED') setOverlay({ type: 'archive', id: n.id });
                  else void applyStatus(n, next);
                }}
                options={statusOptions(t)}
              />
            </div>
          )}
        </div>

        {hasKids && isOpen && (
          <ul className="mt-1 flex flex-col gap-1">
            {n.children.map((c) => renderRow(c, n.id, n.children, depth + 1, hiddenHere))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {toast && <Banner tone="success">{toast}</Banner>}

      <div>
        <Button
          disabled={offline}
          onClick={() =>
            setOverlay({ type: 'node', mode: 'create', kind: 'level', parentId: null })
          }
        >
          <span className="inline-flex items-center gap-2">
            <PlusIcon size={18} />
            {t.academic.add}
          </span>
        </Button>
      </div>

      <ul className="flex flex-col gap-1">
        {nodes.map((n) => renderRow(n, null, nodes, 0, false))}
      </ul>

      {overlay?.type === 'node' && (overlay.mode === 'create' || editNode) && (
        <NodeDrawer
          key={overlay.mode === 'edit' ? overlay.id : `new-${overlay.kind}-${overlay.parentId}`}
          t={t}
          mode={overlay.mode}
          kind={overlay.mode === 'create' ? overlay.kind : (editNode as AcademicNodeDTO).kind}
          initial={
            overlay.mode === 'create' ? EMPTY_NODE_FORM : formFromNode(editNode as AcademicNodeDTO)
          }
          groupOptions={groupOptions}
          offline={offline}
          forcedSaving={preview?.drawerSaving}
          initialErrors={preview?.drawerErrors}
          initialFormError={preview?.drawerFormError}
          initialConfirmClose={preview?.drawerConfirmClose}
          onClose={() => setOverlay(null)}
          onSave={async (v) => {
            if (overlay.mode === 'edit' && editNode) {
              const r = (await safe(actions?.update?.(editNode.id, editNode.kind, v))) ?? {
                ok: true as const,
              };
              if (r.ok) {
                setNodes((prev) =>
                  mapNode(prev, editNode.id, (x) => ({
                    ...x,
                    nameBn: v.nameBn,
                    nameEn: v.nameEn,
                    status: v.status,
                    groups: v.groups,
                  })),
                );
                setToast(t.academic.saved);
                setOverlay(null);
              }
              return r;
            }
            if (overlay.mode === 'create') {
              const r = (await safe(actions?.create?.(overlay.parentId, overlay.kind, v))) ?? {
                ok: true as const,
              };
              if (r.ok && !actions?.create) {
                const parent = overlay.parentId;
                const siblings =
                  parent === null ? nodes : (findNode(nodes, parent)?.children ?? []);
                const fresh: AcademicNodeDTO = {
                  id: `new-${Date.now()}`,
                  kind: overlay.kind,
                  nameBn: v.nameBn,
                  nameEn: v.nameEn,
                  slug: v.slug || null,
                  code: v.code || null,
                  number: v.number === '' ? null : Number(v.number),
                  status: v.status,
                  sortOrder: siblings.length + 1,
                  questionCount: 0,
                  groups: v.groups,
                  children: [],
                };
                setNodes((prev) => setChildren(prev, parent, [...siblings, fresh]));
                if (parent) setExpanded((s) => new Set(s).add(parent));
              }
              if (r.ok) {
                const parent = overlay.parentId;
                if (parent) setExpanded((s) => new Set(s).add(parent)); // show the new child
                setToast(t.academic.saved);
                setOverlay(null);
              }
              return r;
            }
            return { ok: true };
          }}
        />
      )}

      {archiveTarget && (
        <ArchiveImpactDialog
          t={t}
          lang={lang}
          open
          name={lang === 'bn' ? archiveTarget.nameBn : archiveTarget.nameEn}
          impact={impact.state}
          offline={offline}
          busy={archiving}
          onRetry={impact.retry}
          onClose={() => setOverlay(null)}
          onConfirm={async () => {
            setArchiving(true);
            await applyStatus(archiveTarget, 'ARCHIVED');
            setArchiving(false);
            setOverlay(null);
          }}
        />
      )}
    </div>
  );
}

function RenameFields({
  t,
  node,
  onSave,
  onCancel,
}: {
  t: Dict;
  node: AcademicNodeDTO;
  onSave: (nameBn: string, nameEn: string) => void;
  onCancel: () => void;
}) {
  const [bn, setBn] = useState(node.nameBn);
  const [en, setEn] = useState(node.nameEn);
  return (
    <form
      className="mt-1 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(bn, en);
      }}
    >
      <TextField
        label={t.academic.nameBn}
        lang="bn"
        value={bn}
        onChange={(e) => setBn(e.target.value)}
        autoComplete="off"
      />
      <TextField
        label={t.academic.nameEn}
        lang="en"
        value={en}
        onChange={(e) => setEn(e.target.value)}
        autoComplete="off"
      />
      <div className="flex gap-2">
        <Button type="submit">{t.academic.renameSave}</Button>
        <Button variant="secondary" onClick={onCancel}>
          {t.common.cancel}
        </Button>
      </div>
    </form>
  );
}
