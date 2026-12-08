import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const localEdgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const useLocalEdge = !process.env.CI && fs.existsSync(localEdgePath);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 4 : undefined,
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : [['list']],
  projects: [
    {
      name: 'parallel',
      grepInvert: /@webgl/,
    },
    {
      name: 'webgl',
      grep: /@webgl/,
      workers: process.env.CI ? 1 : 2,
    },
  ],
  use: {
    baseURL: 'http://127.0.0.1:4173/orthoview-3d/',
    ...(useLocalEdge ? { channel: 'msedge' } : {}),
    trace: 'retain-on-failure',
    launchOptions: {
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--disable-dev-shm-usage',
      ],
    },
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --host 127.0.0.1 --strictPort',
    url: 'http://127.0.0.1:4173/orthoview-3d/',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
