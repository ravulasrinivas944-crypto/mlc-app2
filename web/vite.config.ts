/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// `npm run demo` (vite --mode demo) swaps the real Supabase client for an in-memory demo backend. Local preview only.
const demoClient = fileURLToPath(new URL('./src/demo/supabase-demo.ts', import.meta.url));

// base './' so the same build works at /, /next/ and inside the Android app
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    { name: 'mlc-demo', enforce: 'pre' as const, resolveId(src: string) { return mode === 'demo' && /(\/lib|^\.)\/supabase$/.test(src) ? demoClient : null; } },
    react(),
  ],
  // target: older Android phones' built-in browsers (newer syntax is converted)
  build: { outDir: 'dist', sourcemap: true, chunkSizeWarningLimit: 900, target: ['es2019', 'chrome70'], cssTarget: 'chrome70' },
  test: { environment: 'jsdom', setupFiles: ['./src/test-setup.ts'] },
}));
