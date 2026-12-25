'use client';

import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { ModelTestEditorDTO } from '@/dto/admin/model-tests';
import { fmt, formatCount, type Dict } from '@/i18n';
import { numText, windowText, whenText } from '@/components/exam/format';

// OV-43 Publish confirmation (PRD G.1). Shows what is about to be locked (question count, duration, window, ranked
// flag, result release) and how many questions will move to a newer version; confirming pins every question's current
// version and writes the audit entry on the server.

export function PublishModelTestDialog({
  t,
  data,
  open,
  working,
  error,
  offline,
  onConfirm,
  onClose,
}: {
  t: Dict;
  data: ModelTestEditorDTO;
  open: boolean;
  working: boolean;
  error: string;
  offline: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const d = t.modelTestsAdmin.publishDialog;
  const m = t.modelTestsAdmin;
  const s = data.settings;
  const outdated = data.questions.filter((q) => q.outdated).length;
  return (
    <Dialog open={open} onClose={onClose} title={d.title} wide>
      <div className="flex flex-col gap-4" data-testid="publish-dialog">
        <p className="text-ui text-ink-muted">{d.body}</p>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-ui">
          <dt className="text-ink-muted">{d.questions}</dt>
          <dd className="num text-ink">{formatCount(data.questions.length, 'bn')}</dd>
          <dt className="text-ink-muted">{d.duration}</dt>
          <dd className="num text-ink">
            {fmt(t.student.exams.intro.minutes, { n: formatCount(s.durationMinutes, 'bn') })}
          </dd>
          <dt className="text-ink-muted">{t.student.exams.intro.negative}</dt>
          <dd className="num text-ink">{numText(s.negativeMarksPerWrong, 'bn')}</dd>
          <dt className="text-ink-muted">{d.window}</dt>
          <dd className="text-ink">
            {windowText(s.windowStartAt, s.windowEndAt, 'bn', {
              range: m.windowRange,
              from: m.windowFrom,
              until: m.windowUntil,
              anytime: m.anytime,
            })}
          </dd>
          <dt className="text-ink-muted">{d.ranked}</dt>
          <dd className="text-ink">{s.ranked ? d.yes : d.no}</dd>
          <dt className="text-ink-muted">{d.release}</dt>
          <dd className="text-ink">
            {s.resultReleaseAt ? whenText(s.resultReleaseAt, 'bn') : d.immediately}
          </dd>
        </dl>
        {outdated > 0 && (
          <Banner tone="info">{fmt(d.repinNote, { n: formatCount(outdated, 'bn') })}</Banner>
        )}
        {s.ranked && <Banner tone="warning">{m.editor.rankedHelper}</Banner>}
        {error && (
          <p role="alert" className="text-ui text-danger-text" data-testid="publish-error">
            {error}
          </p>
        )}
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        <div className="flex flex-col gap-3">
          <Button
            fullWidth
            loading={working}
            loadingLabel={d.working}
            disabled={offline}
            onClick={onConfirm}
          >
            {d.confirm}
          </Button>
          <Button variant="ghost" fullWidth onClick={onClose}>
            {t.common.cancel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
