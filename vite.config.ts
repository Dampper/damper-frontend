import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Served at the project root on Vercel. Set DAMPER_BASE=/some/subpath/ for a host that
// serves it under a subpath (GitHub Pages did, at /damper-frontend/).
export default defineConfig({
  base: process.env.DAMPER_BASE ?? '/',
  plugins: [react()],
  // Rendering the whole app in jsdom can pass 5 s while test files run in parallel.
  test: { environment: 'jsdom', include: ['test/**/*.test.{ts,tsx}'], testTimeout: 15_000 },
});
