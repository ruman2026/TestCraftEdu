import { z } from 'zod';
import { appearanceSchema, publicQuestionSchema, variationSchema } from '@/dto/public/questions';
import { boardHref } from '@/lib/board-nav';
import { hscHref } from '@/lib/hsc-nav';

// Practice session (PRD C.4, STU-02). No session table exists (D.5 stores per-question state only), so the session
// source travels in the URL query and the server rebuilds the list from it. Session items are the public question
// DTO plus "Appeared in" and Variations: nothing answer-bearing. Answers come one at a time from /api/practice/check
// (MCQ) or the reveal API (CQ parts, signed-in only).

const slug = z.string().regex(/^[a-z0-9-]{1,64}$/);
const year = z.coerce.number().int().min(1950).max(2100);
const seed = z.string().regex(/^[a-z0-9]{1,16}$/);

export const practiceSourceSchema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('chapter'), subject: slug, paper: slug, chapter: slug }).strict(),
  z
    .object({ source: z.literal('topic'), subject: slug, paper: slug, chapter: slug, topic: slug })
    .strict(),
  z
    .object({
      source: z.literal('paper'),
      body: slug,
      year,
      subject: slug,
      paper: slug,
      section: z.enum(['mcq', 'cq', 'combined']),
    })
    .strict(),
  // P2-S4: the student's own notebook and bookmarks, optionally within one subject (PRD C.6, C.7).
  z.object({ source: z.literal('mistakes'), subject: slug.optional() }).strict(),
  z.object({ source: z.literal('bookmarks'), subject: slug.optional() }).strict(),
]);
export type PracticeSource = z.infer<typeof practiceSourceSchema>;

/** `?source=…&…&seed=…` → source + optional seed. Null on anything malformed or extra. */
export function parsePracticeQuery(
  params: Record<string, string | string[] | undefined>,
): { source: PracticeSource; seed: string | null } | null {
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (typeof v !== 'string') return null; // repeated keys are not a valid session
    flat[k] = v;
  }
  const { seed: rawSeed, ...rest } = flat;
  const s = practiceSourceSchema.safeParse(rest);
  if (!s.success) return null;
  if (rawSeed === undefined) return { source: s.data, seed: null };
  const sd = seed.safeParse(rawSeed);
  return sd.success ? { source: s.data, seed: sd.data } : null;
}

/** The query string of a session (stable key order, so a URL names one session). */
export function practiceQuery(source: PracticeSource, seedValue?: string | null): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(source)) if (v !== undefined) q.set(k, String(v));
  if (seedValue) q.set('seed', seedValue);
  return q.toString();
}

export const PRACTICE_SESSION_PATH = '/practice/session';
export const practiceHref = (source: PracticeSource, seedValue?: string | null) =>
  `${PRACTICE_SESSION_PATH}?${practiceQuery(source, seedValue)}`;

const SECTION = { mcq: 'MCQ', cq: 'CQ', combined: 'COMBINED' } as const;

/** Where "back to source" goes: the chapter, topic or board paper page the session came from. */
export function sourceHref(source: PracticeSource): string {
  switch (source.source) {
    case 'chapter':
      return hscHref.chapter(source.subject, source.paper, source.chapter);
    case 'topic':
      return hscHref.topic(source.subject, source.paper, source.chapter, source.topic);
    case 'paper':
      return boardHref.paper(
        source.body,
        source.year,
        source.subject,
        source.paper,
        SECTION[source.section],
      );
    case 'mistakes':
      return source.subject ? `/me/mistakes?subject=${source.subject}` : '/me/mistakes';
    case 'bookmarks':
      return source.subject ? `/me/bookmarks?subject=${source.subject}` : '/me/bookmarks';
  }
}

const node = z.object({ slug: z.string(), nameBn: z.string() }).strict();

export const practiceHeadingSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('chapter'),
      subject: node,
      paper: node,
      chapter: node,
      topic: node.nullable(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('paper'),
      body: z.object({ slug: z.string(), nameBn: z.string(), isAllBoards: z.boolean() }).strict(),
      year: z.number().int(),
      subject: node,
      paper: z.object({ slug: z.string(), nameBn: z.string(), isSingle: z.boolean() }).strict(),
      section: z.enum(['MCQ', 'CQ', 'COMBINED']),
    })
    .strict(),
  z.object({ kind: z.literal('mistakes'), subject: node.nullable() }).strict(),
  z.object({ kind: z.literal('bookmarks'), subject: node.nullable() }).strict(),
]);
export type PracticeHeading = z.infer<typeof practiceHeadingSchema>;

export const PRACTICE_SESSION_MAX = 50;

export const practiceItemSchema = z
  .object({
    question: publicQuestionSchema,
    appearances: z.array(appearanceSchema).max(100),
    variations: z.array(variationSchema).max(30),
  })
  .strict();
export type PracticeItemDTO = z.infer<typeof practiceItemSchema>;

export const practiceSessionSchema = z
  .object({
    heading: practiceHeadingSchema,
    /** The seed the order was built with; the page keeps it in the URL so a refresh keeps the order. */
    seed: seed,
    items: z.array(practiceItemSchema).max(PRACTICE_SESSION_MAX),
  })
  .strict();
export type PracticeSessionDTO = z.infer<typeof practiceSessionSchema>;
