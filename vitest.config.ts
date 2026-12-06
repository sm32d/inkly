import { defineConfig } from 'vitest/config';

// Unit tests cover the pure logic (mark geometry, PDF annotation round-trip). They run in Node with
// a tiny canvas stub (see src/test-setup.ts), so no browser is needed.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test-setup.ts'],
  },
});
