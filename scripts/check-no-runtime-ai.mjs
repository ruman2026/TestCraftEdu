// CI guard (CLAUDE.md hard rule): no AI SDK or AI key in apps/web, apps/worker, apps/pdf-worker.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BAN = [
  /@anthropic-ai\//,
  /\banthropic\b/i,
  /\bopenai\b/i,
  /@google\/(generative-ai|genai)/,
  /@ai-sdk\//,
  /\blangchain/i,
  /\bgroq-sdk\b/,
  /\bcohere/i,
  /\bmistralai\b/i,
  /ANTHROPIC_API_KEY/,
  /OPENAI_API_KEY/,
  /GEMINI_API_KEY/,
  /GOOGLE_AI_/,
];
const roots = ['apps/web', 'apps/worker', 'apps/pdf-worker', 'packages'];
const skip = new Set([
  'node_modules',
  '.next',
  '.next-gallery',
  '.next-flows',
  'dist',
  'generated',
  'coverage',
]);
const hits = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) walk(p);
    else if (
      /\.(ts|tsx|js|mjs|cjs|json|env|yml|yaml|example)$/.test(name) &&
      name !== 'pnpm-lock.yaml'
    ) {
      const text = readFileSync(p, 'utf8');
      for (const re of BAN) if (re.test(text)) hits.push(`${p}: ${re}`);
    }
  }
}
for (const r of roots) if (existsSync(r)) walk(r);
if (hits.length) {
  console.error('AI usage found outside tools/content-cli:\n' + hits.join('\n'));
  process.exit(1);
}
console.log('No runtime AI usage found.');
