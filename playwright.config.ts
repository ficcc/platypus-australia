import { defineConfig } from '@playwright/test';

const SPEED = '**/speed.spec.ts';
const HEARD = '**/heard.spec.ts';
/** Only GitHub, which has no graphics card, works out 3D on the processor. Anywhere else that takes over the whole computer, so 3D is always on the graphics card, whatever CI says. */
const soft = Boolean(process.env.GITHUB_ACTIONS);

const computer = { viewport: { width: 1280, height: 800 } };
const phone = { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true };

/** Builds the site into a folder of its own, and serves it. Each has its own mode, so that Vite lets them run side by side. */
const serve = (mode: string, port: number, env: Record<string, string> = {}) => ({
  command: `npm run build -- --mode ${mode} --outDir ../dist-${mode} && npx vite preview --config site/vite.config.ts --mode ${mode} --outDir ../dist-${mode} --port ${port} --strictPort`,
  url: `http://localhost:${port}`, env, reuseExistingServer: false, timeout: 60_000,
});

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // GitHub's machines are smaller, and a 3D picture drawn by the processor keeps all of it busy.
  workers: soft ? 2 : 8,
  // Without a graphics card 3D takes longer, and some of GitHub's machines are three times as slow as others.
  timeout: soft ? 150_000 : 30_000,
  expect: { timeout: soft ? 30_000 : 5_000 },
  // On GitHub the log says how long each test took.
  reporter: [[soft ? 'list' : 'dot']],
  use: {
    baseURL: 'http://localhost:4173', timezoneId: 'Australia/Sydney', locale: 'en-AU',
    launchOptions: { args: soft ? ['--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] },
  },
  // The site as it is, and the site with made-up data, as it will be if the study’s authors say yes. HEARD names another data file.
  webServer: [serve('e2e', 4173, { HEARD: '' }), serve('e2e-heard', 4174, { HEARD: process.env.HEARD || 'tests/fixtures/heard-full.json' })],
  projects: [
    { name: 'computer', testIgnore: [SPEED, HEARD], use: computer },
    { name: 'phone', testIgnore: [SPEED, HEARD], use: phone },
    { name: 'heard', testMatch: HEARD, use: { ...computer, baseURL: 'http://localhost:4174' } },
    { name: 'heard-phone', testMatch: HEARD, use: { ...phone, baseURL: 'http://localhost:4174' } },
    // Timed alone, once everything else has finished.
    { name: 'speed', testMatch: SPEED, dependencies: ['computer', 'phone', 'heard', 'heard-phone'], workers: 1, use: { ...phone, deviceScaleFactor: 2 } },
  ],
});
