'use client';

import Form from 'next/form';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { SEARCH_KEYS, SEARCH_PATH } from '@/dto/public/search';
import { clearRecentSearches, forgetSearch, rememberSearch } from '@/lib/recent-searches';
import { scopeFromPath, type SearchScopeParams } from '@/lib/search-scope';
import { useOnline } from '@/lib/use-online';
import { useRecentSearches } from '@/lib/use-recent-searches';
import { cn } from '@/components/ui/cn';
import { ClockIcon, SearchIcon, WifiOffIcon, XIcon } from '@/components/ui/icons';
import { useStudent } from './student-context';

// OV-07 (PRD C.5, K.6): the top-bar search. Phone and tablet: the search icon opens a full-screen overlay (the icon
// stays a plain link to /search without JavaScript). Desktop: an inline field that widens on focus, with a dropdown.
// Both carry the device-local recent searches (max 10, "সব মুছে ফেলো") and, on a chapter or board page, a switch
// to search only inside that page's scope. Searching needs the network (K.8); the query is never stored elsewhere.
// The forms are GET forms to /search (next/form: client navigation in the app, a plain GET without JavaScript).

export interface SearchBoxPreview {
  open?: boolean;
  recent?: string[];
  offline?: boolean;
}

/** The scope as hidden fields, in the canonical key order (one search, one URL). */
function ScopeFields({ scope }: { scope: SearchScopeParams | null }) {
  if (!scope) return null;
  return (
    <>
      {SEARCH_KEYS.map((k) => {
        const v = (scope as Record<string, string | number | undefined>)[k];
        return v === undefined ? null : <input key={k} type="hidden" name={k} value={String(v)} />;
      })}
    </>
  );
}

/** Shared submit guard: offline never navigates; a non-empty query is remembered on this device. */
function onSearchSubmit(e: FormEvent<HTMLFormElement>, offline: boolean, q: string) {
  if (offline) {
    e.preventDefault();
    return;
  }
  const text = q.trim();
  if (text) rememberSearch(text);
}

function RecentList({
  items,
  onPick,
  className,
}: {
  items: string[];
  onPick: (q: string) => void;
  className?: string;
}) {
  const { c } = useStudent();
  const s = c.student.search;
  const titleId = useId();
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex flex-col gap-1', className)}
      data-testid="recent-searches"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="text-caption text-ink-muted">
          {s.recentTitle}
        </h2>
        <button
          type="button"
          onClick={() => clearRecentSearches()}
          className="tap min-h-12 rounded-control px-2 text-caption text-brand hover:underline"
        >
          {s.clearAll}
        </button>
      </div>
      <ul className="flex flex-col">
        {items.map((q) => (
          <li key={q} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPick(q)}
              className="tap flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-control px-2 text-start text-ui text-ink hover:bg-tint"
            >
              <ClockIcon size={18} className="shrink-0 text-ink-muted" />
              <span className="truncate">{q}</span>
            </button>
            <button
              type="button"
              onClick={() => forgetSearch(q)}
              aria-label={`${s.clearInput}: ${q}`}
              className="tap flex size-12 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-tint"
            >
              <XIcon size={16} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SearchInput({
  q,
  setQ,
  offline,
  autoFocus,
  inputRef,
  onFocus,
}: {
  q: string;
  setQ: (v: string) => void;
  offline: boolean;
  autoFocus?: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onFocus?: () => void;
}) {
  const { c } = useStudent();
  const s = c.student.search;
  const noteId = useId();
  return (
    <div className="relative flex min-w-0 flex-1 items-center">
      <SearchIcon size={20} className="pointer-events-none absolute start-3 text-ink-muted" />
      <input
        ref={inputRef}
        type="search"
        name="q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={onFocus}
        maxLength={200}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="search"
        aria-label={s.inputLabel}
        placeholder={s.placeholder}
        aria-describedby={offline ? noteId : undefined}
        className="h-12 w-full min-w-0 rounded-pill border-[1.5px] border-control bg-surface ps-10 pe-11 text-ui text-ink [&::-webkit-search-cancel-button]:hidden"
      />
      {offline && (
        <span id={noteId} className="sr-only">
          {s.needsNet}
        </span>
      )}
      {q !== '' && (
        <button
          type="button"
          onClick={() => {
            setQ('');
            inputRef.current?.focus();
          }}
          aria-label={s.clearInput}
          className="tap absolute end-0 flex size-12 items-center justify-center rounded-pill text-ink-muted hover:bg-tint"
        >
          <XIcon size={18} />
        </button>
      )}
    </div>
  );
}

function ScopeSwitch({ on, setOn }: { on: boolean; setOn: (v: boolean) => void }) {
  const { c } = useStudent();
  return (
    <label className="flex min-h-12 items-center gap-3 px-1 text-ui text-ink">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => setOn(e.target.checked)}
        className="size-5 accent-brand"
      />
      {c.student.search.inScope}
    </label>
  );
}

function OfflineNote() {
  const { c } = useStudent();
  return (
    <p role="status" className="flex items-center gap-2 text-caption text-ink-muted">
      <WifiOffIcon size={16} />
      {c.student.search.needsNet}
    </p>
  );
}

/** Shared state of both forms: the text, the scope switch, connectivity and the stored recent searches. */
function useSearchBox(pathname: string | null, preview?: SearchBoxPreview) {
  const scope = scopeFromPath(pathname);
  const [q, setQ] = useState('');
  const [inScope, setInScope] = useState(scope !== null);
  const online = useOnline();
  const stored = useRecentSearches();
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const offline = preview?.offline ?? !online;
  /** A recent search: put it in the box and submit the form (same path as typing it). */
  const pick = (text: string) => {
    if (offline) return;
    flushSync(() => setQ(text));
    formRef.current?.requestSubmit();
  };
  return {
    scope,
    q,
    setQ,
    inScope,
    setInScope,
    offline,
    recent: preview?.recent ?? stored,
    formRef,
    inputRef,
    pick,
  };
}

/** Phone/tablet: full-screen `<dialog>`; Back (history entry), Esc and ✕ close it. Rendered only while open. */
function SearchOverlay({
  onClose,
  pathname,
  preview,
}: {
  onClose: () => void;
  pathname: string | null;
  preview?: SearchBoxPreview;
}) {
  const { c } = useStudent();
  const s = c.student.search;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const box = useSearchBox(pathname, preview);
  const pushed = useRef(false);

  // One history entry while open, so the phone's Back button closes the overlay instead of leaving the page.
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    if (preview) return;
    window.history.pushState({ ...window.history.state, tcSearchOverlay: true }, '');
    pushed.current = true;
    const onPop = () => {
      pushed.current = false;
      onClose();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [onClose, preview]);

  const close = () => {
    if (pushed.current)
      window.history.back(); // popstate → onClose
    else onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-surface p-0 text-ink"
      data-testid="search-overlay"
    >
      {/* `replace`: the results page takes the overlay's history entry, so Back returns to this page */}
      <Form
        ref={box.formRef}
        action={SEARCH_PATH}
        prefetch={false}
        replace
        role="search"
        onSubmit={(e) => {
          onSearchSubmit(e, box.offline, box.q);
          if (e.defaultPrevented) return;
          pushed.current = false;
          onClose();
        }}
        className="flex h-full flex-col gap-4 overflow-y-auto p-3"
      >
        <h2 id={titleId} className="sr-only">
          {s.title}
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={close}
            aria-label={s.close}
            className="tap flex size-12 shrink-0 items-center justify-center rounded-control text-ink hover:bg-tint"
          >
            <XIcon size={22} />
          </button>
          <SearchInput
            q={box.q}
            setQ={box.setQ}
            offline={box.offline}
            autoFocus
            inputRef={box.inputRef}
          />
          <button
            type="submit"
            disabled={box.offline}
            className="tap min-h-12 shrink-0 rounded-pill px-4 text-ui text-brand hover:bg-brand-tint disabled:opacity-50"
          >
            {s.submit}
          </button>
        </div>
        {box.offline && <OfflineNote />}
        {box.scope && <ScopeSwitch on={box.inScope} setOn={box.setInScope} />}
        <ScopeFields scope={box.inScope ? box.scope : null} />
        <RecentList items={box.recent} onPick={box.pick} />
      </Form>
    </dialog>
  );
}

/** Desktop: inline field in the top bar that widens on focus; recent searches drop down below it. */
function SearchInline({
  pathname,
  preview,
}: {
  pathname: string | null;
  preview?: SearchBoxPreview;
}) {
  const box = useSearchBox(pathname, preview);
  const [open, setOpen] = useState(false);
  const showDrop = open && (box.recent.length > 0 || box.scope !== null || box.offline);

  return (
    <Form
      ref={box.formRef}
      action={SEARCH_PATH}
      prefetch={false}
      role="search"
      onSubmit={(e) => {
        onSearchSubmit(e, box.offline, box.q);
        if (e.defaultPrevented) return;
        setOpen(false);
        box.inputRef.current?.blur();
      }}
      onBlur={(e) => {
        if (!box.formRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false);
          box.inputRef.current?.blur();
        }
      }}
      className={cn(
        'relative hidden items-center transition-[width] duration-200 desktop:flex motion-reduce:transition-none',
        open ? 'w-[420px]' : 'w-64',
      )}
      data-testid="search-inline"
    >
      <SearchInput
        q={box.q}
        setQ={box.setQ}
        offline={box.offline}
        inputRef={box.inputRef}
        onFocus={() => setOpen(true)}
      />
      <ScopeFields scope={box.inScope ? box.scope : null} />
      {showDrop && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 flex flex-col gap-2 rounded-sheet border border-hairline bg-surface p-3 shadow-sheet">
          {box.offline && <OfflineNote />}
          {box.scope && <ScopeSwitch on={box.inScope} setOn={box.setInScope} />}
          <RecentList items={box.recent} onPick={box.pick} />
        </div>
      )}
    </Form>
  );
}

/** The top-bar search: icon + overlay below desktop, inline field on desktop (not on /search, which has its own). */
export function SearchLauncher({
  pathname,
  preview,
}: {
  /** The current path (the shell passes the router's, or the gallery's fixture). */
  pathname: string | null;
  preview?: SearchBoxPreview;
}) {
  const { c } = useStudent();
  const [open, setOpen] = useState(preview?.open ?? false);
  const closeOverlay = useCallback(() => setOpen(false), []);
  return (
    <>
      <Link
        href={SEARCH_PATH}
        aria-label={c.student.topBar.search}
        aria-haspopup="dialog"
        onClick={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
        className="tap flex size-12 shrink-0 items-center justify-center rounded-control text-ink hover:bg-tint desktop:hidden"
      >
        <SearchIcon size={22} />
      </Link>
      {open && <SearchOverlay onClose={closeOverlay} pathname={pathname} preview={preview} />}
      {pathname !== SEARCH_PATH && <SearchInline pathname={pathname} preview={preview} />}
    </>
  );
}
