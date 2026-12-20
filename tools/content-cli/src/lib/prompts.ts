import { readFileSync } from 'node:fs';

export interface Prompt {
  name: string;
  version: string;
  /** `name/version`, stored as `promptVersion` on every AI-touched record. */
  id: string;
  text: string;
}

const cache = new Map<string, Prompt>();

/** Versioned prompts live in tools/content-cli/prompts/*.md (PRD F.10). First line: `<!-- prompt: NAME version: N -->`. */
export function loadPrompt(file: string): Prompt {
  const hit = cache.get(file);
  if (hit) return hit;
  const raw = readFileSync(new URL(`../../prompts/${file}`, import.meta.url), 'utf8');
  const m = /^<!--\s*prompt:\s*(\S+)\s+version:\s*(\S+)\s*-->\s*/.exec(raw);
  if (!m) throw new Error(`prompt ${file} has no version header`);
  const p = {
    name: m[1]!,
    version: m[2]!,
    id: `${m[1]}/${m[2]}`,
    text: raw.slice(m[0].length).trim(),
  };
  cache.set(file, p);
  return p;
}
