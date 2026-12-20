import { emailJobSchema, errorFields, type Logger } from '@hsc/runtime';
import { PermanentEmailError, type EmailProvider } from './provider';
import { renderEmail } from './templates';

export interface EmailProcessorConfig {
  provider: EmailProvider;
  from: string;
  replyTo?: string | undefined;
  log: Logger;
}

export interface QueuedJob {
  id: string;
  data: unknown;
}

/**
 * pg-boss handler. A thrown error makes pg-boss retry (3 times, backoff, EMAIL_QUEUE_OPTIONS);
 * a bad payload or a permanent provider rejection is logged and dropped. The request that enqueued
 * the email is long gone, so a failure here can never block sign-up or password reset (PRD C.1).
 * The link and the address are never logged (PRD L.9).
 */
export function createEmailProcessor(cfg: EmailProcessorConfig) {
  return async function process(jobs: QueuedJob[]): Promise<void> {
    for (const job of jobs) {
      const parsed = emailJobSchema.safeParse(job.data);
      if (!parsed.success) {
        cfg.log.error('email job dropped: invalid payload', { jobId: job.id });
        continue;
      }
      const mail = renderEmail(parsed.data);
      try {
        await cfg.provider.send({
          to: parsed.data.to,
          from: cfg.from,
          ...(cfg.replyTo ? { replyTo: cfg.replyTo } : {}),
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          idempotencyKey: job.id,
        });
        cfg.log.info('email sent', { jobId: job.id, kind: parsed.data.kind });
      } catch (err) {
        if (err instanceof PermanentEmailError) {
          cfg.log.error('email dropped: provider rejected it', {
            jobId: job.id,
            kind: parsed.data.kind,
            ...errorFields(err),
          });
          continue;
        }
        cfg.log.warn('email send failed, will retry', {
          jobId: job.id,
          kind: parsed.data.kind,
          ...errorFields(err),
        });
        throw err;
      }
    }
  };
}
