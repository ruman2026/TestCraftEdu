'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useStudent } from '@/components/student/student-context';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { PlanLimitSheet } from '@/components/student/plan-limit-sheet';
import { startResultSchema } from '@/dto/exam/attempt';
import { planLimitSchema, type PlanLimitBody } from '@/dto/plans/limit';
import { fmt, formatCount } from '@/i18n';
import { useOnline } from '@/lib/use-online';
import { deviceId } from './live/idb';
import { z } from 'zod';

// OV-14 exam start sheet and the create-then-start call it makes. The exam is created only when the student confirms
// (POST /api/exams) and the attempt started right after (POST /api/attempts); the timer begins at the attempt.

const created = z.object({ examId: z.uuid() }).loose();

export type StartResult =
  | { ok: true; attemptId: string }
  | { ok: false; code: 'POOL_TOO_SMALL'; available: number }
  /** 409 PLAN_LIMIT: the Free exams-per-day allowance, or a Premium model test (OV-12). */
  | { ok: false; code: 'PLAN_LIMIT'; body: PlanLimitBody }
  | { ok: false; code: 'NET' | 'FAILED' | 'LOGIN_REQUIRED' | 'IN_EXAM' };

async function post(
  path: string,
  body: unknown,
): Promise<{ status: number; json: unknown } | null> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch {
    return null;
  }
}

export async function startAttemptFor(examId: string): Promise<StartResult> {
  const r = await post('/api/attempts', { examId, deviceId: deviceId() });
  if (!r) return { ok: false, code: 'NET' };
  if (r.status === 401) return { ok: false, code: 'LOGIN_REQUIRED' };
  if (r.status === 409) {
    const l = planLimitSchema.safeParse(r.json);
    if (l.success) return { ok: false, code: 'PLAN_LIMIT', body: l.data };
  }
  if (r.status !== 200 && r.status !== 201)
    return { ok: false, code: r.status >= 500 ? 'NET' : 'FAILED' };
  const p = startResultSchema.safeParse(r.json);
  return p.success ? { ok: true, attemptId: p.data.attemptId } : { ok: false, code: 'FAILED' };
}

export async function createAndStart(body: Record<string, unknown>): Promise<StartResult> {
  const r = await post('/api/exams', body);
  if (!r) return { ok: false, code: 'NET' };
  if (r.status === 401) return { ok: false, code: 'LOGIN_REQUIRED' };
  if (r.status === 422) {
    const j = r.json as { available?: unknown } | null;
    return {
      ok: false,
      code: 'POOL_TOO_SMALL',
      available: typeof j?.available === 'number' ? j.available : 0,
    };
  }
  if (r.status !== 201) return { ok: false, code: r.status >= 500 ? 'NET' : 'FAILED' };
  const p = created.safeParse(r.json);
  if (!p.success) return { ok: false, code: 'FAILED' };
  return startAttemptFor(p.data.examId);
}

export interface StartFacts {
  count: number;
  minutes: number;
  negativeMarks: number;
}

/** OV-14. `begin` creates (if needed) and starts the attempt; success navigates to the live runner. */
export function StartSheet({
  facts,
  begin,
  onClose,
}: {
  facts: StartFacts;
  begin: () => Promise<StartResult>;
  onClose: () => void;
}) {
  const { c, lang } = useStudent();
  const t = c.student.exams;
  const router = useRouter();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [limited, setLimited] = useState<PlanLimitBody | null>(null);

  const go = async () => {
    setBusy(true);
    setFailed(null);
    const r = await begin();
    if (r.ok) {
      router.push(`/exams/attempt/${r.attemptId}`);
      return;
    }
    setBusy(false);
    if (r.code === 'PLAN_LIMIT') return setLimited(r.body);
    setFailed(
      r.code === 'POOL_TOO_SMALL'
        ? fmt(t.builder.poolSmall, { n: formatCount(r.available, lang) })
        : r.code === 'NET'
          ? t.startSheet.needsNet
          : r.code === 'LOGIN_REQUIRED'
            ? t.builder.needsNet
            : t.startSheet.failed,
    );
  };

  if (limited) return <PlanLimitSheet body={limited} lang={lang} c={c} onClose={onClose} />;

  return (
    <Dialog open onClose={() => !busy && onClose()} title={t.startSheet.title} wide>
      <ul className="flex flex-col gap-1 text-ui text-ink" data-testid="start-facts">
        <li>
          {fmt(t.startSheet.facts, {
            count: formatCount(facts.count, lang),
            minutes: formatCount(facts.minutes, lang),
          })}
        </li>
        <li>
          {facts.negativeMarks > 0
            ? fmt(t.startSheet.negative, { n: formatCount(facts.negativeMarks, lang) })
            : t.startSheet.noNegative}
        </li>
        <li className="text-ink-muted">{t.startSheet.timerNote}</li>
      </ul>
      {!online && <Banner tone="offline">{t.startSheet.needsNet}</Banner>}
      {failed && <Banner tone="error">{failed}</Banner>}
      <div className="flex flex-col gap-2">
        <Button
          fullWidth
          loading={busy}
          loadingLabel={c.common.working}
          disabled={!online}
          onClick={() => void go()}
        >
          {t.startSheet.go}
        </Button>
        <Button variant="ghost" fullWidth disabled={busy} onClick={onClose}>
          {t.deviceSheet.cancel}
        </Button>
      </div>
    </Dialog>
  );
}
