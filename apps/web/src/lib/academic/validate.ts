import { z } from 'zod';
import type {
  ActionResult,
  ExamBodyFormValues,
  FieldKey,
  NodeFormValues,
  NodeKind,
} from '@/dto/admin/academic';
import { isValidCode, isValidSlug } from './slug';

/** Input is never trusted: every server action parses with these before any data access (CLAUDE.md). */
const name = z
  .string()
  .max(200)
  .transform((s) => s.normalize('NFC').trim()); // stored text is NFC (PRD D.1)
const status = z.enum(['ACTIVE', 'HIDDEN', 'ARCHIVED']);

export const nodeFormSchema = z.object({
  nameBn: name,
  nameEn: name,
  code: z.string().max(24).trim(),
  slug: z.string().max(80).trim(),
  number: z.string().max(4).trim(),
  status,
  effectiveFromYear: z.string().max(4).trim(),
  effectiveToYear: z.string().max(4).trim(),
  freePreviewPercent: z.string().max(16).trim().default(''),
  groups: z
    .array(z.object({ groupId: z.uuid(), isCompulsory: z.boolean() }))
    .max(20)
    .refine((g) => new Set(g.map((x) => x.groupId)).size === g.length),
});

export const examBodyFormSchema = z.object({
  type: z.enum(['EDUCATION_BOARD', 'UNIVERSITY', 'INSTITUTION', 'PLATFORM']),
  code: z.string().max(24).trim(),
  slug: z.string().max(80).trim(),
  nameBn: name,
  nameEn: name,
  status,
});

export const kindSchema = z.enum(['level', 'curriculum', 'subject', 'paper', 'chapter', 'topic']);
export const idSchema = z.uuid();

type Bad = { ok: false; error: 'required' | 'invalid'; field: FieldKey };
const bad = (error: Bad['error'], field: FieldKey): Bad => ({ ok: false, error, field });

const YEAR = /^\d{4}$/;
export const HAS_CODE: readonly NodeKind[] = ['level', 'curriculum', 'subject'];
export const HAS_SLUG: readonly NodeKind[] = ['level', 'subject', 'paper', 'chapter', 'topic'];
export const HAS_NUMBER: readonly NodeKind[] = ['paper', 'chapter'];

export interface CreateData {
  nameBn: string;
  nameEn: string;
  code: string;
  slug: string;
  number: number | null;
  status: NodeFormValues['status'];
  fromYear: number | null;
  toYear: number | null;
  freePreviewPercent: number | null;
  groups: NodeFormValues['groups'];
}

/** Rules for a new node of `kind`. Mirrors the database checks so users get a field error, not a 500. */
export function validateCreate(
  kind: NodeKind,
  v: NodeFormValues,
): { ok: true; data: CreateData } | Bad {
  if (!v.nameBn) return bad('required', 'nameBn');
  if (!v.nameEn) return bad('required', 'nameEn');
  if (HAS_CODE.includes(kind)) {
    if (!v.code) return bad('required', 'code');
    if (!isValidCode(v.code)) return bad('invalid', 'code');
  }
  if (HAS_SLUG.includes(kind)) {
    if (!v.slug) return bad('required', 'slug');
    if (!isValidSlug(v.slug)) return bad('invalid', 'slug');
  }
  let number: number | null = null;
  if (HAS_NUMBER.includes(kind)) {
    if (v.number === '') return bad('required', 'number');
    if (!/^\d{1,3}$/.test(v.number)) return bad('invalid', 'number');
    number = Number(v.number);
    if (kind === 'chapter' && number < 1) return bad('invalid', 'number');
  }
  const years = validateYears(kind, v);
  if (!years.ok) return years;
  if (kind !== 'subject' && v.groups.length > 0) return bad('invalid', 'nameEn');
  const preview = validateFreePreview(kind, v);
  if (!preview.ok) return preview;
  return {
    ok: true,
    data: {
      nameBn: v.nameBn,
      nameEn: v.nameEn,
      code: v.code,
      slug: v.slug,
      number,
      status: v.status,
      fromYear: years.fromYear,
      toYear: years.toYear,
      freePreviewPercent: preview.percent,
      groups: v.groups,
    },
  };
}

/** A chapter's free preview (P2-S10a): blank = the global default, else a whole number 0 to 100. Other kinds have none. */
export function validateFreePreview(
  kind: NodeKind,
  v: Pick<NodeFormValues, 'freePreviewPercent'>,
): { ok: true; percent: number | null } | Bad {
  if (kind !== 'chapter') return { ok: true, percent: null };
  if (v.freePreviewPercent === '') return { ok: true, percent: null };
  if (!/^\d{1,3}$/.test(v.freePreviewPercent)) return bad('invalid', 'freePreviewPercent');
  const percent = Number(v.freePreviewPercent);
  if (percent > 100) return bad('invalid', 'freePreviewPercent');
  return { ok: true, percent };
}

export function validateYears(
  kind: NodeKind,
  v: Pick<NodeFormValues, 'effectiveFromYear' | 'effectiveToYear'>,
): { ok: true; fromYear: number | null; toYear: number | null } | Bad {
  if (kind !== 'curriculum') return { ok: true, fromYear: null, toYear: null };
  if (!v.effectiveFromYear) return bad('required', 'effectiveFromYear');
  if (!YEAR.test(v.effectiveFromYear)) return bad('invalid', 'effectiveFromYear');
  const fromYear = Number(v.effectiveFromYear);
  if (v.effectiveToYear === '') return { ok: true, fromYear, toYear: null };
  if (!YEAR.test(v.effectiveToYear)) return bad('invalid', 'effectiveToYear');
  const toYear = Number(v.effectiveToYear);
  if (toYear < fromYear) return bad('invalid', 'effectiveToYear');
  return { ok: true, fromYear, toYear };
}

export function validateExamBodyCreate(v: ExamBodyFormValues): ActionResult {
  if (!v.nameBn) return bad('required', 'nameBn');
  if (!v.nameEn) return bad('required', 'nameEn');
  if (!v.code) return bad('required', 'code');
  if (!isValidCode(v.code)) return bad('invalid', 'code');
  if (!v.slug) return bad('required', 'slug');
  if (!isValidSlug(v.slug)) return bad('invalid', 'slug');
  return { ok: true };
}
