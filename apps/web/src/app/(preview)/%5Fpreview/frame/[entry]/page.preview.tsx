import { notFound } from 'next/navigation';
import type { Role } from '@hsc/db';
import { findEntry } from '@/preview/registry';
import type { Lang } from '@/i18n';

const ROLES = [
  'GUEST',
  'STUDENT',
  'TEACHER',
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
] as const;

export const dynamic = 'force-dynamic';

export default async function Frame({
  params,
  searchParams,
}: {
  params: Promise<{ entry: string }>;
  searchParams: Promise<{ state?: string; role?: string; lang?: string }>;
}) {
  const { entry } = await params;
  const q = await searchParams;
  const e = findEntry(entry);
  if (!e) notFound();
  const state = e.states.includes(q.state ?? '') ? (q.state as string) : (e.states[0] as string);
  const role = (ROLES as readonly string[]).includes(q.role ?? '')
    ? (q.role as Role | 'GUEST')
    : (e.defaultRole ?? 'CONTENT_ADMIN');
  const lang: Lang = q.lang === 'en' ? 'en' : 'bn';
  return <div data-preview-frame={`${e.id}:${state}`}>{e.render({ state, role, lang })}</div>;
}
