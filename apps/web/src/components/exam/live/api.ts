import {
  attemptResponseSchema,
  saveResultSchema,
  submitResultSchema,
  type AttemptStateDTO,
  type SaveEntry,
  type SaveResultDTO,
  type SubmitResultDTO,
} from '@/dto/exam/attempt';

// Network calls of the live runner. Only the attempt DTO schemas are imported (never a post-submission schema: lint-enforced).
// A result is one of: ok data, `net` (offline / server down: keep queueing), or a definite http failure with its code.

export type ApiResult<T> =
  { kind: 'ok'; data: T } | { kind: 'net' } | { kind: 'http'; status: number; code: string | null };

async function call<T>(
  path: string,
  init: RequestInit,
  parse: (j: unknown) => T,
  device: string,
): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-device-id': device },
    });
  } catch {
    return { kind: 'net' };
  }
  if (res.status >= 500 || res.status === 429) return { kind: 'net' };
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const code =
      json && typeof json === 'object' && 'code' in json && typeof json.code === 'string'
        ? json.code
        : null;
    return { kind: 'http', status: res.status, code };
  }
  try {
    return { kind: 'ok', data: parse(json) };
  } catch {
    return { kind: 'net' };
  }
}

export function getAttempt(attemptId: string, device: string) {
  return call(
    `/api/attempts/${attemptId}`,
    { method: 'GET', cache: 'no-store' },
    (j) => attemptResponseSchema.parse(j),
    device,
  );
}

export function claim(attemptId: string, device: string) {
  return call(
    `/api/attempts/${attemptId}/claim-device`,
    { method: 'POST', body: JSON.stringify({ deviceId: device }) },
    (j) => attemptResponseSchema.parse(j),
    device,
  );
}

export function saveBatch(
  attemptId: string,
  device: string,
  leaseEpoch: number,
  entries: SaveEntry[],
): Promise<ApiResult<SaveResultDTO>> {
  return call(
    `/api/attempts/${attemptId}/answers`,
    { method: 'POST', body: JSON.stringify({ deviceId: device, leaseEpoch, entries }) },
    (j) => saveResultSchema.parse(j),
    device,
  );
}

export function submit(
  attemptId: string,
  device: string,
  leaseEpoch: number,
  idempotencyKey: string,
  reason: 'USER' | 'TIMER',
  entries: SaveEntry[],
): Promise<ApiResult<SubmitResultDTO>> {
  return call(
    `/api/attempts/${attemptId}/submit`,
    {
      method: 'POST',
      body: JSON.stringify({ deviceId: device, leaseEpoch, idempotencyKey, reason, entries }),
    },
    (j) => submitResultSchema.parse(j),
    device,
  );
}

export type { AttemptStateDTO };
