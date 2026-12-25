import type { Metadata } from 'next';
import { ExamsHubPageView } from '@/components/exam/exam-page-views';
import { getDict } from '@/i18n';
import { currentSession } from '@/lib/auth/guards';

// STU-03 `/exams`. Guests see the login prompt; the list itself is fetched from GET /api/exams/hub (per student, no-store).
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: getDict('bn').student.exams.title,
  robots: { index: false, follow: false },
};

export default async function ExamsPage() {
  const session = await currentSession();
  return <ExamsHubPageView signedIn={!!session} />;
}
