import { z } from 'zod';

// Search cursor (PRD L.3): keyset on (similarity, latest year, question id), base64url JSON. Server only.

const cursorSchema = z
  .object({
    s: z.number().min(0).max(1),
    y: z.number().int().min(0).max(2100),
    id: z.string().uuid(),
    /** Binds the cursor to the search it came from. */
    h: z.string().regex(/^[0-9a-z]{1,13}$/),
  })
  .strict();
export type SearchCursor = z.infer<typeof cursorSchema>;

export function encodeCursor(c: SearchCursor): string {
  return Buffer.from(JSON.stringify(c), 'utf8').toString('base64url');
}

export function decodeCursor(raw: string): SearchCursor | null {
  try {
    const r = cursorSchema.safeParse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
