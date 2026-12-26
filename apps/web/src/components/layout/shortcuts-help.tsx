'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { KeyboardIcon } from '@/components/ui/icons';
import type { Dict } from '@/i18n';

// OV-44 keyboard shortcuts (UI inventory). `?` opens this list anywhere in the admin shell. Only shortcuts that exist are
// listed: J / K / X / Enter on the question list (ADM-07, PRD J.3) and Esc, which the native dialogs handle themselves.
// The `?` key is ignored while typing, with a modifier held, or while another dialog is open.

function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.closest('input, textarea, select, [contenteditable="true"]') !== null;
}

function Key({ children }: { children: string }) {
  return (
    <kbd className="num inline-flex min-w-8 items-center justify-center rounded-control border border-control bg-tint px-2 py-0.5 text-caption text-ink">
      {children}
    </kbd>
  );
}

function Row({ keys, label }: { keys: string[]; label: string }) {
  return (
    <li className="flex min-h-12 items-center justify-between gap-3 py-1">
      <span className="text-ui text-ink">{label}</span>
      <span className="flex shrink-0 items-center gap-1">
        {keys.map((k) => (
          <Key key={k}>{k}</Key>
        ))}
      </span>
    </li>
  );
}

export function ShortcutsHelp({ t, initialOpen = false }: { t: Dict; initialOpen?: boolean }) {
  const s = t.adminPlatform.shortcuts;
  const [open, setOpen] = useState(initialOpen);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if (typing(e.target) || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      {/* A phone has no keyboard: the button is for tablet and up (and for anyone who cannot type `?`). */}
      <button
        type="button"
        aria-label={s.button}
        onClick={() => setOpen(true)}
        className="tap hidden size-12 items-center justify-center rounded-control text-ink hover:bg-tint tablet:flex"
      >
        <KeyboardIcon size={24} />
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={s.title} wide>
        <p className="text-ui text-ink-muted">{s.intro}</p>
        <section aria-label={s.general}>
          <h3 className="text-ui text-ink-muted">{s.general}</h3>
          <ul className="divide-y divide-hairline">
            <Row keys={['?']} label={s.help} />
            <Row keys={['Esc']} label={s.dismiss} />
          </ul>
        </section>
        <section aria-label={s.questionList}>
          <h3 className="text-ui text-ink-muted">{s.questionList}</h3>
          <ul className="divide-y divide-hairline">
            <Row keys={['J']} label={s.next} />
            <Row keys={['K']} label={s.prev} />
            <Row keys={['X']} label={s.select} />
            <Row keys={['Enter']} label={s.openRow} />
          </ul>
        </section>
        <Button variant="secondary" fullWidth onClick={() => setOpen(false)}>
          {s.close}
        </Button>
      </Dialog>
    </>
  );
}
