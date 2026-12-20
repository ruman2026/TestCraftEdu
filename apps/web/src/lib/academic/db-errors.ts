import type { ActionResult, FieldKey } from '@/dto/admin/academic';
import { DomainError } from '@/lib/auth/errors';

const fail = (
  error: Extract<ActionResult, { ok: false }>['error'],
  field?: FieldKey,
): ActionResult => (field ? { ok: false, error, field } : { ok: false, error });

/**
 * Turns the database's own refusals (unique indexes, CHECKs and the 0003 triggers) into field errors a
 * person can act on. The database stays the authority; this only words its answer. Unknown errors
 * return null so the caller rethrows them (and the global error page shows a reference id).
 */
export function mapDbError(e: unknown): ActionResult | null {
  if (e instanceof DomainError) return e.code === 'NOT_FOUND' ? fail('generic') : null;
  const msg = e instanceof Error ? e.message : '';
  const code = (e as { code?: string } | null)?.code;

  if (msg.includes('PAPER_SINGLE_EXCLUSIVE')) return fail('single_paper_conflict', 'number');
  if (msg.includes('curriculum_one_current_per_level'))
    return fail('current_curriculum_exists', 'effectiveToYear');
  if (/_slug_format/.test(msg)) return fail('invalid', 'slug');
  if (/_code_format/.test(msg)) return fail('invalid', 'code');
  if (/_names_present/.test(msg)) return fail('required', 'nameEn');
  if (/curriculum_year_order/.test(msg)) return fail('invalid', 'effectiveToYear');
  if (/paper_no_range|chapter_no_range/.test(msg)) return fail('invalid', 'number');

  if (code === 'P2002' || msg.includes('23505') || /unique constraint/i.test(msg)) {
    if (/slug/i.test(msg)) return fail('slug_taken', 'slug');
    if (/paperNo|chapterNo/.test(msg)) return fail('number_taken', 'number');
    if (/code/i.test(msg)) return fail('code_taken', 'code');
    return fail('generic');
  }
  return null;
}
