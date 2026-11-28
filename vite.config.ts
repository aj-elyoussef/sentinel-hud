import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

/**
 * Modes
 *  - default:  `npm run dev`      → http://localhost:5173 (sensors + camera work on localhost)
 *  - lan:      `npm run dev:lan`  → https://<your-ip>:5173 with a self-signed cert, so a phone
 *              or smart-glasses browser on the same Wi-Fi gets a secure context (required for
 *              camera, motion sensors, geolocation and the microphone).
 *
 * HUD_BASE lets CI publish to GitHub Pages under /<repo-name>/.
 */
export default defineConfig(({ mode }) => ({
  base: process.env.HUD_BASE ?? '/',
  plugins: [react(), tailwindcss(), ...(mode === 'lan' ? [basicSsl()] : [])],
  server: { port: 5173 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600, // TF.js is lazy-loaded into its own chunk on purpose
  },
}));
