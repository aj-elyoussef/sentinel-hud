import { ENV, aiConfigured } from '../config/env';
import { HUD } from '../config/hud';
import { bus } from '../core/TelemetryBus';
import { errorCode } from '../core/errors';
import type { HudMode } from '../types/telemetry';
import { queryClaude } from './claudeClient';
import { enforceBrevity } from './brevity';
import { buildTelemetryContext } from './context';
import { offlineRespond } from './offlineResponder';

export { enforceBrevity };

export interface AssistantReply {
  query: string;
  text: string;
  source: 'CLAUDE' | 'OFFLINE';
  latencyMs: number;
  /** True when Claude was requested but the offline responder had to answer. */
  degraded: boolean;
  at: number;
}

export function initAiStatus(mode: HudMode): void {
  if (mode === 'DEMO') bus.setStatus('AI', 'SIM', 'AI_DEMO // OFFLINE_RESPONDER');
  else if (!aiConfigured()) bus.setStatus('AI', 'OFFLINE', 'AI_NO_KEY // OFFLINE_RESPONDER');
  else bus.setStatus('AI', 'ONLINE', `AI_READY // ${ENV.model.toUpperCase()}`);
}

/** Routes a query to Claude (LIVE + configured) or the offline responder, with graceful fallback. */
export async function askAssistant(query: string, mode: HudMode): Promise<AssistantReply> {
  const snap = bus.snapshot();
  const status = bus.getStatus();
  const t0 = performance.now();
  const useClaude = mode === 'LIVE' && aiConfigured();

  let text: string;
  let source: AssistantReply['source'] = 'OFFLINE';
  let degraded = false;

  if (useClaude) {
    try {
      const raw = await queryClaude(query, buildTelemetryContext(snap, status), AbortSignal.timeout(HUD.aiTimeoutMs));
      text = enforceBrevity(raw);
      source = 'CLAUDE';
      bus.setStatus('AI', 'ONLINE', `AI_LINK // ${ENV.model.toUpperCase()}`);
    } catch (err) {
      const code = errorCode(err, 'AI_FAULT');
      bus.setStatus('AI', 'OFFLINE', `${code} // OFFLINE_RESPONDER`);
      text = enforceBrevity(await offlineRespond(query, snap, status));
      degraded = true;
    }
  } else {
    text = enforceBrevity(await offlineRespond(query, snap, status));
  }

  const latencyMs = performance.now() - t0;
  bus.t.aiMs = latencyMs;
  return { query, text, source, latencyMs, degraded, at: Date.now() };
}
