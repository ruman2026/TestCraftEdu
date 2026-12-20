import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Prisma version pin (PRD R.4, N.4.1 #11)', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  const exact = /^\d+\.\d+\.\d+$/;

  it('pins prisma, @prisma/client and the adapter to one exact version', () => {
    const v = [
      pkg.dependencies['prisma'],
      pkg.dependencies['@prisma/client'],
      pkg.dependencies['@prisma/adapter-pg'],
    ];
    for (const x of v) expect(x).toMatch(exact);
    expect(new Set(v).size).toBe(1);
  });
});
