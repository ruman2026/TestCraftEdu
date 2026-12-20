import { createLogger, type Logger } from '@hsc/runtime';

let cached: Logger | undefined;

export function getLogger(): Logger {
  cached ??= createLogger({
    service: 'web',
    level: (process.env['LOG_LEVEL'] as 'debug' | 'info' | 'warn' | 'error' | undefined) ?? 'info',
  });
  return cached;
}
