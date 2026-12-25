import { z } from 'zod';

/**
 * Contract between the web app (enqueue only) and the worker (send). The worker owns the queue and
 * its limits (PRD M.7, DEPLOYMENT §2.4); web never creates it.
 */
export const EMAIL_QUEUE = 'email';

export const EMAIL_QUEUE_OPTIONS = {
  // PRD C.1/N.4.1 #18: provider failure retries 3 times and never blocks the request.
  retryLimit: 3,
  retryDelay: 30,
  retryBackoff: true,
  // Job payloads hold one-time links, so they are deleted soon after completion.
  retentionSeconds: 60 * 60,
  deleteAfterSeconds: 60 * 60,
  expireInSeconds: 120,
  warningQueueSize: 500,
} as const;

export const emailJobSchema = z.discriminatedUnion('kind', [
  z
    .object({ kind: z.literal('verify-email'), to: z.string().email(), url: z.string().url() })
    .strict(),
  z
    .object({ kind: z.literal('reset-password'), to: z.string().email(), url: z.string().url() })
    .strict(),
  // P2-S8b (PRD I.4): the decision on a payment. No link, no transaction id; the plan name and the admin's note only.
  z
    .object({
      kind: z.literal('payment-status'),
      to: z.string().email(),
      outcome: z.enum(['APPROVED', 'REJECTED', 'REVERSED']),
      planNameBn: z.string().min(1).max(120),
      note: z.string().max(500).optional(),
    })
    .strict(),
]);
export type EmailJob = z.infer<typeof emailJobSchema>;
