/** Typed, defaulted access to Vite environment variables. */
export const ENV = {
  apiKey: (import.meta.env.VITE_ANTHROPIC_API_KEY ?? '').trim(),
  model: (import.meta.env.VITE_ANTHROPIC_MODEL ?? '').trim() || 'claude-haiku-4-5',
  proxyUrl: (import.meta.env.VITE_AI_PROXY_URL ?? '').trim(),
  defaultDemo: import.meta.env.VITE_DEMO_MODE === 'true',
} as const;

/** True when the client can reach Claude, either directly or via the proxy. */
export const aiConfigured = (): boolean => Boolean(ENV.apiKey || ENV.proxyUrl);
