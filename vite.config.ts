import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { AI_ENABLED } from './src/config/features';
import vercelConfig from './vercel.json';

// When AI is switched off in src/config/features.ts, swap the AI studio for an
// empty stub so none of its code (or its server calls) ends up in dist/.
const stripAi = {
  name: 'motionforge-strip-ai',
  enforce: 'pre' as const,
  resolveId(id: string) {
    return /motion-ai\/MotionForgeAI(\.tsx)?$/.test(id) ? 'virtual:motionforge-ai-off' : null;
  },
  load(id: string) {
    return id === 'virtual:motionforge-ai-off' ? 'export const MotionForgeAI = () => null;' : null;
  },
};

// Serve `vite preview` with the same security headers Vercel sends, so the
// production build is tested under the real Content-Security-Policy.
const vercelHeaders = Object.fromEntries(
  (vercelConfig.headers?.[0]?.headers ?? [])
    .filter((header) => header.key !== 'Strict-Transport-Security')
    .map((header) => [header.key, header.value]),
);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  // Bind to localhost by default. Set VITE_HOST=0.0.0.0 to test from a phone on your LAN.
  const host = env.VITE_HOST || '127.0.0.1';
  return {
    plugins: AI_ENABLED ? [react()] : [stripAi, react()],
    build: {
      // No source maps in production: the shipped code stays minified only.
      sourcemap: false,
    },
    server: { port: 5173, strictPort: true, host },
    preview: { port: 4173, headers: vercelHeaders, host },
  };
});
