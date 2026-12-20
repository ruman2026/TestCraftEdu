import { CliError } from './batch';

/** The single seam to any AI provider (PRD F, P1-S7). Tests use a fake; no network, no keys. */
export interface Solver {
  /** Recorded on every record: `<provider>:<model>`. */
  readonly label: string;
  /** Returns the model's raw text reply. Throws on failure (after retries). */
  complete(req: { system: string; user: string }): Promise<string>;
}

export type Sleep = (ms: number) => Promise<void>;
export const realSleep: Sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: Sleep;
}

const TRANSIENT = new Set([429, 500, 502, 503, 504]);

/** Seconds or HTTP-date → ms; null when absent/unparseable. */
function retryAfterMs(h: string | null): number | null {
  if (!h) return null;
  const s = Number(h);
  if (Number.isFinite(s)) return Math.max(0, s * 1000);
  const t = Date.parse(h);
  return Number.isNaN(t) ? null : Math.max(0, t - Date.now());
}

export interface ChatConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

/**
 * One OpenAI-compatible chat completion with retry/backoff on 429 / transient 5xx / network errors.
 * Shared by the text `Solver` and the vision extractor so both pace identically. `messages` may carry
 * multimodal content parts. Errors never echo bodies or keys.
 */
export async function chatCompletion(
  cfg: ChatConfig,
  messages: unknown[],
  retry: RetryOptions = {},
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const { maxRetries = 5, baseDelayMs = 1000, maxDelayMs = 30_000, sleep = realSleep } = retry;
  const url = `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const body = JSON.stringify({ model: cfg.model, temperature: 0, messages });
  for (let attempt = 0; ; attempt++) {
    let res: Response | null = null;
    try {
      res = await fetchFn(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
        body,
      });
    } catch {
      // network error: treated as transient
    }
    if (res?.ok) {
      const json = (await res.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
      const text = json.choices?.[0]?.message?.content;
      if (typeof text !== 'string' || !text.trim()) throw new CliError('AI reply had no text');
      return text;
    }
    const transient = res === null || TRANSIENT.has(res.status);
    if (!transient || attempt >= maxRetries)
      throw new CliError(
        `AI request failed${res ? ` with HTTP ${res.status}` : ' (network error)'}`,
      );
    const wait =
      retryAfterMs(res?.headers.get('retry-after') ?? null) ?? baseDelayMs * 2 ** attempt;
    await sleep(Math.min(wait, maxDelayMs));
  }
}

/** OpenAI-compatible chat completions over Node's built-in fetch. Works with Gemini's OpenAI endpoint, NVIDIA NIM, OpenRouter, DeepSeek, OpenAI. */
export class OpenAiCompatSolver implements Solver {
  readonly label: string;
  constructor(
    private readonly cfg: ChatConfig,
    private readonly retry: RetryOptions = {},
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    this.label = `openai-compat:${cfg.model}`;
  }

  complete(req: { system: string; user: string }): Promise<string> {
    return chatCompletion(
      this.cfg,
      [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
      this.retry,
      this.fetchFn,
    );
  }
}

/** Optional adapter behind `--provider anthropic` (ANTHROPIC_API_KEY). The SDK is loaded only when used. */
export class AnthropicSolver implements Solver {
  readonly label: string;
  constructor(private readonly cfg: { apiKey: string; model: string }) {
    this.label = `anthropic:${cfg.model}`;
  }
  async complete(req: { system: string; user: string }): Promise<string> {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: this.cfg.apiKey, maxRetries: 5 });
    const msg = await client.messages.create({
      model: this.cfg.model,
      max_tokens: 4096,
      system: req.system,
      messages: [{ role: 'user', content: req.user }],
    });
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    if (!text.trim()) throw new CliError('AI reply had no text');
    return text;
  }
}

export type Provider = 'openai-compat' | 'anthropic';

/** Primary uses AI_*; the `--double` cross-check uses AI_DOUBLE_* (falls back to ANTHROPIC_API_KEY for anthropic). */
export function solverFromEnv(
  role: 'primary' | 'double',
  provider: Provider,
  env: Record<string, string | undefined>,
  retry: RetryOptions = {},
): Solver {
  const p = role === 'primary' ? 'AI' : 'AI_DOUBLE';
  const model = env[`${p}_MODEL`];
  if (!model) throw new CliError(`${p}_MODEL is not set`);
  if (provider === 'anthropic') {
    const apiKey = env['ANTHROPIC_API_KEY'];
    if (!apiKey) throw new CliError('ANTHROPIC_API_KEY is not set');
    return new AnthropicSolver({ apiKey, model });
  }
  if (provider !== 'openai-compat')
    throw new CliError(`unknown provider "${String(provider)}" (openai-compat | anthropic)`);
  const baseUrl = env[`${p}_BASE_URL`];
  const apiKey = env[`${p}_API_KEY`];
  if (!baseUrl) throw new CliError(`${p}_BASE_URL is not set`);
  if (!apiKey) throw new CliError(`${p}_API_KEY is not set`);
  return new OpenAiCompatSolver({ baseUrl, apiKey, model }, retry);
}

/** Runs `fn` over items with bounded concurrency; each worker waits `delayMs` after every item (free-tier pacing). */
export async function runPool<T>(
  items: readonly T[],
  o: { concurrency?: number; delayMs?: number; sleep?: Sleep },
  fn: (item: T, index: number) => Promise<void>,
): Promise<void> {
  const n = Math.max(1, Math.floor(o.concurrency ?? 1));
  const sleep = o.sleep ?? realSleep;
  let next = 0;
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      await fn(items[i] as T, i);
      if (o.delayMs && next < items.length) await sleep(o.delayMs);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

/** First JSON object in a model reply (tolerates ```json fences and chatter). */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const src = fenced?.[1] ?? text;
  const start = src.indexOf('{');
  const end = src.lastIndexOf('}');
  if (start < 0 || end <= start) throw new CliError('AI reply had no JSON object');
  try {
    return JSON.parse(src.slice(start, end + 1));
  } catch {
    throw new CliError('AI reply was not valid JSON');
  }
}
