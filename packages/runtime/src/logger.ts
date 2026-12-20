/**
 * Structured JSON logger: one JSON object per line to stdout, never files (PRD M.7).
 * Redacts sensitive keys so exam, practice-check and payment bodies are never logged (CLAUDE.md).
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const REDACT_KEYS = new Set([
  'password',
  'token',
  'secret',
  'authorization',
  'cookie',
  'set-cookie',
  'apikey',
  'body',
  'answers',
  'answer',
  'selectedoptionid',
  'optionkey',
  'trxid',
  'senderphone',
  'databaseurl',
  'connectionstring',
  // Auth (P1-S2): one-time links and OAuth artefacts must never reach logs.
  'url',
  'link',
  'code',
  'idtoken',
  'accesstoken',
  'refreshtoken',
  'newpassword',
  'currentpassword',
  'email',
  'to',
]);

export function redact(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (depth > 4) return '[Truncated]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = REDACT_KEYS.has(k.toLowerCase()) ? '[Redacted]' : redact(v, depth + 1);
  }
  return out;
}

export interface Logger {
  debug(msg: string, fields?: Record<string, unknown>): void;
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, fields?: Record<string, unknown>): void;
  child(fields: Record<string, unknown>): Logger;
}

export function errorFields(err: unknown): Record<string, unknown> {
  if (err instanceof Error) return { errName: err.name, errMessage: err.message };
  return { errMessage: String(err) };
}

export function createLogger(
  opts: { level?: LogLevel; service: string; write?: (line: string) => void },
  base: Record<string, unknown> = {},
): Logger {
  const min = ORDER[opts.level ?? 'info'];
  const write = opts.write ?? ((line: string) => process.stdout.write(line + '\n'));
  const emit = (level: LogLevel, msg: string, fields?: Record<string, unknown>) => {
    if (ORDER[level] < min) return;
    write(
      JSON.stringify({
        level,
        time: new Date().toISOString(),
        service: opts.service,
        msg,
        ...(redact({ ...base, ...fields }) as Record<string, unknown>),
      }),
    );
  };
  return {
    debug: (m, f) => emit('debug', m, f),
    info: (m, f) => emit('info', m, f),
    warn: (m, f) => emit('warn', m, f),
    error: (m, f) => emit('error', m, f),
    child: (f) => createLogger(opts, { ...base, ...f }),
  };
}
