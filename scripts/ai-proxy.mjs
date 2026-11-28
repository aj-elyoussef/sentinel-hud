#!/usr/bin/env node
/**
 * SENTINEL AI proxy — keeps the Anthropic API key on the server.
 *
 *   ANTHROPIC_API_KEY=sk-ant-... npm run proxy
 *   # then in .env.local:  VITE_AI_PROXY_URL=http://localhost:8787/v1/messages
 *
 * Zero dependencies (Node 20+ global fetch). Only forwards POST /v1/messages,
 * caps max_tokens and payload size, and disables streaming, so the endpoint is
 * hard to repurpose as a general-purpose relay. Bind it to localhost or put it
 * behind your own auth before exposing it anywhere public.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';

// Minimal .env.local loader so `npm run proxy` works without extra packages.
for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = Number(process.env.PROXY_PORT ?? 8787);
const KEY = process.env.ANTHROPIC_API_KEY;
const ORIGIN = process.env.PROXY_ALLOW_ORIGIN ?? '*';
const MAX_TOKENS = 96;

if (!KEY) {
  console.error('[sentinel-proxy] ANTHROPIC_API_KEY is not set — refusing to start.');
  process.exit(1);
}

const cors = {
  'access-control-allow-origin': ORIGIN,
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
  if (req.method !== 'POST' || req.url !== '/v1/messages') {
    return res.writeHead(404, cors).end('NOT_FOUND');
  }
  try {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 32_000) return res.writeHead(413, cors).end('PAYLOAD_TOO_LARGE');
    }
    const body = JSON.parse(raw);
    body.max_tokens = Math.min(Number(body.max_tokens) || MAX_TOKENS, MAX_TOKENS);
    body.stream = false;

    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    });
    const text = await upstream.text();
    res.writeHead(upstream.status, { ...cors, 'content-type': 'application/json' }).end(text);
  } catch (err) {
    console.error('[sentinel-proxy]', err);
    res.writeHead(502, cors).end(JSON.stringify({ error: 'PROXY_FAULT' }));
  }
}).listen(PORT, () => {
  console.log(`[sentinel-proxy] listening on http://localhost:${PORT}/v1/messages`);
});
