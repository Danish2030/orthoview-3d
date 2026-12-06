import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import pkg from './package.json';

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  resolve: {
    dedupe: ['three'],
  },
  test: {
    environment: './src/test/vitest-jsdom-env.ts',
    environmentOptions: {
      jsdom: {
        url: 'http://localhost/',
      },
    },
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'tests/unit/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['tests/e2e/**', 'node_modules/**', 'dist/**'],
    coverage: {
      provider: 'custom',
      customProviderModule: './node_modules/@vitest/coverage-v8/dist/index.js',
      reporter: ['text', 'html', 'json-summary'],
      include: ['src/utils/**/*.ts'],
      exclude: ['src/**/*.d.ts', 'src/test/**', 'src/__tests__/**'],
      thresholds: {
        lines: 75,
        statements: 75,
        functions: 75,
        branches: 65,
      },
    },
  },
});
