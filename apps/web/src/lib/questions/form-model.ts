import type { CqContent, McqContent, QuestionContent } from '@hsc/content-format';

// ADM-09 / ADM-10 form model (P2-S9a): plain strings for every input, converted to and from the shared
// `QuestionContent` shape. Pure and dependency-free (type imports only), so it runs in the browser: the browser never
// imports the content-format runtime (node:crypto, sanitize-html); rendering and validation happen on the server.
//
// `toContent` layers the form over the loaded content, so fields the form does not show (explanation tier, sourceRef,
// generator labels, the stimulus hash) travel unchanged from version to version.

type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
type Level = 'KNOWLEDGE' | 'COMPREHENSION' | 'APPLICATION' | 'HIGHER_ABILITY';
export type CqLabelValue = 'KA' | 'KHA' | 'GA' | 'GHA';
export const CQ_LABEL_ORDER: readonly CqLabelValue[] = ['KA', 'KHA', 'GA', 'GHA'];
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;

export interface McqForm {
  kind: 'MCQ';
  language: 'BN' | 'EN';
  stem: string;
  mcqFormat: 'STANDARD' | 'MULTIPLE_COMPLETION';
  difficulty: Difficulty | '';
  marks: string;
  options: string[];
  /** 1-based, like the stored content. */
  correct: number;
  concept: string;
  reasoning: string;
  misconception: string;
  /** One note per option (empty = none). */
  notes: string[];
}
export interface CqSubForm {
  label: CqLabelValue;
  prompt: string;
  marks: string;
  level: Level | '';
  answer: string;
}
export interface CqForm {
  kind: 'CQ';
  language: 'BN' | 'EN';
  stem: string;
  difficulty: Difficulty | '';
  subs: CqSubForm[];
}
export type QuestionForm = McqForm | CqForm;

export function emptyForm(kind: 'MCQ' | 'CQ'): QuestionForm {
  return kind === 'MCQ'
    ? {
        kind,
        language: 'BN',
        stem: '',
        mcqFormat: 'STANDARD',
        difficulty: '',
        marks: '',
        options: ['', '', '', ''],
        correct: 1,
        concept: '',
        reasoning: '',
        misconception: '',
        notes: ['', '', '', ''],
      }
    : {
        kind,
        language: 'BN',
        stem: '',
        difficulty: '',
        subs: CQ_LABEL_ORDER.map((label, i) => ({
          label,
          prompt: '',
          marks: String([1, 2, 3, 4][i]),
          level: '',
          answer: '',
        })),
      };
}

export function toForm(c: QuestionContent): QuestionForm {
  if (c.type === 'MCQ') {
    const notes = c.options.map(
      (_, i) => c.optionNotes?.find((n) => n.position === i + 1)?.note ?? '',
    );
    return {
      kind: 'MCQ',
      language: c.language,
      stem: c.stem,
      mcqFormat: c.mcqFormat,
      difficulty: c.difficulty ?? '',
      marks: c.marks !== undefined && c.marks !== 1 ? String(c.marks) : '',
      options: c.options.map((o) => o.text),
      correct: c.correctOption,
      concept: c.explanation?.concept ?? '',
      reasoning: c.explanation?.reasoning ?? '',
      misconception: c.explanation?.misconception ?? '',
      notes,
    };
  }
  return {
    kind: 'CQ',
    language: c.language,
    stem: c.stem,
    difficulty: c.difficulty ?? '',
    subs: CQ_LABEL_ORDER.map((label) => {
      const s = c.subQuestions.find((x) => x.label === label);
      return {
        label,
        prompt: s?.prompt ?? '',
        marks: s ? String(s.marks) : '',
        level: s?.cognitiveLevel ?? '',
        answer: s?.answer?.text ?? '',
      };
    }),
  };
}

type Origin = 'HUMAN' | 'AI_DRAFTED' | 'AI_DRAFTED_HUMAN_EDITED';
/** Text a person changed in AI-drafted material is no longer purely AI-drafted (PRD E.13 provenance). */
const origin = (was: Origin | undefined, changed: boolean): Origin =>
  !was ? 'HUMAN' : was === 'AI_DRAFTED' && changed ? 'AI_DRAFTED_HUMAN_EDITED' : was;

const num = (s: string): number | undefined => {
  const t = s.trim();
  if (t === '') return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
};

type Explanation = NonNullable<McqContent['explanation']>;
/** The explanation with the three editable texts replaced; a field that was absent and is still empty stays absent. */
function explanationOf(
  prev: Explanation | null,
  v: { concept: string | null; reasoning: string | null; misconception: string | null },
  changed: boolean,
): Explanation {
  const out: Explanation = {
    ...(prev ?? {}),
    tier: prev?.tier ?? 1,
    origin: origin(prev?.origin, changed),
  };
  for (const k of ['concept', 'reasoning', 'misconception'] as const) {
    if (v[k] !== null || prev?.[k] !== undefined) out[k] = v[k];
    else delete out[k];
  }
  return out;
}

export function toContent(base: QuestionContent | null, f: QuestionForm): QuestionContent {
  if (f.kind === 'MCQ') {
    const b = base?.type === 'MCQ' ? base : null;
    const prevExpl = b?.explanation ?? null;
    const concept = f.concept.trim() === '' ? null : f.concept;
    const reasoning = f.reasoning.trim() === '' ? null : f.reasoning;
    const misconception = f.misconception.trim() === '' ? null : f.misconception;
    const explChanged =
      (prevExpl?.concept ?? null) !== concept ||
      (prevExpl?.reasoning ?? null) !== reasoning ||
      (prevExpl?.misconception ?? null) !== misconception;
    const marks = num(f.marks);
    const out: McqContent = {
      ...(b ?? {}),
      type: 'MCQ',
      language: f.language,
      stem: f.stem,
      mcqFormat: f.mcqFormat,
      difficulty: f.difficulty === '' ? null : f.difficulty,
      options: f.options.map((text) => ({ text })),
      correctOption: f.correct,
      explanation:
        concept || reasoning || misconception
          ? explanationOf(prevExpl, { concept, reasoning, misconception }, explChanged)
          : null,
      optionNotes: f.notes.flatMap((note, i) =>
        note.trim() === '' ? [] : [{ position: i + 1, note }],
      ),
    };
    if (marks !== undefined) out.marks = marks;
    else delete out.marks;
    return out;
  }
  const b = base?.type === 'CQ' ? base : null;
  const out: CqContent = {
    ...(b ?? {}),
    type: 'CQ',
    language: f.language,
    stem: f.stem,
    difficulty: f.difficulty === '' ? null : f.difficulty,
    subQuestions: f.subs.map((s) => {
      const prev = b?.subQuestions.find((x) => x.label === s.label);
      const answerText = s.answer.trim() === '' ? null : s.answer;
      return {
        ...(prev ?? {}),
        label: s.label,
        prompt: s.prompt,
        marks: num(s.marks) ?? 0,
        cognitiveLevel: s.level === '' ? null : s.level,
        answer: answerText
          ? {
              ...(prev?.answer ?? {}),
              text: answerText,
              origin: origin(prev?.answer?.origin, (prev?.answer?.text ?? null) !== answerText),
            }
          : null,
      };
    }),
  };
  return out;
}

/** True when the form differs from the content it was loaded from. */
export function isDirty(base: QuestionContent, f: QuestionForm): boolean {
  return JSON.stringify(toForm(base)) !== JSON.stringify(f);
}
