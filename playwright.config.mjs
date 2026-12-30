import { defineConfig, devices } from '@playwright/test'

const ci = Boolean(process.env.CI)
const PORT = process.env.E2E_PORT ?? 4199
const args = ci ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist']

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: ci ? 1 : 0,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: ci || process.platform !== 'win32' ? undefined : 'msedge', launchOptions: { args } },
  projects: [
    { name: 'laptop', use: { viewport: { width: 1280, height: 800 } }, grepInvert: /@phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: ci ? undefined : 'msedge' }, grep: /@phone/ }
  ],
  webServer: { command: `npx next start -p ${PORT} -H 127.0.0.1`, url: `http://127.0.0.1:${PORT}/api/stations`, timeout: 60_000 }
})
