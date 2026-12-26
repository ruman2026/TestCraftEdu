'use client';

import { useEffect, useRef, useState } from 'react';
import type { QuestionContent } from '@hsc/content-format';
import type { FieldIssueDTO, PreviewResponse } from './types';

export type PreviewState = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Debounced server-side preview (P2-S9a deviation: the shared renderer needs node-only code, so the browser asks the
 * server instead of bundling it). Only the newest request may answer; offline or without a callback it stays idle.
 */
export function usePreview(
  content: QuestionContent,
  onPreview: ((c: QuestionContent) => Promise<PreviewResponse>) | undefined,
  enabled: boolean,
  initial?: { html: Record<string, string>; issues: FieldIssueDTO[] },
  delayMs = 600,
): { state: PreviewState; html: Record<string, string>; issues: FieldIssueDTO[] } {
  const [state, setState] = useState<PreviewState>(initial ? 'ready' : 'idle');
  const [html, setHtml] = useState<Record<string, string>>(initial?.html ?? {});
  const [issues, setIssues] = useState<FieldIssueDTO[]>(initial?.issues ?? []);
  const latest = useRef(0);
  const key = JSON.stringify(content);

  useEffect(() => {
    if (!onPreview || !enabled) return;
    const mine = ++latest.current;
    setState('loading');
    const timer = setTimeout(() => {
      onPreview(JSON.parse(key) as QuestionContent)
        .then((r) => {
          if (mine !== latest.current) return;
          if (r.ok) {
            setHtml(r.html);
            setIssues(r.issues);
            setState('ready');
          } else setState('error');
        })
        .catch(() => {
          if (mine === latest.current) setState('error');
        });
    }, delayMs);
    return () => clearTimeout(timer);
    // `key` is the content's value; `onPreview` is a stable server action or a stub.
  }, [key, enabled]);

  return { state, html, issues };
}
