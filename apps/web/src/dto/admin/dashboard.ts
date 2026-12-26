import { z } from 'zod';

/**
 * ADM-01 content progress dashboard (PRD J.1). Counts only: no question text, no answers. Admin-only DTO built in
 * `lib/admin/dashboard.ts` and checked against the strict schema below. A `null` count means "this role may not see
 * that tile" (never "zero").
 */
export const dashboardSchema = z
  .object({
    subjects: z.array(
      z
        .object({
          code: z.string(),
          nameBn: z.string(),
          published: z.number().int().nonnegative(),
          draft: z.number().int().nonnegative(),
          papers: z.array(
            z
              .object({
                id: z.uuid(),
                nameBn: z.string(),
                published: z.number().int().nonnegative(),
                draft: z.number().int().nonnegative(),
              })
              .strict(),
          ),
        })
        .strict(),
    ),
    totals: z
      .object({
        published: z.number().int().nonnegative(),
        draft: z.number().int().nonnegative(),
        needsChapter: z.number().int().nonnegative(),
        withoutExplanation: z.number().int().nonnegative(),
        openReports: z.number().int().nonnegative().nullable(),
        pendingPayments: z.number().int().nonnegative().nullable(),
        importsInProgress: z.number().int().nonnegative().nullable(),
        openDuplicates: z.number().int().nonnegative(),
      })
      .strict(),
    coverage: z
      .object({
        years: z.array(z.number().int()),
        bodies: z.array(z.object({ code: z.string(), nameBn: z.string() }).strict()),
        cells: z.array(
          z
            .object({
              bodyCode: z.string(),
              year: z.number().int(),
              /** Sources whose appearances reach the expected count (or exist, when none is set). */
              complete: z.number().int().nonnegative(),
              /** Active sources of that board and year. */
              total: z.number().int().positive(),
            })
            .strict(),
        ),
      })
      .strict(),
    activity: z
      .array(z.object({ name: z.string(), count: z.number().int().positive() }).strict())
      .nullable(),
  })
  .strict();

export type DashboardDTO = z.infer<typeof dashboardSchema>;
