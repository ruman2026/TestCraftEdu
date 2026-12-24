import type { QuestionPageDTO } from '@/dto/public/questions';
import type { RevealDTO } from '@/dto/student/reveal';
import type { QuestionContent, QuestionOverlay } from './question-view';

/** Renderer input for the public question page: content only, nothing answer-bearing exists in the DTO. */
export function publicContent(
  page: Pick<QuestionPageDTO, 'question' | 'stimulusSiblings'>,
): QuestionContent {
  const q = page.question;
  const orders = [q.stimulusOrder, ...page.stimulusSiblings.map((s) => s.stimulusOrder)].filter(
    (n): n is number => n !== null,
  );
  return {
    type: q.type,
    language: q.language,
    mcqFormat: q.mcqFormat,
    stemHtml: q.stemHtml,
    stimulus: q.stimulus
      ? {
          titleBn: q.stimulus.titleBn,
          bodyHtml: q.stimulus.bodyHtml,
          range: orders.length ? { from: Math.min(...orders), to: Math.max(...orders) } : null,
        }
      : null,
    options: q.options.map((o) => ({ position: o.position, html: o.bodyHtml })),
    subQuestions: q.subQuestions.map((s) => ({
      label: s.label,
      promptHtml: s.promptHtml,
      marks: s.marks,
    })),
  };
}

/** The answer overlay, built in the browser from a successful reveal response only. */
export function revealOverlay(r: RevealDTO): QuestionOverlay {
  if (r.type === 'MCQ')
    return {
      correctPosition: r.correctPosition,
      optionNotes: r.optionNotes,
      explanation: r.explanation,
    };
  return { cqAnswers: Object.fromEntries(r.answers.map((a) => [a.label, a.answerHtml])) };
}
