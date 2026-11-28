# SENTINEL — AI Tactical HUD

> A lightweight, browser-native heads-up display: 60 fps vector avionics on HTML5 Canvas, on-device object detection with TensorFlow.js, and a hands-free Claude assistant that answers in fifteen words or fewer.

![React](https://img.shields.io/badge/React-18-00F0FF?logo=react&logoColor=00F0FF&labelColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-00F0FF?logo=typescript&logoColor=00F0FF&labelColor=000)
![Vite](https://img.shields.io/badge/Vite-6-00F0FF?logo=vite&logoColor=00F0FF&labelColor=000)
![TensorFlow.js](https://img.shields.io/badge/TF.js-COCO--SSD-FFB000?logo=tensorflow&logoColor=FFB000&labelColor=000)
![Claude](https://img.shields.io/badge/Claude-Haiku%20%7C%20Sonnet-FFB000?labelColor=000)
![License](https://img.shields.io/badge/License-MIT-00F0FF?labelColor=000)

![SENTINEL HUD in Demo Mode (desktop)](docs/hud-demo-desktop.png)

<p align="center">
  <img src="docs/hud-demo-mobile.png" alt="SENTINEL HUD on a phone-sized portrait viewport" width="260" />
  &nbsp;&nbsp;
  <img src="docs/hud-live-fallback.png" alt="LIVE mode with every sensor unavailable, showing amber fallback status codes" width="420" />
</p>
<p align="center"><sub>Left: portrait phone layout. Right: LIVE mode on a machine with no sensors, camera or API key. Every subsystem falls back to simulation and reports why.</sub></p>

---

## Contents

- [Why this exists](#why-this-exists)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [Feature breakdown](#feature-breakdown)
- [HUD status codes](#hud-status-codes)
- [Controls](#controls)
- [Configuration](#configuration)
- [Hardware compatibility](#hardware-compatibility)
- [Performance budget](#performance-budget)
- [Project structure](#project-structure)
- [Deploying the demo](#deploying-the-demo)
- [Roadmap](#roadmap)
- [License](#license)

## Why this exists

Most "HUD" demos are dashboards with a dark theme. SENTINEL is built the way a real optical HUD has to be:

- **Light is the only ink.** The background is pure `#000000`. Additive displays (optical waveguides, birdbath glasses, OLED reflected in a windshield) emit nothing for black, so the UI floats over the real world. Every symbol is thin, high-contrast **cyan `#00F0FF`**. **Amber `#FFB000`** is reserved for alerts, locks and degraded sensors.
- **The centre is sacred.** The boresight stays clear. Targets use corner brackets only, and their labels are pushed out of a central clear zone and away from each other.
- **Nothing fails silently.** Every sensor, the camera, the model, the microphone and the AI link degrade on their own, and each one shows a terse status code (`GYRO_OFFLINE // SIM_ACTIVE`) instead of a blank screen.
- **Anyone can run it.** Demo / Offline Mode simulates attitude, heading, GNSS, battery, targets and AI replies. You don't need an API key, a webcam or a phone.

## Quick start

```bash
git clone https://github.com/aj-elyoussef/sentinel-hud.git
cd sentinel-hud
npm install
npm run dev            # → http://localhost:5173
```

Click **[ DEMO // OFFLINE MODE ]**, move the mouse to fly the attitude, and press `/` to ask *"what's ahead?"*.

To skip the boot screen, open `http://localhost:5173/?autostart=demo`.

### With Claude

```bash
cp .env.example .env.local
# set VITE_ANTHROPIC_API_KEY=sk-ant-...
npm run dev
```

Choose **[ ENGAGE LIVE SENSORS ]**, hold **SPACE** and speak, or press `/` and type.

### On a phone or smart glasses (same Wi-Fi)

Camera, motion sensors, geolocation and the microphone only work in a **secure context**. `localhost` counts as secure, but your LAN IP does not, so use the HTTPS dev mode:

```bash
npm run dev:lan        # → https://<your-ip>:5173 (self-signed cert: accept the warning once)
```

## Architecture

```mermaid
flowchart LR
  subgraph Inputs["Hardware & browser APIs"]
    IMU["DeviceOrientation<br/>(gyro + accel + mag)"]
    GEO["Geolocation<br/>(GNSS fix + course)"]
    BAT["Battery Status"]
    CAM["getUserMedia<br/>rear camera"]
    MIC["Web Speech<br/>recognition"]
  end

  subgraph Sim["Simulation fallbacks"]
    ASIM["AttitudeSimulator<br/>mouse · keys · sweep"]
    TSIM["SimTargetFeed<br/>Lissajous targets"]
    OFF["Offline responder<br/>intent → readout"]
  end

  subgraph Core["Core"]
    ENG["HudEngine<br/>lifecycle · generation guard"]
    BUS[("TelemetryBus<br/>mutable hot state<br/>+ versioned status")]
    HEAD{{"Heading arbiter<br/>MAG › GPS › REL › SIM"}}
  end

  subgraph Vision["Computer vision"]
    TF["TF.js + COCO-SSD<br/>lite_mobilenet_v2<br/>(lazy-loaded)"]
    TRK["IoU tracker<br/>stable IDs + smoothing"]
  end

  subgraph AI["Tactical assistant"]
    VC["VoiceCommander<br/>PTT · wake word"]
    CTX["Telemetry context<br/>bearings · clock positions"]
    CL["Claude Messages API<br/>direct or via proxy"]
    BREV["enforceBrevity<br/>≤ 15 words"]
  end

  subgraph UI["Render"]
    RAF["HudCanvas<br/>single rAF loop @ 60 fps"]
    L["Layers: targets → ladder →<br/>roll scale → reticle → compass"]
    DOM["React DOM @ 4 Hz<br/>corners · status · readout"]
  end

  IMU --> ENG
  GEO --> ENG
  BAT --> ENG
  ENG -- fail / timeout --> ASIM
  ASIM --> HEAD
  IMU --> HEAD
  GEO --> HEAD
  HEAD --> BUS
  ENG --> BUS
  CAM --> TF --> TRK
  ENG -- camera or model fails --> TSIM --> TRK
  TRK --> BUS
  MIC --> VC --> CTX
  BUS --> CTX --> CL --> BREV --> DOM
  CL -- error / no key --> OFF --> BREV
  BUS --> RAF --> L
  BUS --> DOM
```

### Design decisions

| Decision | Why |
| --- | --- |
| **One canvas, one `requestAnimationFrame` loop** | All vector symbology is drawn in a single fixed-order pass. React never re-renders per frame. |
| **Mutable `TelemetryBus.t` hot path + immutable status map** | Sensors write raw values with zero allocation. Low-frequency consumers use `useSyncExternalStore` (status) or 4 Hz polling (text readouts). |
| **Frame-rate-independent smoothing** (`1 − e^(−k·dt)`) | Attitude, heading (wrap-aware) and target boxes glide identically at 30, 60 or 120 Hz. |
| **Rotation-matrix attitude, not raw `beta`/`gamma`** | Raw Euler angles gimbal-lock when a phone or glasses are held upright. SENTINEL derives the rear camera's line-of-sight pitch, roll and heading from the full `Rz·Rx·Ry` matrix, compensating for screen rotation. See `src/sensors/attitudeMath.ts`. |
| **Heading arbitration with staleness** | The freshest highest-priority source wins: magnetometer, then GPS course over ground (> 1 m/s), then relative alpha, then simulated sweep. A source that goes quiet hands over automatically. |
| **Self-scheduling CV loop** | The next inference is queued only after the previous one resolves (~15 Hz cap). A slow GPU lowers the detection rate, never the render rate. An IoU tracker smooths detections to 60 fps. |
| **TF.js dynamic import** | ~1 MB of ML runtime is loaded only when LIVE mode actually gets a camera. Demo Mode and the first paint stay light. |
| **Two-layer brevity guarantee** | The system prompt demands ≤ 15 words. `enforceBrevity()` then strips markdown, keeps the first line and hard-truncates, so a verbose model can't flood the HUD. |
| **Generation counter in `HudEngine`** | Late camera prompts or model downloads that finish after a LIVE→DEMO switch are discarded rather than resurrecting a stale session. |

### Voice query sequence

```mermaid
sequenceDiagram
  autonumber
  participant Op as Operator
  participant VC as VoiceCommander
  participant AS as askAssistant()
  participant Bus as TelemetryBus
  participant C as Claude API
  participant HUD as AssistantReadout

  Op->>VC: hold SPACE — "what's ahead?"
  VC-->>HUD: interim transcript (LISTENING)
  VC->>AS: final command
  AS->>Bus: snapshot() + status
  AS->>C: system prompt + telemetry block + query (max_tokens 64, 8 s timeout)
  alt success
    C-->>AS: "2 CONTACTS // PERSON 12 O'CLOCK LOCKED"
  else error / timeout / no key
    AS->>AS: offline responder (same telemetry)
    AS->>Bus: AI status → AI_TIMEOUT // OFFLINE_RESPONDER
  end
  AS->>AS: enforceBrevity (≤ 15 words)
  AS-->>HUD: readout + source + latency
  HUD-->>Op: one line, auto-fades after 9 s (optional spoken readback)
```

## Feature breakdown

### 1 · Dynamic optical reticle & artificial horizon
- **Pitch ladder** every 5°, labelled every 10°. Positive rungs are solid and negative rungs dashed, with end-ticks pointing toward the horizon (standard HUD symbology). Rungs fade toward the window edge instead of being clipped hard.
- **Horizon line** with a centre gap, world-locked by rotating the ladder frame by −roll.
- **Bank scale** (±10/20/30/45/60°) with a sky pointer that turns **amber past 45°**, plus `BANK` annunciation.
- **Boresight reticle**: an open cross, a 1.6 px pip and a faint ring, deliberately minimal.
- **Compass tape** from `000°` to `359°` with ticks every 5°, labels every 15° and bold cardinals. The edges fade quadratically. A boxed digital heading sits above it, tagged with its source (`MAG` / `GPS` / `REL` / `SIM`).
- **Desktop simulator**: mouse Y controls pitch and mouse X controls roll. Arrow keys trim, `Q`/`E` yaw and `R` resets. When idle, the attitude sways gently and the heading sweeps at 6°/s.

### 2 · Real-time computer vision overlay
- **TensorFlow.js COCO-SSD** (`lite_mobilenet_v2`) runs entirely in the browser on the WebGL backend, with a CPU fallback. Frames never leave the device.
- **Corner-bracket boxes only.** Each target shows its class, confidence and a stable track ID (`T-07`).
- **Boresight lock:** the target nearest the reticle inside the lock radius turns amber with gently breathing brackets and a `LCK` tag.
- **Label placement solver:** labels try four slots (above, below, then stacked) and take the first one that clears the central zone, the screen edges, the PITCH/ROLL readouts and every label already placed.
- **Optical vs passthrough:** the camera feed always runs for detection. `V` toggles whether it is *visible* (passthrough for phones and desktops) or hidden (pure black for waveguides).
- Bounding boxes are mapped with the same math as CSS `object-fit: cover`, so they line up at any aspect ratio.

### 3 · Hands-free AI tactical assistant
- **Push-to-talk:** hold `SPACE` or the on-screen **HOLD MIC** button.
- **Wake word:** press `K`, then say *"Sentinel, what's ahead?"*, or say *"Sentinel"* on its own and give the command within 6 s.
- **Text fallback:** press `/` or `Enter`.
- **Grounded answers:** each query carries a compact telemetry block covering attitude, heading source, GNSS, battery and the ranked targets. Targets are listed with absolute bearing, **clock position** (computed from camera HFOV) and a size-based proximity proxy. The prompt forbids inventing data and asks the model to answer `NO DATA` when information is missing.
- **Models:** `claude-haiku-4-5` by default, for speed. Set `VITE_ANTHROPIC_MODEL` to a Sonnet alias (for example `claude-sonnet-4-6`) when you want more reasoning depth.
- **Demo / Offline Mode:** a deterministic intent responder covers contacts, lock, heading, position, speed, battery, attitude, status, time and help. It answers from the *same* live (or simulated) telemetry with realistic latency. It also takes over automatically on any API failure, and the readout is tagged `FALLBACK` in amber.
- **VOX:** `S` toggles spoken readback through the Speech Synthesis API.

### 4 · System telemetry corner readouts

| Corner | Readouts |
| --- | --- |
| Top-left | `FPS`, `CV` inference ms, `AI` round-trip ms (amber when degraded) |
| Top-right | `BATT` % / `CHG` (amber < 20 %), `MODE`, `TGT` count |
| Bottom-left | `LAT` / `LON`, accuracy, ground speed |
| Bottom-right | attitude source, heading source, `UTC` clock |

All corners respect `env(safe-area-inset-*)`, so notches and glasses frames don't clip them.

## HUD status codes

Only non-nominal subsystems appear, at the left edge. A healthy HUD shows none. Amber means unexpected degradation. Dim cyan means simulation the operator chose (Demo Mode).

| Subsystem | Example codes |
| --- | --- |
| `ORIENT` | `GYRO_OFFLINE // SIM_ACTIVE` · `GYRO_UNSUPPORTED // SIM_ACTIVE` · `DEMO_MODE // SIM_ACTIVE` |
| `COMPASS` | `MAG_UNCAL // REL_HEADING` · `MAG_OFFLINE // GPS_COURSE` · `MAG_OFFLINE // SIM_SWEEP` |
| `GPS` | `GPS_DENIED // SIM_COORDS` · `GPS_TIMEOUT // SIM_COORDS` · `GNSS_WEAK // LOW_ACCURACY` · `GPS_LOST // LAST_FIX` |
| `BATT` | `BATT_API_N/A` · `BATT_DENIED` |
| `CAM` | `CAM_DENIED // SIM_TARGETS` · `CAM_NOT_FOUND` · `CAM_BUSY` · `CAM_INSECURE_CTX` |
| `CV` | `CV_MODEL_LOADING` · `CV_MODEL_FAIL // SIM_TARGETS` · `CV_INFERENCE_FAULT // RETRYING` |
| `AI` | `AI_NO_KEY // OFFLINE_RESPONDER` · `AI_AUTH_FAIL` · `AI_RATE_LIMIT` · `AI_TIMEOUT` · `AI_OVERLOADED` · `AI_PROXY_UNREACHABLE` |
| `VOICE` | `MIC_UNSUPPORTED // TEXT_ONLY` · `MIC_DENIED // TEXT_ONLY` · `VOICE_NET_FAIL // TEXT_ONLY` |

## Controls

| Key / gesture | Action |
| --- | --- |
| **SPACE** (hold) · **HOLD MIC** button | Push-to-talk |
| `/` or `Enter` | Type a command |
| `K` | Wake word on/off (`"SENTINEL"`) |
| `S` | Spoken readback (VOX) |
| `D` | Toggle LIVE ⇄ DEMO |
| `V` | Camera passthrough ⇄ optical black |
| `M` | Horizontal mirror (windshield reflection) |
| `F` | Fullscreen |
| `H` | Help overlay |
| Mouse · Arrows · `Q`/`E` · `R` | Attitude / yaw simulator, reset |

URL flags: `?autostart=demo`, `?mirror=1`, `?feed=cam`.

## Configuration

All settings are optional. See [`.env.example`](.env.example).

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_ANTHROPIC_API_KEY` | – | Direct browser → API calls (local development only) |
| `VITE_ANTHROPIC_MODEL` | `claude-haiku-4-5` | Any current model alias |
| `VITE_AI_PROXY_URL` | – | Route requests through `scripts/ai-proxy.mjs` (or your own backend) |
| `VITE_DEMO_MODE` | `false` | Pre-select Demo Mode on the boot screen |

HUD optics, timing and thresholds (lock radius, ladder scale, smoothing rates, wake word, CV rate) all live in [`src/config/hud.ts`](src/config/hud.ts).

### 🔐 API key security

Vite inlines every `VITE_*` variable into the JavaScript bundle. The direct mode sends the `anthropic-dangerous-direct-browser-access` header, which is meant for **local prototyping only**. For anything you share or host:

```bash
# .env.local
ANTHROPIC_API_KEY=sk-ant-...                          # read by the proxy only, never bundled
VITE_AI_PROXY_URL=http://localhost:8787/v1/messages

npm run proxy   # terminal 1: zero-dependency Node proxy (caps tokens & payload size)
npm run dev     # terminal 2
```

The GitHub Pages workflow never injects a key, so the public demo always runs the offline responder.

## Hardware compatibility

| Target | How to run it | Notes |
| --- | --- | --- |
| **Optical waveguide / birdbath glasses** (USB-C "display" glasses, standalone AR glasses with a Chromium browser) | Open the app fullscreen (`F`). Keep **FEED: OPTIC** | Black pixels emit no light, so the UI reads as transparent. Use `?autostart=demo` for kiosk-style launch. Tethered display glasses mirror the host device, so sensors come from the phone or laptop driving them. |
| **Android XR / Android smart glasses & headsets** | Chrome on the device over HTTPS (`npm run dev:lan` or Pages) | `deviceorientationabsolute` provides true-north heading. The Battery API and Web Speech are available in Chromium. Wake word suits hands-free use. |
| **Automotive windshield reflection** | Phone flat on the dash, `M` (or `?mirror=1`), FEED: OPTIC, max brightness | Mirror mode flips the whole HUD horizontally so the reflection reads correctly. GPS course-over-ground drives the compass once you pass 1 m/s, which helps where the phone's magnetometer is disturbed by the car body. |
| **iPhone / iPad (Safari)** | HTTPS, then tap ENGAGE | Motion access requires the tap, and SENTINEL requests it as the first action of that gesture. Heading uses `webkitCompassHeading`. Safari has no Battery API (`BATT_API_N/A`). |
| **Android phone (Chrome)** | HTTPS, then tap ENGAGE | Full feature set: absolute orientation, camera, COCO-SSD on WebGL, speech, battery. |
| **Desktop (Chrome / Edge / Firefox / Safari)** | `npm run dev` | No IMU, so the simulator flies the attitude. Firefox has no `SpeechRecognition` (`MIC_UNSUPPORTED // TEXT_ONLY`), so text commands still work. |

> ⚠️ **Safety.** SENTINEL is a portfolio and research prototype. It is not a certified avionics or automotive system. Don't interact with it while driving, and don't rely on its detections, headings or positions for navigation or safety-critical decisions.

## Performance budget

| Item | Approach |
| --- | --- |
| Render | Single canvas, DPR capped at 2, `desynchronized` 2D context, no shadows or filters, ≈ 0 allocations per frame |
| React | DOM text readouts at 4 Hz; status updates are event-driven |
| CV | ≤ 15 Hz self-scheduled inference; boxes interpolated at display rate |
| Bundle | No UI library, no fonts, no SDK (plain `fetch`). TF.js is code-split and loaded on demand |
| Network | Claude replies capped at `max_tokens: 64` with an 8 s timeout. Haiku keeps round-trips low |

## Project structure

```text
sentinel-hud/
├── .github/workflows/ci.yml        # typecheck + build + GitHub Pages deploy
├── docs/                           # README screenshots
├── public/favicon.svg
├── scripts/ai-proxy.mjs            # optional key-holding proxy (Node 20+, zero deps)
├── src/
│   ├── ai/
│   │   ├── assistant.ts            # router: Claude ⇄ offline, status codes, latency
│   │   ├── brevity.ts              # hard ≤15-word guarantee
│   │   ├── claudeClient.ts         # Messages API via fetch (direct or proxy)
│   │   ├── context.ts              # telemetry → compact grounding block
│   │   ├── offlineResponder.ts     # Demo / fallback intent engine
│   │   ├── systemPrompt.ts         # strict tactical prompt
│   │   └── tactical.ts             # bearings, clock positions, formatters
│   ├── components/hud/
│   │   ├── layers/                 # pure canvas renderers
│   │   │   ├── common.ts  compass.ts  horizon.ts  reticle.ts  targets.ts
│   │   ├── AssistantReadout.tsx    # one-line readout + command line
│   │   ├── BootOverlay.tsx         # user-gesture gate for permissions
│   │   ├── ControlStrip.tsx        # key legend + touch controls
│   │   ├── HelpOverlay.tsx
│   │   ├── HudCanvas.tsx           # 60 fps compositor
│   │   ├── StatusCodes.tsx         # fault annunciator
│   │   └── TelemetryCorners.tsx    # FPS · battery · GPS · latency
│   ├── config/  env.ts  hud.ts     # env access + every HUD tuning constant
│   ├── core/    HudEngine.ts  TelemetryBus.ts  errors.ts
│   ├── hooks/   useAssistant.ts  useTelemetry.ts
│   ├── lib/     math.ts
│   ├── sensors/ attitudeMath.ts  battery.ts  geolocation.ts  orientation.ts  simulator.ts
│   ├── types/   browser-apis.ts  telemetry.ts
│   ├── vision/  camera.ts  detector.ts  simTargets.ts  tracker.ts
│   ├── voice/   speech.ts  voiceCommand.ts
│   ├── App.tsx  main.tsx  index.css  vite-env.d.ts
├── .env.example  .gitignore  LICENSE  index.html  package.json  tsconfig.json  vite.config.ts
```

## Deploying the demo

The included workflow typechecks and builds every push and PR. On `main`, it publishes `dist/` to **GitHub Pages**: enable *Settings → Pages → Source: GitHub Actions*. Pages serves over HTTPS, so camera, sensors and microphone work on phones straight from the link. Share `https://<you>.github.io/sentinel-hud/?autostart=demo` for a one-tap demo.

## Roadmap

- [ ] WebXR `immersive-ar` session for headset-native world-locked rendering
- [ ] Move CV inference into a Web Worker with `OffscreenCanvas`
- [ ] Monocular range estimation from known object heights
- [ ] Streaming Claude responses with partial readouts
- [ ] Night mode (reduced luminance, red-shifted alerts) and per-display gamma profiles
- [ ] Vitest coverage for `attitudeMath`, tracker and brevity enforcement

## License

[MIT](LICENSE) © 2026 Ahmad Jamal El-Youssef
