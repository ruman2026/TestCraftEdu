import type { Metadata } from 'next';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { PersonalListView } from '@/components/student/personal-list-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { listMistakes } from '@/lib/personal/mistakes';
import { notFound } from 'next/navigation';

// STU-11 `/me/mistakes` (PRD C.7). Per student, so rendered on every request, never cached or indexed. Authorizes
// before any data access; a guest goes to sign-in and comes back here.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.personal.mistakes.title,
  robots: { index: false, follow: false },
};

export default async function MistakesPage({
  searchParams,
}: {
  searchParams: Promise<{ subject?: string }>;
}) {
  const session = await requirePageAccess('practice.use', { nextPath: '/me/mistakes' });
  const { subject } = await searchParams;
  const slug =
    typeof subject === 'string' && /^[a-z0-9-]{1,64}$/.test(subject) ? subject : undefined;
  const out = await listMistakes(getPrisma(), session.user, { subject: slug });
  if (out.status !== 200) notFound();
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.personal.mistakes.title)}
    >
      <PersonalListView
        kind="mistakes"
        initial={out.body}
        subject={slug}
        now={new Date().toISOString()}
      />
    </StudentShell>
  );
}
