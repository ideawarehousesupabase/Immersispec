// Opt-in configuration for tests that talk to the real Firestore project in .env (npm run test:live).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.live.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
