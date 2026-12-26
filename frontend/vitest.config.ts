import { defineConfig, mergeConfig } from 'vitest/config';

import viteConfig from './vite.config';

export default defineConfig((env) =>
  mergeConfig(viteConfig(env), {
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
      include: ['src/**/*.test.{ts,tsx}'],
      testTimeout: 30000,
      // Tests must not depend on a developer's .env.local dev switches.
      env: { VITE_MOCK_AUTH: 'false', VITE_USE_MOCKS: 'false' },
    },
  }),
);
