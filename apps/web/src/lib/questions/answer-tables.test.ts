import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Structural leak guard (PRD D.3.3, L.2, CLAUDE.md): answer-bearing tables are separate on purpose so a
// leak shows up in code review. Application code may read them only from the allow-listed modules; a new
// reader must be added here deliberately. The PDF worker must never reference them at all.

const ROOT = path.resolve(import.meta.dirname, '../../../../..');
const ANSWER_TABLES =
  /\b(mcqAnswerKey|questionExplanation|optionExplanation|cqSubQuestionAnswer|McqAnswerKey|QuestionExplanation|OptionExplanation|CqSubQuestionAnswer)\b/;

/** Modules allowed to touch answer tables, with the reason. */
const ALLOWED: Record<string, string> = {
  'apps/web/src/lib/questions/service.ts':
    'writes versions; reads a version back for "Edit passage" (staff only)',
  'apps/web/src/dto/student/reveal.ts':
    'reveal DTO: key + explanation (MCQ) or sub-question answers (CQ) for one visible question (PRD L.1, L.2)',
  'apps/web/src/dto/student/practice-check.ts':
    'practice check DTO: key + explanation for one visible MCQ, built after the answer is recorded (PRD C.4, L.2)',
  'apps/web/src/dto/exam/result.ts':
    'post-submission exam result/review DTO comments name the tables; built only for a finished attempt (PRD G.9 #9)',
  'apps/web/src/lib/exams/score.ts':
    'scores an attempt against the pinned version key inside the submit / sweeper / late-sync transaction (PRD D.6)',
  'apps/web/src/lib/exams/eligibility.ts':
    'existence check only (shared by custom exams and Model Tests): an exam never pins a question whose version has no key (no key content is read)',
};

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (['node_modules', '.next', 'generated', 'dist'].includes(name)) continue;
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.(test|int\.test|spec)\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

const rel = (p: string) => path.relative(ROOT, p).split(path.sep).join('/');

describe('answer-bearing tables are only read by allow-listed modules', () => {
  it('apps/web', () => {
    const offenders = walk(path.join(ROOT, 'apps/web/src'))
      .filter((f) => ANSWER_TABLES.test(readFileSync(f, 'utf8')))
      .map(rel)
      .filter((f) => !(f in ALLOWED));
    expect(offenders).toEqual([]);
  });

  it('the worker and the PDF worker never reference them (CQ answers never reach the PDF worker)', () => {
    for (const app of ['apps/worker/src', 'apps/pdf-worker/src']) {
      const dir = path.join(ROOT, app);
      let files: string[];
      try {
        files = walk(dir);
      } catch {
        continue; // pdf-worker does not exist before Phase 3
      }
      const offenders = files.filter((f) => ANSWER_TABLES.test(readFileSync(f, 'utf8'))).map(rel);
      expect(offenders, app).toEqual([]);
    }
  });

  it('the search refresh selects no answer-bearing column', () => {
    const src = readFileSync(path.join(ROOT, 'apps/web/src/lib/questions/search.ts'), 'utf8');
    expect(src).not.toMatch(ANSWER_TABLES);
    expect(src).not.toMatch(/answerKey/);
  });
});
