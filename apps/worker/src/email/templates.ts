import { BRAND_NAME, type EmailJob } from '@hsc/runtime';

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Founder-supplied Bengali copy (P1-S2), verbatim. The brand comes from one constant.
 *
 * The text part keeps the copy exactly, so the URL is followed directly by "।". Some mail clients
 * auto-link that danda into the URL, so the HTML part (which most clients show) uses an explicit
 * anchor with the clean URL. Flagged to the founder in the PR.
 */
const COPY = {
  'verify-email': {
    subject: (b: string) => `ইমেইল যাচাই করো — ${b}`,
    before: (b: string) => `হ্যালো, তোমার ${b} অ্যাকাউন্টের ইমেইল যাচাই করতে নিচের লিংকে ক্লিক করো: `,
    after: () => '। এই লিংকের মেয়াদ ২৪ ঘণ্টা। তুমি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করো।',
  },
  'reset-password': {
    subject: (b: string) => `পাসওয়ার্ড রিসেট লিংক — ${b}`,
    before: (b: string) => `তোমার ${b} অ্যাকাউন্টের পাসওয়ার্ড রিসেট করতে নিচের লিংকে ক্লিক করো: `,
    after: () => '। এই লিংকের মেয়াদ ৩০ মিনিট। তুমি এই অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করো।',
  },
} as const;

/**
 * PLACEHOLDER copy (P2-S8b): no founder-supplied text exists for payment-decision emails yet. Kept minimal and neutral;
 * flagged in the PR for founder review. The plan name and the admin's note are the only variable parts.
 */
const PAYMENT_COPY = {
  APPROVED: {
    subject: (b: string) => `পেমেন্ট অনুমোদিত হয়েছে — ${b}`,
    line: (plan: string) => `তোমার পেমেন্ট অনুমোদিত হয়েছে। এখন থেকে ${plan} চালু।`,
  },
  REJECTED: {
    subject: (b: string) => `পেমেন্ট বাতিল হয়েছে — ${b}`,
    line: (plan: string) => `তোমার ${plan} পেমেন্টটি যাচাই করা যায়নি।`,
  },
  REVERSED: {
    subject: (b: string) => `পেমেন্ট ফেরত/বাতিল হয়েছে — ${b}`,
    line: (plan: string) => `তোমার ${plan} পেমেন্টটি ফেরত/বাতিল করা হয়েছে।`,
  },
} as const;

export function renderEmail(job: EmailJob, brand: string = BRAND_NAME): RenderedEmail {
  if (job.kind === 'payment-status') {
    const c = PAYMENT_COPY[job.outcome];
    const text = [c.line(job.planNameBn), job.note ?? ''].filter(Boolean).join('\n');
    return {
      subject: c.subject(brand),
      text,
      html: text
        .split('\n')
        .map((l) => `<p>${escapeHtml(l)}</p>`)
        .join(''),
    };
  }
  const c = COPY[job.kind];
  const url = job.url;
  return {
    subject: c.subject(brand),
    text: `${c.before(brand)}${url}${c.after()}`,
    html:
      `<p>${escapeHtml(c.before(brand))}<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>` +
      `${escapeHtml(c.after())}</p>`,
  };
}
