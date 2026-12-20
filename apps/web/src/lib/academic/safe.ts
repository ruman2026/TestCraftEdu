import type { ActionResult } from '@/dto/admin/academic';

/** A server action that throws (network drop, server error) must never leave a drawer stuck on "Saving…". */
export async function safe(
  p: Promise<ActionResult> | undefined,
): Promise<ActionResult | undefined> {
  if (!p) return undefined;
  try {
    return await p;
  } catch {
    return { ok: false, error: 'generic' };
  }
}
