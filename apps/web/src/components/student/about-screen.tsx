'use client';

import type { Dict } from '@/i18n';
import { LinkButton } from '@/components/ui/button';
import { boardHref } from '@/lib/board-nav';
import type { ByLang } from './copy';
import { Breadcrumbs } from './breadcrumbs';
import { useStudent } from './student-context';

// PUB-15 `/about` (UI_PAGE_INVENTORY PUB-15, PRD K.7, Q14): a static 68ch text page: what the platform is, how
// questions are checked, and the AI-assisted content note (human-checked before publishing). Copy: `about.*`.
export function AboutScreen({ text }: { text: ByLang<Dict['about']> }) {
  const { lang, c } = useStudent();
  const a = text[lang];
  return (
    <article className="flex max-w-[68ch] flex-col gap-6" data-testid="about">
      <div className="flex flex-col gap-3">
        <Breadcrumbs
          items={[
            { label: c.student.nav.home, href: '/' },
            { label: a.title, href: null },
          ]}
          label={c.student.question.breadcrumb}
        />
        <h1 className="text-title text-ink">{a.title}</h1>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-section text-ink">{a.whatTitle}</h2>
        <p className="text-body text-ink">{a.whatBody}</p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-section text-ink">{a.checkTitle}</h2>
        <p className="text-body text-ink">{a.checkBody}</p>
      </section>
      <section className="flex flex-col gap-2" data-testid="ai-note">
        <h2 className="text-section text-ink">{a.aiTitle}</h2>
        <p className="text-body text-ink">{a.aiBody}</p>
      </section>
      <LinkButton href={boardHref.chooser} variant="secondary">
        {a.boardLink}
      </LinkButton>
    </article>
  );
}
