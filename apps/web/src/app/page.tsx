import type { Metadata } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { StudentShell } from '@/components/layout/student-shell';
import { studentCopyByLang } from '@/components/student/copy';
import { HomeScreen, type HomeBoard } from '@/components/student/home-screen';
import { getDict } from '@/i18n';
import { authorize } from '@/lib/auth/authorize';
import { getPrisma } from '@/lib/db';
import { listBoards } from '@/lib/public-browse';

// PUB-01 Home (P2-S1). ISR: the same HTML for every visitor (guest view); signed-in extras load client-side
// (PRD K.7). A short window because there is no on-demand revalidation after publish yet, and the read-only
// container smoke test (CI) relies on `/` regenerating into the ISR cache.
export const revalidate = 10;

const t = getDict('bn');
export const metadata: Metadata = {
  title: `${t.app.name} · ${t.student.home.tagline}`,
  description: t.student.home.tagline,
  alternates: { canonical: '/' },
  openGraph: {
    title: t.app.name,
    description: t.student.home.tagline,
    url: '/',
    type: 'website',
    locale: 'bn_BD',
    siteName: t.app.name,
  },
};

/** Boards with published board papers (live data). The image build has no database, so the build renders none. */
async function homeBoards(): Promise<HomeBoard[]> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return [];
  return (await listBoards(getPrisma())).items;
}

export default async function HomePage() {
  if (!authorize(null, 'content.browse').ok) return null; // public page: always allowed; checked before data
  const boards = await homeBoards();
  return (
    <StudentShell copy={studentCopyByLang()}>
      <HomeScreen boards={boards} />
    </StudentShell>
  );
}
