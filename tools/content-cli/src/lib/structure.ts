import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { CliError } from './batch';

/**
 * Hand-made academic-structure file (P1-S7 decision; the Admin "Export for CLI" action comes later).
 * Codes must match the seeded P1-S3 codes. Used by `validate` and the `template` dropdowns.
 */
export const structureSchema = z.object({
  subjects: z.array(
    z.object({
      code: z.string().min(1),
      papers: z.array(
        z.object({
          code: z.string().min(1),
          chapters: z.array(
            z.object({ code: z.string().min(1), topics: z.array(z.string().min(1)).default([]) }),
          ),
        }),
      ),
    }),
  ),
  bodies: z.array(z.string().min(1)).default([]),
  syllabusVariants: z.array(z.string().min(1)).default([]),
});
export type Structure = z.infer<typeof structureSchema>;

export async function readStructure(path: string): Promise<Structure> {
  let json: unknown;
  try {
    json = JSON.parse(await readFile(path, 'utf8'));
  } catch {
    throw new CliError(`Cannot read structure file ${path}`);
  }
  const parsed = structureSchema.safeParse(json);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw new CliError(`${path}: ${i?.path.join('.') || '(root)'}: ${i?.message ?? 'invalid'}`);
  }
  return parsed.data;
}
