import { getDict, type Dict, type Lang } from '@/i18n';
import { pickQuestionLabels, type QuestionLabels } from '@/components/question/question-view';

/**
 * The UI copy a student page needs, in both languages, handed to the client once per page so the language toggle
 * works on ISR pages without a server round trip (see lib/ui-lang.ts). A subset of the dictionaries, not all of
 * them, to keep the page payload small. Labels only: no question data, no answers.
 */
export interface StudentCopy {
  appName: string;
  student: Dict['student'];
  q: QuestionLabels;
  common: Pick<Dict['common'], 'retry' | 'working' | 'rateLimited' | 'skipToContent'>;
  errorTitle: string;
}

export type ByLang<T> = Record<Lang, T>;

export function studentCopy(t: Dict): StudentCopy {
  return {
    appName: t.app.name,
    student: t.student,
    q: pickQuestionLabels(t),
    common: {
      retry: t.common.retry,
      working: t.common.working,
      rateLimited: t.common.rateLimited,
      skipToContent: t.common.skipToContent,
    },
    errorTitle: t.system.error.title,
  };
}

/** Both languages, for StudentShell. */
export function studentCopyByLang(): ByLang<StudentCopy> {
  return { bn: studentCopy(getDict('bn')), en: studentCopy(getDict('en')) };
}

/** Same string in both languages, e.g. a top-bar title built from a dictionary template. */
export function byLang<T>(f: (t: Dict) => T): ByLang<T> {
  return { bn: f(getDict('bn')), en: f(getDict('en')) };
}
