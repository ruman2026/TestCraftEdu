// CI check (PRD N.4.1 #11, R.4): Prisma packages must be pinned to one exact version.
import { readFileSync } from 'node:fs';

// Every package.json that names a Prisma package must use the same exact version.
const files = ['../packages/db/package.json', '../apps/worker/package.json'];
const names = ['prisma', '@prisma/client', '@prisma/adapter-pg'];
const versions = new Set();
let failed = false;
for (const f of files) {
  const pkg = JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
  for (const name of names) {
    const v = pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
    if (v === undefined) continue;
    if (!/^\d+\.\d+\.\d+$/.test(v)) {
      console.error(`${f}: ${name} must be pinned exactly (got ${v})`);
      failed = true;
    } else versions.add(v);
  }
}
if (versions.size > 1) {
  console.error(`Prisma packages must share one version (got ${[...versions].join(', ')})`);
  failed = true;
}
if (failed) process.exit(1);
console.log(`Prisma pinned at ${[...versions][0]}`);
