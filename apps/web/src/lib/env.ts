import { baseEnvSchema, parseEnv, type BaseEnv } from '@hsc/runtime';

let cached: BaseEnv | undefined;

/** Validated server env, parsed once per process. */
export function getEnv(): BaseEnv {
  cached ??= parseEnv(baseEnvSchema, process.env);
  return cached;
}
