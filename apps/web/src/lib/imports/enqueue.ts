import {
  IMPORT_VALIDATE_QUEUE,
  IMPORT_WRITE_QUEUE,
  importValidateJobSchema,
  importWriteJobSchema,
  type ImportWriteJob,
} from '@hsc/runtime';
import { getBoss } from '../queue';

// Web enqueues, the worker runs (PRD M.2). The write queue's `singleton` policy runs one job at a time and
// lets the others wait; the "wait for current imports" limits are enforced by the database (batch admission and
// the one-COMMITTING index), because pg-boss never rejects on size.

/** True when the job was accepted. */
export async function enqueueValidation(batchId: string): Promise<boolean> {
  const id = await (
    await getBoss()
  ).send(IMPORT_VALIDATE_QUEUE, importValidateJobSchema.parse({ batchId }));
  return id !== null;
}

export async function enqueueWrite(job: ImportWriteJob): Promise<boolean> {
  const id = await (await getBoss()).send(IMPORT_WRITE_QUEUE, importWriteJobSchema.parse(job));
  return id !== null;
}
