import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StudentShell } from '@/components/layout/student-shell';
import { byLang, studentCopyByLang } from '@/components/student/copy';
import { SettingsView } from '@/components/student/settings-views';
import { getDict } from '@/i18n';
import { requirePageAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { requestDeletionAction, saveSettingsAction } from './actions';

// STU-15 `/me/settings` (PRD C.14). Own profile only (`account.manage`, owner), never cached or indexed.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.personal.settings.title,
  robots: { index: false, follow: false },
};

export default async function SettingsPage() {
  const session = await requirePageAccess('account.manage', {
    nextPath: '/me/settings',
    resource: (id) => ({ ownerId: id }),
  });
  const me = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: { displayName: true, hscYear: true, dailyGoal: true, uiLanguage: true },
  });
  if (!me) notFound();
  return (
    <StudentShell
      copy={studentCopyByLang()}
      title={byLang((t) => t.student.personal.settings.title)}
    >
      <SettingsView
        values={me}
        saveAction={saveSettingsAction}
        deleteAction={requestDeletionAction}
      />
    </StudentShell>
  );
}
