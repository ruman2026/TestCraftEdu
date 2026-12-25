'use client';

import Link from 'next/link';
import type { VariationDTO } from '@/dto/public/questions';
import { STUDENT_ROUTES } from '@/lib/student-nav';
import type { StudentCopy } from './copy';

// Variations tab / side section (PRD C.4, D.4.1): other published members of the question's family with the
// difference label. MCQ and CQ members are separate groups. Links only; no answers.

export function VariationsList({ variations, c }: { variations: VariationDTO[]; c: StudentCopy }) {
  const p = c.student.practice;
  const q = c.student.question;
  const groups = [
    { type: 'MCQ' as const, title: q.titleMcq },
    { type: 'CQ' as const, title: q.titleCq },
  ]
    .map((g) => ({ ...g, items: variations.filter((v) => v.type === g.type) }))
    .filter((g) => g.items.length > 0);
  return (
    <div className="flex flex-col gap-4" data-testid="variations">
      {groups.map((g) => (
        <section key={g.type} className="flex flex-col gap-1">
          {groups.length > 1 && <h3 className="text-caption text-ink-subtle">{g.title}</h3>}
          <ul className="flex flex-col divide-y divide-hairline">
            {g.items.map((v) => (
              <li key={v.publicCode}>
                <Link
                  href={STUDENT_ROUTES.question(v.publicCode)}
                  className="flex min-h-12 flex-col justify-center gap-1 py-2 hover:bg-tint"
                >
                  <span className="text-ui text-brand">
                    {v.excerpt || (v.type === 'MCQ' ? q.titleMcq : q.titleCq)}
                  </span>
                  <span className="self-start rounded-pill bg-tint px-2 py-0.5 text-caption text-ink-muted">
                    {p.variant[v.variantType]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
