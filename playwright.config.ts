import { defineConfig } from '@playwright/test';

const SPEED = '**/speed.spec.ts';
/** On GitHub there is no graphics card, so 3D is worked out by the processor. SOFT=1 does the same here. */
const soft = Boolean(process.env.CI || process.env.SOFT);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // GitHub's machines are smaller.
  workers: process.env.CI ? 2 : 8,
  // Without a graphics card, 3D takes longer.
  timeout: soft ? 45_000 : 30_000,
  expect: { timeout: soft ? 10_000 : 5_000 },
  reporter: [['dot']],
  use: {
    baseURL: 'http://localhost:4173', timezoneId: 'Australia/Sydney', locale: 'en-AU',
    launchOptions: { args: soft ? ['--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] },
  },
  webServer: {
    command: 'npm run build -- --outDir ../dist-e2e && npx vite preview --config site/vite.config.ts --outDir ../dist-e2e --port 4173 --strictPort',
    url: 'http://localhost:4173', reuseExistingServer: false, timeout: 60_000,
  },
  projects: [
    { name: 'computer', testIgnore: SPEED, use: { viewport: { width: 1280, height: 800 } } },
    { name: 'phone', testIgnore: SPEED, use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
    // Timed alone, once everything else has finished.
    { name: 'speed', testMatch: SPEED, dependencies: ['computer', 'phone'], workers: 1, use: { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
  ],
});
