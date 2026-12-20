import type { Logger } from '@hsc/runtime';

export interface OutgoingEmail {
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  /** Stable per job so a retry can never deliver the same email twice. */
  idempotencyKey: string;
}

export interface EmailProvider {
  send(msg: OutgoingEmail): Promise<void>;
}

/** A failure retrying cannot fix (bad address, bad key): the job is dropped, not retried. */
export class PermanentEmailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermanentEmailError';
  }
}

/** Development adapter: logs that an email would have been sent. Never the recipient or the link. */
export function createDevProvider(log: Logger): EmailProvider {
  return {
    async send(msg) {
      log.info('email (dev adapter, not sent)', { subject: msg.subject, bytes: msg.text.length });
    },
  };
}

/** Resend over plain `fetch` (no SDK dependency). DEPLOYMENT §2.3: sending-only key, worker only. */
export function createResendProvider(
  opts: { apiKey: string; endpoint?: string; timeoutMs?: number },
  fetchImpl: typeof fetch = fetch,
): EmailProvider {
  const endpoint = opts.endpoint ?? 'https://api.resend.com/emails';
  return {
    async send(msg) {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': msg.idempotencyKey,
        },
        body: JSON.stringify({
          from: msg.from,
          to: [msg.to],
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
      });
      if (res.ok) return;
      // Never include the response body: it can echo the address.
      const transient = res.status === 408 || res.status === 429 || res.status >= 500;
      if (transient) throw new Error(`resend responded ${res.status}`);
      throw new PermanentEmailError(`resend rejected the email (${res.status})`);
    },
  };
}
