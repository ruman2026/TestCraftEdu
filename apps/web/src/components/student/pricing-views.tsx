'use client';

import { useState } from 'react';
import { fmt, formatCount, type Lang } from '@/i18n';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton } from '@/components/ui/button';
import { CheckIcon, XIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import type { PlanCardDTO, PlanFeatureDTO, PricingDTO } from '@/dto/plans/pricing';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import { useSignedIn } from '@/lib/use-signed-in';
import type { StudentCopy } from './copy';
import { SignInSheet } from './sign-in-sheet';
import { useStudent } from './student-context';

// PUB-14 `/pricing` (PRD I.1, I.2, K.7; UI_PAGE_INVENTORY PUB-14). The HTML is the same for everyone (public, cached):
// plans, prices and limits come from the plan rows. A guest who presses "প্রিমিয়াম নাও" gets the OV-10 sheet; a signed-in
// student goes straight to STU-16. The honest line (MCQ answers and explanations are always free; scoped to MCQ in P2-S10a, CQ answers are Premium on gated chapters) is always on the page.

export type PricingPreview = {
  state?: 'loading' | 'offline' | 'error';
  delayMs?: number;
  /** Gallery: the signed-in state is fixed (no network). */
  signedIn?: boolean;
  /** Gallery: open the guest sign-in sheet on arrival. */
  sheet?: boolean;
};

export const money = (n: number, lang: Lang) => `৳${formatCount(n, lang)}`;

/** Whole percent off, rounded down so the pill never promises more than the prices show (0 when there is no real offer). */
export function percentOff(price: number, compareAt: number | null | undefined): number {
  if (compareAt === null || compareAt === undefined || compareAt <= price) return 0;
  return Math.max(0, Math.min(99, Math.floor(((compareAt - price) * 100) / compareAt)));
}

/** One feature line as a sentence ("দিনে ৩টি পরীক্ষা", "সীমাহীন বুকমার্ক"). */
export function featureText(f: PlanFeatureDTO, c: StudentCopy, lang: Lang): string {
  const t = c.student.plans.feature;
  const n = f.limit === null ? '' : formatCount(f.limit, lang);
  switch (f.featureKey) {
    case 'EXAMS_PER_DAY':
      return f.limit === null ? t.examsUnlimited : fmt(t.examsLimited, { n });
    case 'MISTAKE_PRACTICE_SESSIONS_PER_DAY':
      return f.limit === null ? t.mistakesUnlimited : fmt(t.mistakesLimited, { n });
    case 'PRACTICE_CHECKS_PER_DAY':
      return f.limit === null ? t.checksUnlimited : fmt(t.checksLimited, { n });
    case 'BOOKMARK_MAX':
      return f.limit === null ? t.bookmarksUnlimited : fmt(t.bookmarksLimited, { n });
    case 'MODEL_TEST_ACCESS':
      return f.enabled ? t.modelTestsOn : t.modelTestsOff;
  }
}

/** "৩০ দিন", or "২০২৭-০৬-৩০ পর্যন্ত" for a plan with a fixed end date. */
export function termText(
  p: Pick<PlanCardDTO, 'durationDays' | 'fixedEndAt'>,
  c: StudentCopy,
  lang: Lang,
): string {
  if (p.fixedEndAt)
    return fmt(c.student.plans.history.until, {
      date: new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Dhaka',
      }).format(new Date(p.fixedEndAt)),
    });
  return p.durationDays === null
    ? ''
    : fmt(c.student.plans.pricing.days, { n: formatCount(p.durationDays, lang) });
}

function Skel({ title, label, delayMs }: { title: string; label: string; delayMs: number }) {
  return (
    <div className="flex flex-col gap-4" data-testid="pricing-loading">
      <h1 className="text-title text-ink">{title}</h1>
      <DelayedSkeleton delayMs={delayMs} label={label}>
        <Skeleton className="h-40 w-full" />
        <Skeleton className="mt-3 h-40 w-full" />
      </DelayedSkeleton>
    </div>
  );
}

export function PricingScreen({ data, preview }: { data: PricingDTO; preview?: PricingPreview }) {
  const { lang, c } = useStudent();
  const t = c.student.plans.pricing;
  const online = useOnline();
  const offline = preview?.state === 'offline' || !online;
  const signedIn = useSignedIn(preview?.signedIn);
  const [sheetFor, setSheetFor] = useState<string | null>(preview?.sheet ? 'preview' : null);

  if (preview?.state === 'loading')
    return <Skel title={t.title} label={c.common.working} delayMs={preview.delayMs ?? 0} />;

  const buyable = data.plans.filter((p) => !p.isFree);
  return (
    <div className="flex flex-col gap-6" data-testid="pricing">
      <header className="flex flex-col gap-2">
        <h1 className="text-title text-ink">{t.title}</h1>
        <p className="text-ui text-ink" data-testid="pricing-honest">
          {t.honest}
        </p>
      </header>
      {offline && <Banner tone="offline">{c.student.me.offline}</Banner>}
      {preview?.state === 'error' ? (
        <ErrorState
          message={t.failed}
          referenceLabel={c.student.me.reference}
          action={
            <LinkButton href={STUDENT_ROUTES.pricing} variant="secondary">
              {c.common.retry}
            </LinkButton>
          }
        />
      ) : buyable.length === 0 ? (
        <EmptyState message={t.empty} />
      ) : (
        <ul className="grid gap-4 desktop:grid-cols-3" data-testid="plan-list">
          {data.plans.map((p) => {
            const off = p.isFree ? 0 : percentOff(p.priceBdt, p.compareAtPriceBdt);
            const badge = lang === 'bn' ? p.promoBadgeBn : p.promoBadgeEn;
            return (
              <li
                key={p.code}
                className="flex flex-col gap-3 rounded-control border border-hairline bg-surface p-4"
                data-testid={`plan-${p.code}`}
              >
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-section text-ink">{lang === 'bn' ? p.nameBn : p.nameEn}</h2>
                    {!p.isFree && badge && (
                      <span
                        className="rounded-control bg-brand-tint px-2 py-[2px] text-caption text-brand"
                        data-testid="promo-badge"
                      >
                        {badge}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="num text-title text-ink">
                      {money(p.isFree ? 0 : p.priceBdt, lang)}
                    </p>
                    {off > 0 && p.compareAtPriceBdt && (
                      <>
                        <p
                          className="num text-ui text-ink-muted line-through"
                          data-testid="compare-at"
                        >
                          <span className="sr-only">{t.was} </span>
                          {money(p.compareAtPriceBdt, lang)}
                        </p>
                        <span
                          className="num rounded-control bg-success-tint px-2 py-[2px] text-caption text-success-text"
                          data-testid="percent-off"
                        >
                          {fmt(t.percentOff, { n: formatCount(off, lang) })}
                        </span>
                      </>
                    )}
                  </div>
                  {!p.isFree && (
                    <p className="text-caption text-ink-muted">{termText(p, c, lang)}</p>
                  )}
                  {!p.isFree && p.firstTimeOnly && (
                    <p className="text-caption text-ink-muted" data-testid="first-time-note">
                      {t.firstTimeNote}
                    </p>
                  )}
                </div>
                <ul className="flex flex-col gap-2" aria-label={t.includes}>
                  {p.features.map((f) => (
                    <li key={f.featureKey} className="flex items-start gap-2 text-ui text-ink">
                      {f.enabled ? (
                        <CheckIcon size={18} className="mt-[2px] shrink-0 text-success-ui" />
                      ) : (
                        <XIcon size={18} className="mt-[2px] shrink-0 text-ink-subtle" />
                      )}
                      <span className={f.enabled ? '' : 'text-ink-muted'}>
                        {featureText(f, c, lang)}
                      </span>
                    </li>
                  ))}
                </ul>
                {!p.isFree &&
                  (signedIn ? (
                    <LinkButton href={STUDENT_ROUTES.premium(p.code)} fullWidth>
                      {t.buy}
                    </LinkButton>
                  ) : (
                    <Button fullWidth onClick={() => setSheetFor(p.code)}>
                      {t.buy}
                    </Button>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
      {sheetFor && (
        <SignInSheet
          kind="login-premium"
          c={c}
          next={sheetFor === 'preview' ? STUDENT_ROUTES.pricing : STUDENT_ROUTES.premium(sheetFor)}
          onClose={() => setSheetFor(null)}
        />
      )}
    </div>
  );
}
