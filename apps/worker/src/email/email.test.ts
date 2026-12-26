import { describe, expect, it } from 'vitest';
import { createLogger } from '@hsc/runtime';
import { createEmailProcessor } from './processor';
import {
  createResendProvider,
  PermanentEmailError,
  type EmailProvider,
  type OutgoingEmail,
} from './provider';
import { renderEmail } from './templates';

const url = 'https://example.com/api/auth/reset-password/TOKEN123?callbackURL=%2Freset-password';

describe('templates (founder copy, verbatim)', () => {
  it('verification email', () => {
    const m = renderEmail({ kind: 'verify-email', to: 'a@b.co', url });
    expect(m.subject).toBe('ইমেইল যাচাই করো — TestCraftEdu');
    expect(m.text).toBe(
      `হ্যালো, তোমার TestCraftEdu অ্যাকাউন্টের ইমেইল যাচাই করতে নিচের লিংকে ক্লিক করো: ${url}। এই লিংকের মেয়াদ ২৪ ঘণ্টা। তুমি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করো।`,
    );
  });
  it('password reset email', () => {
    const m = renderEmail({ kind: 'reset-password', to: 'a@b.co', url });
    expect(m.subject).toBe('পাসওয়ার্ড রিসেট লিংক — TestCraftEdu');
    expect(m.text).toBe(
      `তোমার TestCraftEdu অ্যাকাউন্টের পাসওয়ার্ড রিসেট করতে নিচের লিংকে ক্লিক করো: ${url}। এই লিংকের মেয়াদ ৩০ মিনিট। তুমি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করো।`,
    );
  });
  it('html part has an explicit anchor with the clean URL (not swallowing the danda) and escapes markup', () => {
    const m = renderEmail({ kind: 'reset-password', to: 'a@b.co', url: 'https://x.co/?a=1&b="2"' });
    expect(m.html).toContain('<a href="https://x.co/?a=1&amp;b=&quot;2&quot;">');
    expect(m.html).not.toContain('"2"');
  });
  it('brand comes from the constant argument', () => {
    expect(renderEmail({ kind: 'verify-email', to: 'a@b.co', url }, 'Foo').subject).toBe(
      'ইমেইল যাচাই করো — Foo',
    );
  });
});

function harness(provider: EmailProvider) {
  const lines: string[] = [];
  const log = createLogger({ service: 'w', level: 'debug', write: (l) => lines.push(l) });
  return {
    lines,
    run: createEmailProcessor({ provider, from: 'T <n@x.co>', replyTo: 'support@x.co', log }),
  };
}
const job = { id: 'job-1', data: { kind: 'reset-password', to: 'secret.person@example.com', url } };

describe('email processor (PRD C.1, N.4.1 #18)', () => {
  it('sends with a stable idempotency key and never logs the address or the link', async () => {
    const sent: OutgoingEmail[] = [];
    const { run, lines } = harness({ send: async (m) => void sent.push(m) });
    await run([job]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: 'secret.person@example.com',
      idempotencyKey: 'job-1',
      replyTo: 'support@x.co',
    });
    const logged = lines.join('\n');
    expect(logged).not.toContain('secret.person');
    expect(logged).not.toContain('TOKEN123');
  });

  it('a transient provider failure throws so pg-boss retries (and logs no address/link)', async () => {
    const { run, lines } = harness({
      send: async () => {
        throw new Error('resend responded 503');
      },
    });
    await expect(run([job])).rejects.toThrow('503');
    expect(lines.join('\n')).not.toContain('TOKEN123');
  });

  it('a permanent rejection is dropped without retry', async () => {
    const { run, lines } = harness({
      send: async () => {
        throw new PermanentEmailError('rejected (422)');
      },
    });
    await expect(run([job])).resolves.toBeUndefined();
    expect(lines.join('\n')).toContain('provider rejected');
  });

  it('an invalid payload is dropped without retry', async () => {
    const { run } = harness({
      send: async () => {
        throw new Error('must not be called');
      },
    });
    await expect(run([{ id: 'x', data: { kind: 'nope' } }])).resolves.toBeUndefined();
  });

  it('processes the rest of a batch after a dropped job', async () => {
    const sent: OutgoingEmail[] = [];
    const { run } = harness({ send: async (m) => void sent.push(m) });
    await run([{ id: 'bad', data: {} }, job]);
    expect(sent).toHaveLength(1);
  });
});

describe('Resend adapter', () => {
  const msg: OutgoingEmail = {
    to: 'a@b.co',
    from: 'T <n@x.co>',
    subject: 's',
    text: 't',
    html: 'h',
    idempotencyKey: 'k1',
    replyTo: 'r@x.co',
  };
  const fakeFetch = (status: number, seen: { req?: RequestInit } = {}) =>
    (async (_u: unknown, init?: RequestInit) => {
      seen.req = init;
      return new Response('{"echo":"a@b.co"}', { status });
    }) as typeof fetch;

  it('posts the right payload with bearer key and idempotency key', async () => {
    const seen: { req?: RequestInit } = {};
    await createResendProvider({ apiKey: 'KEY' }, fakeFetch(200, seen)).send(msg);
    const h = seen.req?.headers as Record<string, string>;
    expect(h['Authorization']).toBe('Bearer KEY');
    expect(h['Idempotency-Key']).toBe('k1');
    expect(JSON.parse(seen.req?.body as string)).toMatchObject({
      to: ['a@b.co'],
      reply_to: 'r@x.co',
      subject: 's',
    });
  });
  it('5xx and 429 are retryable; other 4xx are permanent; the response body never reaches the error', async () => {
    for (const s of [500, 503, 429, 408]) {
      const e = await createResendProvider({ apiKey: 'K' }, fakeFetch(s))
        .send(msg)
        .catch((x: Error) => x);
      expect(e).toBeInstanceOf(Error);
      expect(e).not.toBeInstanceOf(PermanentEmailError);
    }
    for (const s of [400, 401, 422]) {
      const e = await createResendProvider({ apiKey: 'K' }, fakeFetch(s))
        .send(msg)
        .catch((x: Error) => x);
      expect(e).toBeInstanceOf(PermanentEmailError);
      expect((e as Error).message).not.toContain('a@b.co');
    }
  });
});

describe('payment-status email (P2-S8b, placeholder copy)', () => {
  it('renders each outcome with the plan name and the admin note, escaping markup', () => {
    for (const outcome of ['APPROVED', 'REJECTED', 'REVERSED'] as const) {
      const m = renderEmail({
        kind: 'payment-status',
        to: 'a@b.co',
        outcome,
        planNameBn: 'প্রিমিয়াম <b>',
        note: 'নোট & কারণ',
      });
      expect(m.subject).toContain('TestCraftEdu');
      expect(m.text).toContain('প্রিমিয়াম <b>');
      expect(m.html).toContain('প্রিমিয়াম &lt;b&gt;');
      expect(m.html).toContain('নোট &amp; কারণ');
    }
  });
});
