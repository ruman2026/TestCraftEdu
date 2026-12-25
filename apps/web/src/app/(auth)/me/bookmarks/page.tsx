import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { PersonalListView } from '@/components/student/personal-list-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { listBookmarks } from '@/lib/personal/bookmarks';

// STU-12 `/me/bookmarks` (PRD C.6). Per student: rendered on every request, never cached or indexed.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.personal.bookmarks.title,
  robots: { index: false, follow: false },
};

export default async function BookmarksPage({
  searchParams,
}: {
  searchParams: Promise<{ subject?: string }>;
}) {
  const session = await requirePageAccess('practice.use', { nextPath: '/me/bookmarks' });
  const { subject } = await searchParams;
  const slug =
    typeof subject === 'string' && /^[a-z0-9-]{1,64}$/.test(subject) ? subject : undefined;
  const out = await listBookmarks(getPrisma(), session.user, { subject: slug });
  if (out.status !== 200) notFound();
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.personal.bookmarks.title)}
    >
      <PersonalListView
        kind="bookmarks"
        initial={out.body}
        subject={slug}
        now={new Date().toISOString()}
      />
    </StudentShell>
  );
}
