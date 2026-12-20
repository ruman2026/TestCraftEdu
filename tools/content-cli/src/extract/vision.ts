import { CliError } from '../lib/batch';
import { chatCompletion, type Provider, type RetryOptions } from '../lib/solver';

/** The single seam to any vision model. Tests use a fake; no network, no keys. */
export interface VisionExtractor {
  /** Recorded in the cache and the review report: `<provider>:<model>`. */
  readonly label: string;
  /** Returns the model's raw text reply for one page image. Throws on failure (after retries). */
  extractPage(req: {
    system: string;
    text: string;
    image: { data: Buffer; mime: 'image/jpeg' | 'image/png' };
  }): Promise<string>;
}

export class OpenAiCompatVision implements VisionExtractor {
  readonly label: string;
  constructor(
    private readonly cfg: { baseUrl: string; apiKey: string; model: string },
    private readonly retry: RetryOptions = {},
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    this.label = `openai-compat:${cfg.model}`;
  }
  extractPage(req: Parameters<VisionExtractor['extractPage']>[0]): Promise<string> {
    const url = `data:${req.image.mime};base64,${req.image.data.toString('base64')}`;
    return chatCompletion(
      this.cfg,
      [
        { role: 'system', content: req.system },
        {
          role: 'user',
          content: [
            { type: 'text', text: req.text },
            { type: 'image_url', image_url: { url } },
          ],
        },
      ],
      this.retry,
      this.fetchFn,
    );
  }
}

/** Optional adapter behind `--provider anthropic` (ANTHROPIC_API_KEY). The SDK is loaded only when used. */
export class AnthropicVision implements VisionExtractor {
  readonly label: string;
  constructor(private readonly cfg: { apiKey: string; model: string }) {
    this.label = `anthropic:${cfg.model}`;
  }
  async extractPage(req: Parameters<VisionExtractor['extractPage']>[0]): Promise<string> {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: this.cfg.apiKey, maxRetries: 5 });
    const msg = await client.messages.create({
      model: this.cfg.model,
      max_tokens: 8192,
      system: req.system,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: req.image.mime,
                data: req.image.data.toString('base64'),
              },
            },
            { type: 'text', text: req.text },
          ],
        },
      ],
    });
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    if (!text.trim()) throw new CliError('AI reply had no text');
    return text;
  }
}

/** `AI_VISION_*` first, then the text-model `AI_*` settings. */
export function visionFromEnv(
  provider: Provider,
  env: Record<string, string | undefined>,
  retry: RetryOptions = {},
): VisionExtractor {
  const model = env['AI_VISION_MODEL'] ?? env['AI_MODEL'];
  if (!model) throw new CliError('AI_VISION_MODEL (or AI_MODEL) is not set');
  if (provider === 'anthropic') {
    const apiKey = env['ANTHROPIC_API_KEY'];
    if (!apiKey) throw new CliError('ANTHROPIC_API_KEY is not set');
    return new AnthropicVision({ apiKey, model });
  }
  if (provider !== 'openai-compat')
    throw new CliError(`unknown provider "${String(provider)}" (openai-compat | anthropic)`);
  const baseUrl = env['AI_VISION_BASE_URL'] ?? env['AI_BASE_URL'];
  const apiKey = env['AI_VISION_API_KEY'] ?? env['AI_API_KEY'];
  if (!baseUrl) throw new CliError('AI_VISION_BASE_URL (or AI_BASE_URL) is not set');
  if (!apiKey) throw new CliError('AI_VISION_API_KEY (or AI_API_KEY) is not set');
  return new OpenAiCompatVision({ baseUrl, apiKey, model }, retry);
}
