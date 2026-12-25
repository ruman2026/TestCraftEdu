import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PracticeSessionPageView } from '@/components/student/practice-page-views';
import { parsePracticeQuery } from '@/dto/student/practice-session';
import { getDict } from '@/i18n';
import { authorize } from '@/lib/auth/authorize';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { loadPracticeSettings } from '@/lib/practice/settings';
import { signInGoogleAction } from '../../(auth)/actions';

// STU-02 `/practice/session?source=…` (PRD B.2 P2-S2, C.4, K.3). The session is rebuilt from the URL; the server HTML
// is the shell only (no question, no answer): the browser fetches the list from GET /api/practice/session and each
// answer from the check/reveal APIs. Never cached or indexed.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: getDict('bn').student.practice.sessionTitle,
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PracticeSessionPage({ searchParams }: Props) {
  const q = parsePracticeQuery(await searchParams);
  if (!q) notFound();
  const session = await currentSession();
  const user = session?.user ?? null;
  const decision = user ? authorize(user, 'practice.use') : authorize(null, 'content.browse');
  if (!decision.ok) notFound();
  const settings = await loadPracticeSettings(getPrisma());
  return (
    <PracticeSessionPageView
      source={q.source}
      seed={q.seed}
      signedIn={user !== null}
      guestQuestionsPerDay={settings.guestQuestionsPerDay}
      googleAction={signInGoogleAction}
    />
  );
}
