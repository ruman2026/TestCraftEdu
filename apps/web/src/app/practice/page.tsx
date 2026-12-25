import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PracticeHubPageView } from '@/components/student/practice-page-views';
import { getDict } from '@/i18n';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadPracticeHub } from '@/lib/practice/hub';
import { signInGoogleAction } from '../(auth)/actions';

// STU-01 `/practice` (PRD B.2 P2-S2, C.2). Per user (completion %), so rendered on every request and never cached
// or indexed (robots.txt disallows /practice too). Names and counts only: no question content, no answers.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: getDict('bn').student.practice.sessionTitle,
  robots: { index: false, follow: false },
};

export default async function PracticePage() {
  const session = await currentSession();
  const data = await loadPracticeHub(getPrisma(), session?.user ?? null); // authorizes before any data access
  if (!data) notFound();
  return <PracticeHubPageView data={data} googleAction={signInGoogleAction} />;
}
