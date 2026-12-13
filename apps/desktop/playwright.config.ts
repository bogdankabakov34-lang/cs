import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  // 'github' выводит ошибки аннотациями к коммиту — их видно даже без доступа к артефактам.
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    {
      // Тот же движок, но интерфейс открывается по file:// — ровно как в Electron.
      // Это ловит поломки путей к ассетам и блокировку ES-модулей на file://.
      name: 'packaged',
      testMatch: /packaged\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: undefined,
        launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--allow-file-access-from-files'] },
      },
    },
    {
      name: 'chromium',
      testIgnore: /packaged\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] },
      },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
