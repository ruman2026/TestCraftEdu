'use client';

import { useState } from 'react';

interface E {
  id: string;
  title: string;
  route: string;
  states: string[];
  usesRole: boolean;
}

const VIEWPORTS = [
  { label: '360', w: 360, h: 740 },
  { label: '390', w: 390, h: 780 },
  { label: '1280', w: 1280, h: 800 },
] as const;
const ROLES = ['STUDENT', 'CONTENT_EDITOR', 'CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN'] as const;

// Developer tooling only (not student UI), so English chrome is fine here; the previewed frames use the real copy files.
export function Viewer({ entries }: { entries: E[] }) {
  const [id, setId] = useState(entries[0]?.id ?? '');
  const entry = entries.find((e) => e.id === id) ?? entries[0];
  const [state, setState] = useState<string>(entry?.states[0] ?? '');
  const [vp, setVp] = useState<(typeof VIEWPORTS)[number]>(VIEWPORTS[0]);
  const [role, setRole] = useState<string>('CONTENT_ADMIN');
  const [lang, setLang] = useState<'bn' | 'en'>('bn');
  if (!entry) return null;
  const src = `/_preview/frame/${entry.id}?state=${encodeURIComponent(state)}&role=${role}&lang=${lang}`;
  const sel = 'rounded border border-hairline bg-surface px-2 py-1 text-caption';
  return (
    <div className="flex min-h-dvh flex-col gap-3 p-4">
      <header className="flex flex-wrap items-center gap-3">
        <strong>Gate 1 preview</strong>
        <a className="underline" href="/_preview/kitchen">
          Kitchen sink
        </a>
        <select
          className={sel}
          value={entry.id}
          onChange={(e) => {
            setId(e.target.value);
            setState(entries.find((x) => x.id === e.target.value)?.states[0] ?? '');
          }}
          aria-label="Screen"
        >
          {entries.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
        <select
          className={sel}
          value={state}
          onChange={(e) => setState(e.target.value)}
          aria-label="State"
        >
          {entry.states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          className={sel}
          value={vp.label}
          onChange={(e) => setVp(VIEWPORTS.find((v) => v.label === e.target.value) ?? VIEWPORTS[0])}
          aria-label="Viewport"
        >
          {VIEWPORTS.map((v) => (
            <option key={v.label}>{v.label}</option>
          ))}
        </select>
        <select
          className={sel}
          value={lang}
          onChange={(e) => setLang(e.target.value as 'bn' | 'en')}
          aria-label="Language"
        >
          <option value="bn">বাংলা</option>
          <option value="en">English</option>
        </select>
        {entry.usesRole && (
          <select
            className={sel}
            value={role}
            onChange={(e) => setRole(e.target.value)}
            aria-label="Role"
          >
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        )}
        <span className="text-caption text-ink-muted">real route: {entry.route}</span>
      </header>
      <iframe
        key={src + vp.label}
        title={entry.title}
        src={src}
        style={{ width: vp.w, height: vp.h }}
        className="border border-hairline bg-paper"
      />
    </div>
  );
}
