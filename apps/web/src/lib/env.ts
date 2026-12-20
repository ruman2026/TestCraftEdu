import { parseEnv, webEnvSchema, type WebEnv } from '@hsc/runtime';

let cached: WebEnv | undefined;

/** Validated server env, parsed once per process. */
export function getEnv(): WebEnv {
  cached ??= parseEnv(webEnvSchema, process.env);
  return cached;
}
