// The chart reader: one picture in, the values out. Server side only, because it needs an API key.
// One model call: the image and the fixed instructions, nothing else. Nothing is logged or stored.
import Anthropic from '@anthropic-ai/sdk';
import { RUNTIME_PROMPT, MODEL_ID, EFFORT } from '../shared/runtime-prompt.js';

// code: 'timeout' (no answer in time), 'spend_limit' (the API account's limit is reached) or 'failed'.
export class ChartReadError extends Error {
  constructor(code, cause) {
    super(`The chart could not be read: ${code}`, { cause });
    this.name = 'ChartReadError';
    this.code = code;
  }
}

function isSpendLimit(err) {
  return err instanceof Anthropic.APIError && err.status === 429
    && (err.error?.error?.details?.error_code === 'enforced_spend_limit_reached' || err.errorCode === 'enforced_spend_limit_reached');
}

function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

// image: base64 without a data: prefix. client: an Anthropic client of your own, in place of apiKey.
// With neither, the SDK reads ANTHROPIC_API_KEY from the environment.
export async function readChart({ image, mediaType = 'image/jpeg', apiKey, client, timeoutMs = 90_000 }) {
  const started = Date.now();
  let message;
  try {
    const anthropic = client || new Anthropic({ ...(apiKey ? { apiKey } : {}), maxRetries: 0, timeout: timeoutMs });
    message = await anthropic.messages
      .stream({
        model: MODEL_ID,
        max_tokens: 16000,
        output_config: { effort: EFFORT },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
              { type: 'text', text: RUNTIME_PROMPT },
            ],
          },
        ],
      })
      .finalMessage();
  } catch (err) {
    if (isSpendLimit(err)) throw new ChartReadError('spend_limit', err);
    if (err instanceof Anthropic.APIConnectionTimeoutError) throw new ChartReadError('timeout', err);
    throw new ChartReadError('failed', err);
  }
  if (message.stop_reason !== 'end_turn') throw new ChartReadError('failed');
  const text = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const reading = extractJson(text);
  if (!reading || typeof reading !== 'object') throw new ChartReadError('failed');
  return { model: message.model, effort: EFFORT, seconds: (Date.now() - started) / 1000, reading };
}
