'use client';

import { useCallback, useMemo } from 'react';
import type { ComponentProps } from 'react';
import { ImportReportView } from '@/components/admin/imports/import-report-view';
import {
  importStatusAction,
  loadImportRowAction,
  rollbackConfirmAction,
  rollbackPreviewAction,
} from '../actions';

type Props = Omit<ComponentProps<typeof ImportReportView>, 'loadRow' | 'rollbackActions'> & {
  batchId: string;
};

/** Binds the server actions to ADM-06 (server components cannot pass closures to a client view). */
export function ImportReportLive({ batchId, ...rest }: Props) {
  const loadRow = useCallback(
    async (rowId: string) => {
      const r = await loadImportRowAction(batchId, rowId);
      return r.ok ? r.row : null;
    },
    [batchId],
  );
  const rollbackActions = useMemo(
    () => ({
      loadPreview: async () => {
        const r = await rollbackPreviewAction(batchId);
        return r.ok ? r.preview : null;
      },
      confirm: async (typed: string) => {
        const r = await rollbackConfirmAction(batchId, typed);
        return r.ok ? undefined : r.error;
      },
      status: async () => {
        const r = await importStatusAction(batchId);
        return r.ok ? r.status : null;
      },
    }),
    [batchId],
  );
  return <ImportReportView {...rest} loadRow={loadRow} rollbackActions={rollbackActions} />;
}
