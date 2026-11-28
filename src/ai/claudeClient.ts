import { ENV } from '../config/env';
import { HUD } from '../config/hud';
import { HudError } from '../core/errors';
import { TACTICAL_SYSTEM_PROMPT } from './systemPrompt';

const API_URL = 'https://api.anthropic.com/v1/messages';

const HTTP_CODES: Record<number, string> = {
  400: 'AI_BAD_REQUEST',
  401: 'AI_AUTH_FAIL',
  403: 'AI_FORBIDDEN',
  404: 'AI_MODEL_NOT_FOUND',
  429: 'AI_RATE_LIMIT',
  500: 'AI_UPSTREAM_FAULT',
  529: 'AI_OVERLOADED',
};

interface MessagesResponse {
  content?: Array<{ type: string; text?: string }>;
}

/**
 * Minimal Messages API client — plain `fetch`, no SDK, keeps the bundle small.
 *
 * Direct mode calls api.anthropic.com from the browser using the
 * `anthropic-dangerous-direct-browser-access` CORS opt-in (local dev only —
 * the key is visible to anyone with the bundle). Proxy mode posts the same
 * body to VITE_AI_PROXY_URL and lets the server add the key.
 */
export async function queryClaude(prompt: string, telemetry: string, signal?: AbortSignal): Promise<string> {
  const viaProxy = Boolean(ENV.proxyUrl);
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (!viaProxy) {
    headers['x-api-key'] = ENV.apiKey;
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
  }

  const body = {
    model: ENV.model,
    max_tokens: HUD.aiMaxTokens,
    system: TACTICAL_SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: `<telemetry>\n${telemetry}\n</telemetry>\nOperator: ${prompt}`,
      },
    ],
  };

  let res: Response;
  try {
    res = await fetch(viaProxy ? ENV.proxyUrl : API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new HudError('AI_TIMEOUT');
    }
    throw new HudError(viaProxy ? 'AI_PROXY_UNREACHABLE' : 'AI_NET_FAIL');
  }

  if (!res.ok) throw new HudError(HTTP_CODES[res.status] ?? `AI_HTTP_${res.status}`);

  const data = (await res.json()) as MessagesResponse;
  const text = (data.content ?? [])
    .filter((b) => b.type === 'text' && b.text)
    .map((b) => b.text)
    .join(' ')
    .trim();
  if (!text) throw new HudError('AI_EMPTY_REPLY');
  return text;
}
