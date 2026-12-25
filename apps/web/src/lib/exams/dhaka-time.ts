// The admin form edits exam windows in Dhaka time (UTC+6, no daylight saving). `datetime-local` has no zone, so the
// form value "2027-01-15T21:00" is read as Dhaka and sent as an ISO instant with an explicit +06:00 offset.

const OFFSET_MS = 6 * 3_600_000;
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** "" -> null; "2027-01-15T21:00" -> "2027-01-15T21:00:00+06:00"; anything else -> undefined (invalid). */
export function dhakaLocalToIso(value: string): string | null | undefined {
  if (value === '') return null;
  if (!LOCAL.test(value)) return undefined;
  const iso = `${value}:00+06:00`;
  return Number.isNaN(Date.parse(iso)) ? undefined : iso;
}

/** An ISO instant as the Dhaka `datetime-local` value; null -> "". */
export function isoToDhakaLocal(iso: string | null): string {
  if (iso === null) return '';
  return new Date(Date.parse(iso) + OFFSET_MS).toISOString().slice(0, 16);
}
