// Fails if the production build contains the Gate 1 preview gallery (apps/web/src/preview, *.preview.tsx routes).
// Run after `next build` WITHOUT NEXT_PUBLIC_PREVIEW=1.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.join(process.cwd(), 'apps/web/.next');
const NEEDLES = ['/_preview', '%5Fpreview', 'Gate 1 preview', 'PREVIEW_NOW', 'Kitchen sink'];
const hits = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name === 'cache' || name === 'dev') continue;
      walk(p);
    } else if (/\.(js|json|html|rsc|txt|map|mjs)$/.test(name) && st.size < 20_000_000) {
      const text = readFileSync(p, 'utf8');
      for (const n of NEEDLES)
        if (text.includes(n)) hits.push(`${path.relative(process.cwd(), p)}: ${n}`);
    }
  }
}

walk(root);
if (hits.length) {
  console.error(
    'Preview gallery leaked into the production build:\n' + hits.slice(0, 20).join('\n'),
  );
  process.exit(1);
}
console.log('check:no-preview OK: no preview routes or mocks in the production build');
