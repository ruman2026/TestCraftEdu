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

export function renderEmail(job: EmailJob, brand: string = BRAND_NAME): RenderedEmail {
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
