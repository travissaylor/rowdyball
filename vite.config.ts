import { defineConfig } from 'vite';

export default defineConfig({
  base: '/rowdyball/',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
} as Parameters<typeof defineConfig>[0]);
