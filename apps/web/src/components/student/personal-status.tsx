'use client';

import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { fmt, formatCount } from '@/i18n';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { BookmarkIcon, CheckCircleIcon, CircleIcon, XOctagonIcon } from '@/components/ui/icons';
import { cn } from '@/components/ui/cn';
import {
  STATUS_MAX_CODES,
  statusResponseSchema,
  type QuestionStatus,
} from '@/dto/student/personal';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { ReportButton } from './report-button';
import { SignInSheet } from './sign-in-sheet';
import { useStudent } from './student-context';

// Personal state on top of public pages (PRD C.6, C.10, K.7). The server HTML of PUB-06, PUB-07 and the lists is the
// same for everyone; this provider asks GET /api/me/status AFTER hydration and only a signed-in student gets
// anything back (guests get 401 and see no dots). So there is no personal state, and no answer, in any cached HTML.

export interface PersonalEntry {
  status: QuestionStatus;
  bookmarked: boolean;
}
type Phase = 'loading' | 'guest' | 'ready' | 'error';

interface Ctx {
  phase: Phase;
  items: Record<string, PersonalEntry>;
  setBookmarked: (code: string, on: boolean) => void;
}
const PersonalCtx = createContext<Ctx | null>(null);

export interface PersonalPreview {
  phase: Phase;
  items?: Record<string, PersonalEntry>;
}

/** Loads the status of `codes` once they are known (chunks of 100) and shares it with every dot and bookmark button below. */
export function PersonalStatusProvider({
  codes,
  preview,
  children,
}: {
  codes: readonly string[];
  /** Preview gallery and tests: fixed state, no network. */
  preview?: PersonalPreview;
  children: ReactNode;
}) {
  const [phase, setPhase] = useState<Phase>(preview?.phase ?? 'loading');
  const [items, setItems] = useState<Record<string, PersonalEntry>>(preview?.items ?? {});
  const key = useMemo(() => [...new Set(codes)].sort().join(','), [codes]);

  useEffect(() => {
    if (preview || key === '') return;
    const ctl = new AbortController();
    const all = key.split(',');
    const chunks: string[][] = [];
    for (let i = 0; i < all.length; i += STATUS_MAX_CODES)
      chunks.push(all.slice(i, i + STATUS_MAX_CODES));
    void (async () => {
      try {
        const merged: Record<string, PersonalEntry> = {};
        for (const chunk of chunks) {
          const res = await fetch(`/api/me/status?codes=${chunk.join(',')}`, {
            credentials: 'same-origin',
            cache: 'no-store',
            signal: ctl.signal,
          });
          if (res.status === 401 || res.status === 403) return setPhase('guest');
          if (!res.ok) return setPhase('error');
          const parsed = statusResponseSchema.safeParse(await res.json().catch(() => null));
          if (!parsed.success) return setPhase('error');
          Object.assign(merged, parsed.data.items);
        }
        setItems(merged);
        setPhase('ready');
      } catch {
        if (!ctl.signal.aborted) setPhase('error'); // offline or failed: no dots, the page is unaffected
      }
    })();
    return () => ctl.abort();
  }, [key, preview]);

  const setBookmarked = useCallback((code: string, on: boolean) => {
    setItems((m) => ({
      ...m,
      [code]: { status: m[code]?.status ?? 'unseen', bookmarked: on },
    }));
  }, []);

  const value = useMemo(() => ({ phase, items, setBookmarked }), [phase, items, setBookmarked]);
  return <PersonalCtx.Provider value={value}>{children}</PersonalCtx.Provider>;
}

const FALLBACK: Ctx = { phase: 'guest', items: {}, setBookmarked: () => undefined };
export const usePersonal = (): Ctx => useContext(PersonalCtx) ?? FALLBACK;

/** ○ না দেখা / ✓ ঠিক / ✗ ভুল: icon + accessible label, never colour alone (DESIGN_SYSTEM). Nothing until signed-in data is in. */
export function StatusDot({ code }: { code: string }) {
  const { c } = useStudent();
  const { phase, items } = usePersonal();
  const entry = items[code];
  if (phase !== 'ready' || !entry) return null;
  const label = c.student.personal.status[entry.status];
  const Icon =
    entry.status === 'correct'
      ? CheckCircleIcon
      : entry.status === 'wrong'
        ? XOctagonIcon
        : CircleIcon;
  const tone =
    entry.status === 'correct'
      ? 'text-success-ui'
      : entry.status === 'wrong'
        ? 'text-danger-ui'
        : 'text-ink-subtle';
  return (
    <span
      className={cn('inline-flex items-center gap-1 text-caption text-ink-muted', tone)}
      data-testid="status-dot"
      data-status={entry.status}
    >
      <Icon size={18} />
      <span className="text-ink-muted">{label}</span>
    </span>
  );
}

type GoogleAction = (formData: FormData) => void | Promise<void>;

interface Toggle {
  bookmarked: boolean;
  count: number;
  limit: number | null;
}

/**
 * The bookmark button (PRD C.6): signed-in = an idempotent toggle; a guest gets the OV-10 sheet; at the Free limit a
 * clear sheet explains it and points to My Bookmarks (nothing is ever deleted for the student).
 */
export function BookmarkButton({
  code,
  signInNext,
  googleAction,
}: {
  code: string;
  signInNext: string;
  googleAction?: GoogleAction;
}) {
  const { lang, c } = useStudent();
  const b = c.student.personal.bookmark;
  const { items, setBookmarked } = usePersonal();
  const on = items[code]?.bookmarked === true;
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<'login' | 'limit' | null>(null);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState<{ count: number; limit: number } | null>(null);

  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/bookmarks/${code}`, {
        method: on ? 'DELETE' : 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const body: unknown = await res.json().catch(() => null);
      if (res.status === 401) return setSheet('login');
      if (res.status === 409 && body && typeof body === 'object') {
        const o = body as Partial<Toggle> & { code?: string };
        if (o.code === 'BOOKMARK_LIMIT' && typeof o.limit === 'number') {
          setLimit({ count: o.count ?? o.limit, limit: o.limit });
          return setSheet('limit');
        }
      }
      if (!res.ok || !body || typeof body !== 'object' || !('bookmarked' in body))
        return setFailed(true);
      setBookmarked(code, (body as Toggle).bookmarked);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        aria-pressed={on}
        data-testid="bookmark-button"
        className={cn(buttonClass('ghost'), 'min-h-12 gap-2 px-3', on && 'text-brand')}
      >
        <BookmarkIcon size={20} filled={on} />
        <span className="text-ui">{on ? b.remove : b.add}</span>
      </button>
      {failed && (
        <p role="status" className="text-caption text-danger-text">
          {b.failed}
        </p>
      )}
      {sheet === 'login' && (
        <SignInSheet
          kind="login-practice"
          c={c}
          next={signInNext}
          googleAction={googleAction}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'limit' && limit && (
        <Dialog open onClose={() => setSheet(null)} title={b.limitTitle} wide>
          <p className="text-ui text-ink-muted" data-testid="bookmark-limit">
            {fmt(b.limitBody, {
              limit: formatCount(limit.limit, lang),
              count: formatCount(limit.count, lang),
            })}
          </p>
          <div className="flex flex-col gap-3">
            <Link href={STUDENT_ROUTES.bookmarks} className={buttonClass('primary', true)}>
              {b.limitManage}
            </Link>
            <Button variant="ghost" fullWidth onClick={() => setSheet(null)}>
              {b.limitClose}
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** The row above a question: its status dot on the left, "report a mistake" and the bookmark button on the right. */
export function PersonalBar({
  code,
  signInNext,
  googleAction,
}: {
  code: string;
  signInNext: string;
  googleAction?: GoogleAction;
}) {
  return (
    <div
      className="flex min-h-12 flex-wrap items-center justify-between gap-x-3"
      data-testid="personal-bar"
    >
      <div className="min-w-0">
        <StatusDot code={code} />
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <ReportButton code={code} />
        <BookmarkButton code={code} signInNext={signInNext} googleAction={googleAction} />
      </div>
    </div>
  );
}
