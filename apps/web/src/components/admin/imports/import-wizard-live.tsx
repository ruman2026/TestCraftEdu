'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dict, Lang } from '@/i18n';
import type { ImportMode, ImportWizardStateDTO } from '@/dto/admin/imports';
import type { NavItem } from '@/lib/admin-nav';
import {
  commitImportAction,
  decideImportRowAction,
  discardImportAction,
  loadImportRowAction,
  pollImportAction,
} from '@/app/admin/imports/actions';
import type { ShellUser } from '@/components/layout/admin-shell';
import { formatWhen } from './chips';
import { ImportWizardView, type WizardPhase } from './import-wizard-view';

const POLL_MS = 1500;

function phaseOf(s: ImportWizardStateDTO | null): WizardPhase {
  if (!s) return 'upload';
  switch (s.batch.status) {
    case 'VALIDATING':
      return 'validating';
    case 'VALIDATED':
      return 'review';
    case 'COMMITTING':
      return 'committing';
    case 'COMMITTED':
    case 'PARTIAL':
      return 'committed';
    case 'FAILED':
      return s.fileErrors.length > 0 ? 'file-error' : 'error';
    default:
      return 'upload';
  }
}

/** ADM-04, live: uploads the file, follows the background job by polling, and saves decisions. */
export function ImportWizardLive({
  t,
  lang,
  user,
  nav,
  initialBatchId,
  signOutAction,
}: {
  t: Dict;
  lang: Lang;
  user: ShellUser;
  nav: NavItem[];
  initialBatchId: string | null;
  signOutAction?: (formData: FormData) => void | Promise<void>;
}) {
  const router = useRouter();
  const [batchId, setBatchId] = useState(initialBatchId);
  const [state, setState] = useState<ImportWizardStateDTO | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | undefined>();
  const [commitError, setCommitError] = useState<string | undefined>();
  const [pollFailed, setPollFailed] = useState(false);
  const [sameFileAt, setSameFileAt] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // strict mode mounts, unmounts and mounts again in development
    return () => {
      alive.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!batchId) return;
    try {
      const r = await pollImportAction(batchId);
      if (!alive.current) return;
      if (r.ok) {
        setState(r.state);
        setPollFailed(false);
      } else setPollFailed(true);
    } catch {
      if (alive.current) setPollFailed(true);
    }
  }, [batchId]);

  const phase = phaseOf(state);
  const running = state === null || phase === 'validating' || phase === 'committing';
  useEffect(() => {
    if (!batchId || !running) return;
    void refresh();
    const id = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(id);
  }, [batchId, running, refresh]);

  const upload = useCallback(async (file: File, mode: ImportMode) => {
    setUploading(true);
    setUploadError(undefined);
    try {
      const res = await fetch('/api/admin/imports', {
        method: 'POST',
        headers: {
          'x-file-name': encodeURIComponent(file.name),
          'x-import-mode': mode,
          'content-type': 'application/octet-stream',
        },
        body: file,
      });
      const body = (await res.json().catch(() => ({}))) as {
        batchId?: string;
        alreadyImportedAt?: string | null;
        error?: string;
      };
      if (!res.ok || !body.batchId) {
        setUploadError(body.error ?? 'INTERNAL');
        return;
      }
      setState(null);
      setSameFileAt(body.alreadyImportedAt ?? null);
      setBatchId(body.batchId);
      window.history.replaceState(null, '', `/admin/imports/new?batch=${body.batchId}`);
    } catch {
      setUploadError('NETWORK');
    } finally {
      setUploading(false);
    }
  }, []);

  const loadRow = useCallback(
    async (rowId: string) => {
      if (!batchId) return null;
      const r = await loadImportRowAction(batchId, rowId);
      return r.ok ? r.row : null;
    },
    [batchId],
  );

  return (
    <ImportWizardView
      t={t}
      lang={lang}
      user={user}
      nav={nav}
      phase={pollFailed && state === null ? 'error' : phase}
      fileName={state?.batch.fileName}
      alreadyImportedWhen={sameFileAt ? formatWhen(sameFileAt, lang) : undefined}
      fileErrors={state?.fileErrors}
      progress={state?.progress ?? undefined}
      counts={state?.batch.counts}
      attentionRows={state?.attentionRows}
      reportHref={batchId ? `/admin/imports/${batchId}` : '/admin/imports'}
      uploading={uploading}
      uploadError={uploadError}
      commitError={commitError}
      loadRow={loadRow}
      signOutAction={signOutAction}
      onRetry={() => {
        setPollFailed(false);
        void refresh();
      }}
      onValidate={(file, mode) => void upload(file, mode)}
      onSaveDecision={async (rowId, v) => {
        if (!batchId) return 'invalid';
        const r = await decideImportRowAction(batchId, rowId, v).catch(() => null);
        if (!r) return 'generic';
        if (!r.ok) return r.error;
        await refresh();
        return undefined;
      }}
      onCommit={async () => {
        if (!batchId) return;
        setCommitError(undefined);
        const r = await commitImportAction(batchId).catch(() => null);
        if (!r || !r.ok) setCommitError(r ? r.error : 'generic');
        await refresh();
      }}
      onDiscard={async () => {
        if (!batchId) return;
        const r = await discardImportAction(batchId).catch(() => null);
        if (r?.ok) router.push('/admin/imports');
        else setCommitError(r ? r.error : 'generic');
      }}
    />
  );
}
