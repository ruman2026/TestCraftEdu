'use client';

import { useRef, useState, type FormEvent } from 'react';
import { fmt, formatCount, type Lang } from '@/i18n';
import { Banner } from '@/components/ui/banner';
import { Button, LinkButton } from '@/components/ui/button';
import { CheckIcon } from '@/components/ui/icons';
import { EmptyState } from '@/components/ui/messages';
import { DelayedSkeleton, Skeleton } from '@/components/ui/states';
import { TextField } from '@/components/ui/text-field';
import { submittedPaymentSchema, type CheckoutDTO } from '@/dto/plans/payments';
import { normalizeAmountBdt, normalizeMsisdn, normalizeTrxId } from '@/lib/payments/normalize';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import { useOnline } from '@/lib/use-online';
import { money, termText } from './pricing-views';
import { useStudent } from './student-context';
import { VerifyEmailSheet, type VerifyPhase } from './verify-email-sheet';

// STU-16 `/premium/[planCode]` (PRD I.3, I.5; UI_PAGE_INVENTORY STU-16). The server page has already authorized the
// student and read the plan, the active receiving number and the student's own reference code. Everything the form
// sends is validated again on the server; the checks here only save a round trip. The typed values are kept when a
// submit fails or the phone is offline.

type Field = 'senderMsisdn' | 'trxId' | 'amountBdt';
type Banner_ =
  | 'duplicate'
  | 'pending-cap'
  | 'rate-limited'
  | 'failed'
  | 'unverified'
  | 'first-time'
  | 'first-time-pending'
  | null;

export type CheckoutPreview = {
  state?:
    | 'loading'
    | 'offline'
    | 'done'
    | 'field-errors'
    | 'duplicate'
    | 'pending-cap'
    | 'rate-limited'
    | 'first-time'
    | 'submitting';
  delayMs?: number;
  verify?: VerifyPhase;
  /** Gallery: show the verify sheet on arrival. */
  sheet?: boolean;
};

function Steps({ data, lang }: { data: CheckoutDTO; lang: Lang }) {
  const { c } = useStudent();
  const t = c.student.plans.checkout;
  const amount = formatCount(data.plan.priceBdt, lang);
  return (
    <section aria-labelledby="co-steps" className="flex flex-col gap-3">
      <h2 id="co-steps" className="text-section text-ink">
        {t.stepsTitle}
      </h2>
      <ol className="flex list-decimal flex-col gap-2 ps-5 text-ui text-ink" data-testid="co-steps">
        <li>{t.step1}</li>
        <li>{fmt(t.step2, { amount })}</li>
        <li>{fmt(t.step3, { code: data.referenceCode })}</li>
        <li>{t.step4}</li>
      </ol>
    </section>
  );
}

function CopyButton({ value, label, done }: { value: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      onClick={() => {
        void navigator.clipboard
          ?.writeText(value)
          .then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          })
          .catch(() => undefined);
      }}
    >
      {copied ? (
        <>
          <CheckIcon size={16} />
          {done}
        </>
      ) : (
        label
      )}
    </Button>
  );
}

export function CheckoutScreen({
  data,
  blocked = null,
  preview,
}: {
  /** null = the plan cannot be bought (retired, hidden, free or unknown, or `blocked`). */
  data: CheckoutDTO | null;
  /**
   * A first-time offer this student cannot take: `used` = they have paid before, `pending` = one is already waiting
   * for review (P2-S10a).
   */
  blocked?: 'used' | 'pending' | null;
  preview?: CheckoutPreview;
}) {
  const { lang, c } = useStudent();
  const t = c.student.plans.checkout;
  const online = useOnline();
  const offline = preview?.state === 'offline' || !online;
  const pv = preview?.state;

  const [sender, setSender] = useState(pv === 'field-errors' ? '0171' : '');
  const [trx, setTrx] = useState(
    pv === 'duplicate' ? '9BH2KX4LQ1' : pv === 'field-errors' ? 'ab1' : '',
  );
  const [amount, setAmount] = useState(data ? String(data.plan.priceBdt) : '');
  const [errors, setErrors] = useState<Field[]>(
    pv === 'field-errors' ? ['senderMsisdn', 'trxId'] : [],
  );
  const [banner, setBanner] = useState<Banner_>(
    pv === 'duplicate'
      ? 'duplicate'
      : pv === 'pending-cap'
        ? 'pending-cap'
        : pv === 'rate-limited'
          ? 'rate-limited'
          : pv === 'first-time'
            ? 'first-time'
            : null,
  );
  const [busy, setBusy] = useState(pv === 'submitting');
  const [done, setDone] = useState(pv === 'done');
  const [sheet, setSheet] = useState(preview?.sheet ?? (data ? !data.emailVerified : false));
  // One Idempotency-Key per distinct form content: a retry of the same submit repeats the key (no second payment), and
  // changing a field starts a new one (PRD I.5).
  const keyRef = useRef<string>('');
  const touch = () => {
    keyRef.current = '';
  };

  if (preview?.state === 'loading')
    return (
      <div className="flex flex-col gap-4" data-testid="checkout-loading">
        <h1 className="text-title text-ink">{t.title}</h1>
        <DelayedSkeleton delayMs={preview.delayMs ?? 0} label={c.common.working}>
          <Skeleton className="h-40 w-full" />
          <Skeleton className="mt-3 h-56 w-full" />
        </DelayedSkeleton>
      </div>
    );

  if (!data)
    return (
      <div className="flex flex-col gap-4" data-testid="checkout-unavailable">
        <h1 className="text-title text-ink">{t.title}</h1>
        <EmptyState
          message={
            blocked === 'used'
              ? t.firstTimeUsed
              : blocked === 'pending'
                ? t.firstTimePending
                : t.unavailable
          }
          action={<LinkButton href={STUDENT_ROUTES.pricing}>{t.back}</LinkButton>}
        />
      </div>
    );

  const planName = lang === 'bn' ? data.plan.nameBn : data.plan.nameEn;
  const eta = data.etaText ?? t.doneEta;

  if (done)
    return (
      <div className="flex flex-col gap-4" data-testid="checkout-done">
        <h1 className="text-title text-ink">{t.doneTitle}</h1>
        <Banner tone="success">
          {t.doneTitle} · {eta}
        </Banner>
        <LinkButton href={STUDENT_ROUTES.payments}>{t.doneLink}</LinkButton>
      </div>
    );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const bad: Field[] = [];
    const msisdn = normalizeMsisdn(sender);
    const trxId = normalizeTrxId(trx);
    const amountBdt = normalizeAmountBdt(amount);
    if (!msisdn) bad.push('senderMsisdn');
    if (!trxId) bad.push('trxId');
    if (!amountBdt) bad.push('amountBdt');
    setErrors(bad);
    setBanner(null);
    if (bad.length > 0 || !msisdn || !trxId || !amountBdt) return;
    if (!data.emailVerified) return setSheet(true);

    if (keyRef.current === '') keyRef.current = crypto.randomUUID();
    setBusy(true);
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json', 'idempotency-key': keyRef.current },
        body: JSON.stringify({
          planCode: data.plan.code,
          senderMsisdn: msisdn,
          trxId,
          amountBdt,
        }),
      });
      const body: unknown = await res.json().catch(() => null);
      const code =
        body && typeof body === 'object' && 'code' in body
          ? (body as { code: unknown }).code
          : null;
      if (res.status === 200 || res.status === 201) {
        if (submittedPaymentSchema.safeParse(body).success) return setDone(true);
        return setBanner('failed');
      }
      if (res.status === 422) {
        const f =
          body && typeof body === 'object' && 'fields' in body
            ? (body as { fields: unknown }).fields
            : [];
        setErrors(
          Array.isArray(f)
            ? f.filter(
                (x): x is Field => x === 'senderMsisdn' || x === 'trxId' || x === 'amountBdt',
              )
            : [],
        );
        return;
      }
      if (res.status === 403 && code === 'EMAIL_UNVERIFIED') return setSheet(true);
      if (res.status === 409 && code === 'DUPLICATE_TRX') return setBanner('duplicate');
      if (res.status === 409 && code === 'PENDING_CAP') return setBanner('pending-cap');
      if (res.status === 409 && code === 'FIRST_TIME_ONLY') return setBanner('first-time');
      if (res.status === 409 && code === 'FIRST_TIME_PENDING')
        return setBanner('first-time-pending');
      if (res.status === 429) return setBanner('rate-limited');
      setBanner('failed');
    } catch {
      setBanner('failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6" data-testid="checkout">
      <header className="flex flex-col gap-1">
        <h1 className="text-title text-ink">{t.title}</h1>
        <p className="text-ui text-ink-muted" data-testid="co-plan">
          {planName} · {money(data.plan.priceBdt, lang)}
          {termText(data.plan, c, lang) && ` · ${termText(data.plan, c, lang)}`}
        </p>
      </header>
      {offline && <Banner tone="offline">{t.offline}</Banner>}

      {data.account === null ? (
        <Banner tone="warning">{t.noAccount}</Banner>
      ) : (
        <div className="grid gap-8 desktop:grid-cols-2">
          <div className="flex flex-col gap-6">
            <section
              aria-labelledby="co-box"
              className="flex flex-col gap-4 rounded-control border border-hairline bg-surface p-4"
              data-testid="bkash-box"
            >
              <h2 id="co-box" className="text-section text-ink">
                {t.sendTo}
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <p className="num text-title text-ink" data-testid="co-number">
                  {data.account.msisdn}
                </p>
                <CopyButton value={data.account.msisdn} label={t.copy} done={t.copied} />
              </div>
              {data.account.label && (
                <p className="text-caption text-ink-muted">{data.account.label}</p>
              )}
              <p className="text-section text-ink" data-testid="co-amount">
                {fmt(t.exactAmount, { amount: formatCount(data.plan.priceBdt, lang) })}
              </p>
              <div className="flex flex-col gap-1">
                <p className="text-caption text-ink-muted">{t.referenceLabel}</p>
                <p className="num text-title tracking-widest text-ink" data-testid="co-reference">
                  {data.referenceCode}
                </p>
                <p className="text-caption text-ink-muted">{t.referenceHint}</p>
              </div>
            </section>
            <Steps data={data} lang={lang} />
          </div>

          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => void submit(e)}
            noValidate
            data-testid="co-form"
          >
            {banner === 'duplicate' && <Banner tone="error">{t.duplicate}</Banner>}
            {banner === 'pending-cap' && <Banner tone="warning">{t.pendingCap}</Banner>}
            {banner === 'first-time' && <Banner tone="warning">{t.firstTimeUsed}</Banner>}
            {banner === 'first-time-pending' && (
              <Banner tone="warning">{t.firstTimePending}</Banner>
            )}
            {banner === 'rate-limited' && <Banner tone="warning">{t.rateLimited}</Banner>}
            {banner === 'failed' && <Banner tone="error">{t.failed}</Banner>}
            <TextField
              label={t.senderLabel}
              helper={t.senderHint}
              inputMode="numeric"
              autoComplete="tel"
              value={sender}
              onChange={(e) => {
                touch();
                setSender(e.target.value);
              }}
              error={errors.includes('senderMsisdn') ? t.senderInvalid : undefined}
              name="senderMsisdn"
            />
            <TextField
              label={t.trxLabel}
              helper={t.trxHint}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              value={trx}
              onChange={(e) => {
                touch();
                setTrx(e.target.value.toUpperCase());
              }}
              error={errors.includes('trxId') ? t.trxInvalid : undefined}
              name="trxId"
            />
            <TextField
              label={t.amountLabel}
              inputMode="numeric"
              value={amount}
              onChange={(e) => {
                touch();
                setAmount(e.target.value);
              }}
              error={errors.includes('amountBdt') ? t.amountInvalid : undefined}
              name="amountBdt"
            />
            <Button
              type="submit"
              fullWidth
              loading={busy}
              loadingLabel={t.submitting}
              disabled={offline}
              data-testid="co-submit"
            >
              {t.submit}
            </Button>
            {!data.emailVerified && (
              <button
                type="button"
                className="tap text-ui text-brand underline"
                onClick={() => setSheet(true)}
              >
                {t.emailUnverified}
              </button>
            )}
          </form>
        </div>
      )}
      {sheet && <VerifyEmailSheet onClose={() => setSheet(false)} initial={preview?.verify} />}
    </div>
  );
}
