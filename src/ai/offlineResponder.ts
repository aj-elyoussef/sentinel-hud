import { HUD } from '../config/hud';
import { cardinal } from '../lib/math';
import type { StatusMap, Telemetry } from '../types/telemetry';
import { fmtCoord, fmtHeading, rankedTargets, trackTag } from './tactical';

type Intent = {
  match: RegExp;
  reply: (t: Telemetry, s: StatusMap) => string;
};

const contacts = (t: Telemetry): string => {
  const r = rankedTargets(t);
  if (!r.length) return 'NO CONTACTS // SECTOR CLEAR';
  const [first, second] = r;
  const lead = `${first.track.cls.toUpperCase()} ${first.clock} O'CLOCK${first.track.id === t.lockId ? ' LOCKED' : ''}`;
  const tail = second ? ` // ${second.track.cls.toUpperCase()} ${second.clock} O'CLOCK` : '';
  return `${r.length} CONTACT${r.length > 1 ? 'S' : ''} // ${lead}${tail}`;
};

const INTENTS: Intent[] = [
  {
    match: /\b(lock|locked|target(ed)?|track(ing)?)\b/,
    reply: (t) => {
      const lock = t.tracks.find((tr) => tr.id === t.lockId);
      if (!lock) return 'NO LOCK // CENTRE TARGET IN RETICLE';
      return `LOCK ${trackTag(lock)} // ${lock.cls.toUpperCase()} ${Math.round(lock.score * 100)}% CONFIDENCE`;
    },
  },
  {
    match: /\b(ahead|contact|contacts|threat|see|front|scan|sector|people|person|car|vehicle|objects?)\b/,
    reply: contacts,
  },
  {
    match: /\b(heading|direction|bearing|compass|north|facing)\b/,
    reply: (t) => `HEADING ${fmtHeading(t.heading)} ${cardinal(t.heading)} // SOURCE ${t.headingSource}`,
  },
  {
    match: /\b(where|position|location|coord|coordinates|gps|grid)\b/,
    reply: (t) =>
      t.lat == null
        ? 'POSITION NO DATA // GPS NO FIX'
        : `${fmtCoord(t.lat, 'N', 'S')} ${fmtCoord(t.lon, 'E', 'W')} // ±${t.accuracyM ?? '?'} M`,
  },
  {
    match: /\b(speed|moving|velocity|fast)\b/,
    reply: (t) => (t.speedMs == null ? 'SPEED NO DATA' : `GROUND SPEED ${t.speedMs.toFixed(1)} M/S`),
  },
  {
    match: /\b(battery|power|charge|juice)\b/,
    reply: (t) =>
      t.batteryPct == null
        ? 'BATTERY NO DATA // API UNAVAILABLE'
        : `BATTERY ${t.batteryPct}%${t.charging ? ' // CHARGING' : t.batteryPct < HUD.lowBatteryPct ? ' // LOW' : ''}`,
  },
  {
    match: /\b(pitch|roll|attitude|level|horizon|tilt)\b/,
    reply: (t) => `PITCH ${t.pitch.toFixed(1)}° // ROLL ${Math.abs(t.roll).toFixed(1)}° ${t.roll >= 0 ? 'RIGHT' : 'LEFT'}`,
  },
  {
    match: /\b(status|systems?|sitrep|report|health|diag)\b/,
    reply: (t, s) => {
      const bad = Object.entries(s).filter(([, v]) => v.state === 'OFFLINE').map(([k]) => k);
      const sim = Object.entries(s).filter(([, v]) => v.state === 'SIM').length;
      const head = bad.length ? `${bad.slice(0, 3).join(' ')} OFFLINE` : 'CORE SYSTEMS NOMINAL';
      return `${head} // ${sim} SIMULATED // ${Math.round(t.fps)} FPS`;
    },
  },
  {
    match: /\b(time|clock|utc)\b/,
    reply: () => `TIME ${new Date().toISOString().slice(11, 19)} UTC`,
  },
  {
    match: /\b(help|commands|options)\b/,
    reply: () => 'ASK: CONTACTS // HEADING // POSITION // BATTERY // STATUS // LOCK',
  },
  {
    match: /\b(hello|hi|hey|test|check)\b/,
    reply: () => 'SENTINEL ONLINE // AWAITING TASKING',
  },
];

/**
 * Deterministic, telemetry-grounded responder used in Demo / Offline Mode,
 * when no API key is configured, and as an automatic fallback when the API
 * fails. Adds a small randomised latency so the HUD's AI latency readout and
 * "PROCESSING" state behave like a real round trip.
 */
export async function offlineRespond(prompt: string, t: Telemetry, s: StatusMap): Promise<string> {
  const q = prompt.toLowerCase();
  const intent = INTENTS.find((i) => i.match.test(q));
  await new Promise((r) => setTimeout(r, 140 + Math.random() * 260));
  return intent ? intent.reply(t, s) : 'QUERY LOGGED // NO OFFLINE MATCH // TRY "HELP"';
}
