import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as pub from './questions';

// N.7 (schema level): no public DTO schema can carry an answer-bearing field, and the public modules never
// select an answer-bearing relation. The reveal DTO is the only module that does (dto/student/reveal.ts).
const BANNED = /correct|isCorrect|answer|explanation|note|reasoning|concept|misconception/i;

function keysOf(schema: z.ZodType, seen = new Set<z.ZodType>(), out: string[] = []): string[] {
  if (seen.has(schema)) return out;
  seen.add(schema);
  const def = (
    schema as unknown as {
      def: {
        type: string;
        shape?: Record<string, z.ZodType>;
        element?: z.ZodType;
        innerType?: z.ZodType;
        options?: z.ZodType[];
      };
    }
  ).def;
  if (def.type === 'object' && def.shape)
    for (const [k, v] of Object.entries(def.shape)) {
      out.push(k);
      keysOf(v, seen, out);
    }
  if (def.element) keysOf(def.element, seen, out);
  if (def.innerType) keysOf(def.innerType, seen, out);
  for (const o of def.options ?? []) keysOf(o, seen, out);
  return out;
}

describe('public DTO schemas', () => {
  const schemas = Object.entries(pub).filter(([, v]) => v instanceof z.ZodType) as [
    string,
    z.ZodType,
  ][];

  it('has schemas to check', () => expect(schemas.length).toBeGreaterThan(10));

  it.each(schemas)('%s has no answer-bearing key and is strict', (_name, schema) => {
    const keys = keysOf(schema);
    expect(keys.filter((k) => BANNED.test(k))).toEqual([]);
    const def = (schema as unknown as { def: { type: string } }).def;
    if (def.type === 'object')
      expect(() => (schema as z.ZodObject).parse({ __extra: 1 })).toThrow();
  });
});

describe('public modules never select answer relations', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  const files = ['dto/public/questions.ts', 'lib/public-browse.ts'];
  it.each(files)('%s', (f) => {
    const src = readFileSync(path.join(root, f), 'utf8')
      .replace(/\/\/.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(
      /answerKey|correctOption|explanation|optionNote|OptionExplanation|SubQuestionAnswer|answerHtml|\banswer\b/i,
    );
    expect(src).not.toMatch(/dto\/student\/reveal/);
  });
});
