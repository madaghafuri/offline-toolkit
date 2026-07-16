import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Strict CSP is shipped as a <meta> tag in index.html (see ADR-0003).
// Vite must inline entry assets to keep script-src 'self' valid.
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    // Inline tiny chunks; no dynamic CDN-style loading.
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // Keep module preloading local; no crossorigin CDN.
        manualChunks: {
          pdf: ['pdf-lib'],
          office: ['pizzip'],
          react: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
  worker: {
    format: 'es',
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});