'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { Lang } from '@/i18n';
import { useUiLang } from '@/lib/use-ui-lang';
import type { ByLang, StudentCopy } from './copy';

interface StudentCtx {
  lang: Lang;
  c: StudentCopy;
}

const Ctx = createContext<StudentCtx | null>(null);

/** Provides the copy in the device's interface language. `lang` forces one (the preview gallery and tests). */
export function StudentCopyProvider({
  copy,
  lang,
  children,
}: {
  copy: ByLang<StudentCopy>;
  lang?: Lang;
  children: ReactNode;
}) {
  const device = useUiLang();
  const l = lang ?? device;
  return <Ctx.Provider value={{ lang: l, c: copy[l] }}>{children}</Ctx.Provider>;
}

export function useStudent(): StudentCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStudent() outside StudentCopyProvider');
  return v;
}
