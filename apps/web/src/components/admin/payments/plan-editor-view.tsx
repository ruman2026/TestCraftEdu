'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AdminShell, type ShellUser } from '@/components/layout/admin-shell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/messages';
import { SelectField } from '@/components/ui/select-field';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import type { PlanDetailDTO } from '@/dto/admin/payments';
import { fmt, formatCount, type Dict } from '@/i18n';
import type { NavItem } from '@/lib/admin-nav';
import { useOnline } from '@/lib/use-online';
import { percentOff } from '@/components/student/pricing-views';
import { PlanStatusChip, termText } from './plans-view';
import { taka } from './shared';

// ADM-18 Plan editor (PRD I.1, I.2). Creating (`/admin/plans/new`) and editing share one form. The feature-limit table is
// the PlanFeatureLimit rows; an empty value means "unlimited". A price change applies to NEW submissions only.

export type PlanEditorStatus = 'success' | 'loading' | 'error' | 'offline';
export type PlanSaveResponse = { ok: true; planId?: string } | { ok: false; code: string };

const FEATURES = [
  'GUEST_EXPLANATION_VIEWS',
  'EXAMS_PER_DAY',
  'MODEL_TEST_ACCESS',
  'MISTAKE_PRACTICE_SESSIONS_PER_DAY',
  'BOOKMARK_MAX',
  'CQ_ANSWER_VIEW',
  'ANALYTICS_ADVANCED',
  'PDF_PAPER_GENERATION',
  'TEACHER_PRIVATE_QUESTIONS_MAX',
  'TEACHER_ONLINE_EXAMS_PER_MONTH',
  'PRACTICE_CHECKS_PER_DAY',
] as const;
type Feature = (typeof FEATURES)[number];
const PERIODS = ['DAY', 'MONTH', 'ENTITLEMENT', 'NONE'] as const;
type Limit = PlanDetailDTO['limits'][number];

export interface PlanFormValues {
  code: string;
  audience: 'STUDENT' | 'TEACHER';
  nameBn: string;
  nameEn: string;
  priceBdt: number;
  durationDays: number | null;
  fixedEndAt: string | null;
  rank: number;
  isPurchasable: boolean;
  status: 'ACTIVE' | 'HIDDEN' | 'RETIRED';
  sortOrder: number;
  /** Promo offer (P2-S10a): the crossed-out price, short badges, and the first-purchase-only rule. */
  compareAtPriceBdt: number | null;
  promoBadgeBn: string | null;
  promoBadgeEn: string | null;
  firstTimeOnly: boolean;
  limits: Limit[];
}
export type PlanSaveInput = Partial<PlanFormValues> & { create?: boolean };

export const NEW_PLAN: PlanFormValues = {
  code: '',
  audience: 'STUDENT',
  nameBn: '',
  nameEn: '',
  priceBdt: 0,
  durationDays: 30,
  fixedEndAt: null,
  rank: 1,
  isPurchasable: true,
  status: 'ACTIVE',
  sortOrder: 10,
  compareAtPriceBdt: null,
  promoBadgeBn: null,
  promoBadgeEn: null,
  firstTimeOnly: false,
  limits: [],
};

const dateOf = (iso: string | null) => (iso ? iso.slice(0, 10) : '');
const digits = (s: string) => s.replace(/[^0-9]/g, '');

export function PlanEditorView({
  t,
  user,
  nav,
  status,
  plan,
  onSave,
  signOutAction,
  referenceId,
  previewError,
  previewSaved,
}: {
  t: Dict;
  user: ShellUser;
  nav: NavItem[];
  status: PlanEditorStatus;
  /** null = a new plan. */
  plan: PlanDetailDTO | null;
  onSave?: (v: PlanSaveInput) => Promise<PlanSaveResponse>;
  signOutAction?: (formData: FormData) => void | Promise<void>;
  referenceId?: string;
  previewError?: string;
  previewSaved?: boolean;
}) {
  const e = t.adminPlans.editor;
  const router = useRouter();
  const online = useOnline();
  const offline = !online || status === 'offline';
  const creating = plan === null;
  const free = plan?.isFree ?? false;
  const initial: PlanFormValues = plan ? { ...plan } : NEW_PLAN;
  const [v, setV] = useState<PlanFormValues>(initial);
  const [termKind, setTermKind] = useState<'days' | 'fixed'>(initial.fixedEndAt ? 'fixed' : 'days');
  const [error, setError] = useState(previewError ?? '');
  const [saved, setSaved] = useState(previewSaved ?? false);
  const [working, setWorking] = useState(false);

  const set = <K extends keyof PlanFormValues>(k: K, val: PlanFormValues[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    setSaved(false);
  };
  const pp = t.student.plans.pricing;
  const offPct = free ? 0 : percentOff(v.priceBdt, v.compareAtPriceBdt);
  const limitOf = (k: Feature) => v.limits.find((l) => l.featureKey === k);
  const setLimit = (k: Feature, patch: Partial<Limit>) => {
    setSaved(false);
    setV((p) => {
      const cur: Limit = p.limits.find((l) => l.featureKey === k) ?? {
        featureKey: k,
        limitValue: null,
        period: 'NONE',
        enabled: false,
      };
      return {
        ...p,
        limits: [...p.limits.filter((l) => l.featureKey !== k), { ...cur, ...patch }],
      };
    });
  };

  /** The term goes to the server only when the admin changed it, so an old plan stays editable after its end date passes. */
  const termPatch = ():
    Pick<PlanFormValues, 'durationDays' | 'fixedEndAt'> | Record<string, never> => {
    // The end date is the END of that Dhaka day.
    const fixedEndAt =
      termKind === 'fixed' && v.fixedEndAt
        ? new Date(`${dateOf(v.fixedEndAt)}T23:59:59+06:00`).toISOString()
        : null;
    const durationDays = termKind === 'days' ? v.durationDays : null;
    if (
      plan &&
      durationDays === plan.durationDays &&
      dateOf(fixedEndAt) === dateOf(plan.fixedEndAt)
    )
      return {};
    return { durationDays, fixedEndAt };
  };

  const save = async () => {
    if (!onSave) return;
    setWorking(true);
    setError('');
    try {
      const body: PlanSaveInput = {
        nameBn: v.nameBn.trim(),
        nameEn: v.nameEn.trim(),
        rank: v.rank,
        sortOrder: v.sortOrder,
        limits: v.limits,
        ...(free
          ? {}
          : {
              priceBdt: v.priceBdt,
              isPurchasable: v.isPurchasable,
              status: v.status,
              compareAtPriceBdt: v.compareAtPriceBdt,
              promoBadgeBn: v.promoBadgeBn?.trim() ? v.promoBadgeBn.trim() : null,
              promoBadgeEn: v.promoBadgeEn?.trim() ? v.promoBadgeEn.trim() : null,
              firstTimeOnly: v.firstTimeOnly,
              ...termPatch(),
            }),
        ...(creating ? { create: true, code: v.code.trim(), audience: v.audience } : {}),
      };
      const r = await onSave(body);
      if (r.ok) {
        setSaved(true);
        if (creating && r.planId) router.push(`/admin/plans/${r.planId}`);
        else router.refresh();
      } else {
        const errs: Record<string, string> = t.adminPlans.errors;
        setError(errs[r.code] ?? t.adminPlans.errors.failed);
      }
    } catch {
      setError(t.adminPlans.errors.failed);
    } finally {
      setWorking(false);
    }
  };

  return (
    <AdminShell
      t={t}
      user={user}
      nav={nav}
      currentPath="/admin/plans"
      signOutAction={signOutAction}
    >
      <div className="flex max-w-[860px] flex-col gap-5">
        <Link href="/admin/plans" className="text-ui text-brand underline">
          {e.back}
        </Link>
        {offline && <Banner tone="offline">{t.common.offlineBanner}</Banner>}
        {status === 'loading' && (
          <DelayedSkeleton label={e.loading} delayMs={0}>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-8 w-56" />
              <Skeleton className="h-64" />
            </div>
          </DelayedSkeleton>
        )}
        {status === 'error' && (
          <ErrorState
            message={e.failed}
            referenceLabel={e.reference}
            referenceId={referenceId}
            action={
              <Button variant="secondary" onClick={() => router.refresh()}>
                {t.common.retry}
              </Button>
            }
          />
        )}
        {(status === 'success' || status === 'offline') && (
          <form
            className="flex flex-col gap-5"
            onSubmit={(ev) => {
              ev.preventDefault();
              void save();
            }}
          >
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-title text-ink desktop:text-display">
                {plan ? plan.nameBn : e.newTitle}
              </h1>
              {plan && <PlanStatusChip t={t} status={plan.status} />}
            </div>
            {free && <Banner tone="info">{e.freeNote}</Banner>}
            {error && (
              <Banner tone="error">
                <span data-testid="plan-error">{error}</span>
              </Banner>
            )}
            {saved && <Banner tone="success">{e.saved}</Banner>}

            <div className="grid gap-4 tablet:grid-cols-2">
              {plan ? (
                <p className="num text-caption text-ink-muted tablet:col-span-2">
                  {plan.code} · {termText(t, plan)}
                </p>
              ) : (
                <>
                  <TextField
                    label={e.code}
                    helper={e.codeHelp}
                    value={v.code}
                    onChange={(ev) => set('code', ev.target.value.toUpperCase())}
                    maxLength={40}
                    autoComplete="off"
                  />
                  <SelectField
                    label={e.audience}
                    value={v.audience}
                    onChange={(ev) => set('audience', ev.target.value as 'STUDENT' | 'TEACHER')}
                    options={[
                      { value: 'STUDENT', label: t.adminPlans.list.audience.STUDENT },
                      { value: 'TEACHER', label: t.adminPlans.list.audience.TEACHER },
                    ]}
                  />
                </>
              )}
              <TextField
                label={e.nameBn}
                value={v.nameBn}
                onChange={(ev) => set('nameBn', ev.target.value)}
                maxLength={120}
              />
              <TextField
                label={e.nameEn}
                value={v.nameEn}
                onChange={(ev) => set('nameEn', ev.target.value)}
                maxLength={120}
              />
              {!free && (
                <>
                  <TextField
                    label={e.price}
                    inputMode="numeric"
                    value={String(v.priceBdt)}
                    onChange={(ev) => set('priceBdt', Number(digits(ev.target.value)) || 0)}
                    helper={taka(t, v.priceBdt)}
                  />
                  <SelectField
                    label={e.termKind}
                    value={termKind}
                    onChange={(ev) => setTermKind(ev.target.value as 'days' | 'fixed')}
                    options={[
                      { value: 'days', label: e.termDays },
                      { value: 'fixed', label: e.termFixed },
                    ]}
                  />
                  {termKind === 'days' ? (
                    <TextField
                      label={e.durationDays}
                      inputMode="numeric"
                      value={v.durationDays === null ? '' : String(v.durationDays)}
                      onChange={(ev) =>
                        set('durationDays', Number(digits(ev.target.value)) || null)
                      }
                    />
                  ) : (
                    <TextField
                      label={e.fixedEndAt}
                      type="date"
                      value={dateOf(v.fixedEndAt)}
                      onChange={(ev) =>
                        set(
                          'fixedEndAt',
                          ev.target.value ? `${ev.target.value}T00:00:00.000Z` : null,
                        )
                      }
                    />
                  )}
                  <SelectField
                    label={e.status}
                    value={v.status}
                    onChange={(ev) => set('status', ev.target.value as PlanFormValues['status'])}
                    options={(['ACTIVE', 'HIDDEN', 'RETIRED'] as const).map((s) => ({
                      value: s,
                      label: t.adminPlans.list.status[s],
                    }))}
                  />
                </>
              )}
              <TextField
                label={e.rank}
                helper={e.rankHelp}
                inputMode="numeric"
                value={String(v.rank)}
                onChange={(ev) => set('rank', Number(digits(ev.target.value)) || 0)}
              />
              <TextField
                label={e.sortOrder}
                inputMode="numeric"
                value={String(v.sortOrder)}
                onChange={(ev) => set('sortOrder', Number(digits(ev.target.value)) || 0)}
              />
              {!free && (
                <label className="flex min-h-12 items-center gap-3 text-ui text-ink">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={v.isPurchasable}
                    onChange={(ev) => set('isPurchasable', ev.target.checked)}
                  />
                  {e.purchasable}
                </label>
              )}
            </div>

            {!free && (
              <section aria-labelledby="promo" className="flex flex-col gap-3">
                <h2 id="promo" className="text-section text-ink">
                  {e.promo}
                </h2>
                <p className="text-caption text-ink-muted">{e.promoHelp}</p>
                <div className="grid gap-4 tablet:grid-cols-2">
                  <TextField
                    label={e.compareAt}
                    inputMode="numeric"
                    placeholder={e.noOffer}
                    value={v.compareAtPriceBdt === null ? '' : String(v.compareAtPriceBdt)}
                    onChange={(ev) => {
                      const n = Number(digits(ev.target.value));
                      set('compareAtPriceBdt', n > 0 ? n : null);
                    }}
                    helper={
                      v.compareAtPriceBdt !== null && v.compareAtPriceBdt > v.priceBdt
                        ? fmt(e.discountPreview, {
                            n: formatCount(
                              Math.floor(
                                ((v.compareAtPriceBdt - v.priceBdt) * 100) / v.compareAtPriceBdt,
                              ),
                              'bn',
                            ),
                          })
                        : v.compareAtPriceBdt !== null
                          ? e.compareAtTooLow
                          : undefined
                    }
                  />
                  <label className="flex min-h-12 items-center gap-3 text-ui text-ink">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={v.firstTimeOnly}
                      onChange={(ev) => set('firstTimeOnly', ev.target.checked)}
                    />
                    <span className="flex flex-col">
                      {e.firstTimeOnly}
                      <span className="text-caption text-ink-muted">{e.firstTimeOnlyHelp}</span>
                    </span>
                  </label>
                  <TextField
                    label={e.badgeBn}
                    value={v.promoBadgeBn ?? ''}
                    onChange={(ev) => set('promoBadgeBn', ev.target.value)}
                    maxLength={40}
                    autoComplete="off"
                  />
                  <TextField
                    label={e.badgeEn}
                    value={v.promoBadgeEn ?? ''}
                    onChange={(ev) => set('promoBadgeEn', ev.target.value)}
                    maxLength={40}
                    autoComplete="off"
                  />
                </div>
              </section>
            )}

            <section aria-labelledby="limits" className="flex flex-col gap-2">
              <h2 id="limits" className="text-section text-ink">
                {e.limits}
              </h2>
              <p className="text-caption text-ink-muted">{e.limitsHelp}</p>
              <ul
                className="flex flex-col divide-y divide-hairline border-y border-hairline"
                data-testid="limit-rows"
              >
                {FEATURES.map((k) => {
                  const l = limitOf(k);
                  return (
                    <li
                      key={k}
                      className="flex flex-col gap-2 py-3 desktop:flex-row desktop:items-end"
                    >
                      <span className="text-ui text-ink desktop:w-60">{e.features[k]}</span>
                      <TextField
                        label={e.value}
                        inputMode="numeric"
                        placeholder={e.unlimited}
                        value={l?.limitValue == null ? '' : String(l.limitValue)}
                        onChange={(ev) =>
                          setLimit(k, {
                            limitValue:
                              ev.target.value === '' ? null : Number(digits(ev.target.value)),
                          })
                        }
                      />
                      <SelectField
                        label={e.period}
                        value={l?.period ?? 'NONE'}
                        onChange={(ev) =>
                          setLimit(k, { period: ev.target.value as Limit['period'] })
                        }
                        options={PERIODS.map((p) => ({ value: p, label: e.periods[p] }))}
                      />
                      <label className="flex min-h-12 items-center gap-2 text-ui text-ink">
                        <input
                          type="checkbox"
                          className="size-5"
                          checked={l?.enabled ?? false}
                          onChange={(ev) => setLimit(k, { enabled: ev.target.checked })}
                        />
                        {e.enabled}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section
              aria-labelledby="preview"
              className="flex flex-col gap-2 rounded-card border border-hairline p-4"
            >
              <h2 id="preview" className="text-section text-ink">
                {e.preview}
              </h2>
              {!free && (offPct > 0 || v.promoBadgeBn?.trim() || v.firstTimeOnly) && (
                <div
                  className="flex flex-wrap items-center gap-x-3 gap-y-1"
                  data-testid="offer-preview"
                >
                  {v.promoBadgeBn?.trim() && (
                    <span className="rounded-control bg-brand-tint px-2 py-[2px] text-caption text-brand">
                      {v.promoBadgeBn.trim()}
                    </span>
                  )}
                  {offPct > 0 && v.compareAtPriceBdt !== null && (
                    <>
                      <span className="num text-ui text-ink-muted line-through">
                        <span className="sr-only">{pp.was} </span>
                        {taka(t, v.compareAtPriceBdt)}
                      </span>
                      <span className="num rounded-control bg-success-tint px-2 py-[2px] text-caption text-success-text">
                        {fmt(pp.percentOff, { n: formatCount(offPct, 'bn') })}
                      </span>
                    </>
                  )}
                  {v.firstTimeOnly && (
                    <span className="text-caption text-ink-muted">{pp.firstTimeNote}</span>
                  )}
                </div>
              )}
              <p className="text-ui text-ink">
                {v.nameBn || '—'} · {free ? t.adminPlans.list.free : taka(t, v.priceBdt)}
                {' · '}
                {termKind === 'days'
                  ? v.durationDays
                    ? fmt(t.adminPlans.list.days, { n: formatCount(v.durationDays, 'bn') })
                    : '—'
                  : v.fixedEndAt
                    ? fmt(t.adminPlans.list.until, { date: dateOf(v.fixedEndAt) })
                    : '—'}
              </p>
            </section>

            <div>
              <Button
                type="submit"
                loading={working}
                loadingLabel={e.saving}
                disabled={offline || !onSave}
              >
                {creating ? e.create : e.save}
              </Button>
            </div>
          </form>
        )}
      </div>
    </AdminShell>
  );
}
