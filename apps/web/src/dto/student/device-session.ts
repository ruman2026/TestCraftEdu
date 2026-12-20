import { z } from 'zod';
import type { Browser, Os } from '@/lib/auth/user-agent';

/**
 * AUTH-06 row. Strict on purpose: the session `token` (the bearer secret) and the IP never leave
 * the server; the client handles only the opaque Session.id (PRD L.1).
 */
export const deviceSessionSchema = z
  .object({
    id: z.string().uuid(),
    browser: z.string(),
    os: z.string(),
    lastActiveAt: z.string().datetime(),
    isCurrent: z.boolean(),
  })
  .strict();
export type DeviceSessionDTO = z.infer<typeof deviceSessionSchema>;

export const deviceSessionListSchema = z.array(deviceSessionSchema).max(50);

export function toDeviceSessionDTO(
  row: { id: string; userAgent: string | null; updatedAt: Date },
  parsed: { browser: Browser; os: Os },
  currentSessionId: string,
): DeviceSessionDTO {
  return {
    id: row.id,
    browser: parsed.browser,
    os: parsed.os,
    lastActiveAt: row.updatedAt.toISOString(),
    isCurrent: row.id === currentSessionId,
  };
}
