import { describe, expect, it } from 'vitest';
import { createLogger } from './logger';

function capture() {
  const lines: string[] = [];
  const log = createLogger({ service: 't', level: 'info', write: (l) => lines.push(l) });
  return { lines, log };
}

describe('logger', () => {
  it('emits one JSON object per line with level, time, service, msg', () => {
    const { lines, log } = capture();
    log.info('hello', { a: 1 });
    const o = JSON.parse(lines[0] ?? '{}') as Record<string, unknown>;
    expect(o).toMatchObject({ level: 'info', service: 't', msg: 'hello', a: 1 });
    expect(typeof o['time']).toBe('string');
  });

  it('respects the level threshold', () => {
    const { lines, log } = capture();
    log.debug('no');
    expect(lines).toHaveLength(0);
  });

  it('redacts exam, practice and payment bodies and secrets, including nested', () => {
    const { lines, log } = capture();
    log.info('req', { body: { answers: [1] }, nested: { trxId: 'X1', password: 'p', ok: 'yes' } });
    const text = lines[0] ?? '';
    expect(text).not.toContain('X1');
    expect(text).not.toContain('"p"');
    expect(text).toContain('[Redacted]');
    expect(text).toContain('yes');
  });

  it('redacts one-time links, OAuth artefacts and emails (P1-S2)', () => {
    const { lines, log } = capture();
    log.info('auth', {
      url: 'https://x/reset?token=SECRETTOK',
      code: 'SECRETCODE',
      idToken: 'SECRETID',
      email: 'a@b.c',
      ok: 'fine',
    });
    const text = lines[0] ?? '';
    for (const secret of ['SECRETTOK', 'SECRETCODE', 'SECRETID', 'a@b.c'])
      expect(text).not.toContain(secret);
    expect(text).toContain('fine');
  });

  it('child loggers keep base fields', () => {
    const { lines, log } = capture();
    log.child({ requestId: 'r1' }).info('x');
    expect(lines[0]).toContain('r1');
  });
});
