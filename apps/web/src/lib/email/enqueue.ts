import { EMAIL_QUEUE, emailJobSchema, errorFields, type EmailJob } from '@hsc/runtime';
import { getBoss } from '../queue';
import { getLogger } from '../logger';

/**
 * Fire-and-forget safe: validates the payload, never throws, never logs the link or address.
 * A failed enqueue is logged and the user can request a new link; it must not break sign-up or reset.
 */
export async function enqueueEmail(job: EmailJob): Promise<void> {
  try {
    const parsed = emailJobSchema.parse(job);
    await (await getBoss()).send(EMAIL_QUEUE, parsed);
  } catch (err) {
    getLogger().error('email enqueue failed', { kind: job.kind, ...errorFields(err) });
  }
}
