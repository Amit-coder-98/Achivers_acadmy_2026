import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 180000,
  workers: 1,
  use: { baseURL: process.env.ACADEMY_E2E_URL || 'http://127.0.0.1:5173', channel: 'msedge', headless: true },
  projects: [
    { name: 'small-phone', use: { viewport: { width: 320, height: 740 }, hasTouch: true } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'tablet', use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: 'laptop', use: { viewport: { width: 1024, height: 768 } } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'wide-desktop', use: { viewport: { width: 1920, height: 1080 } } },
  ],
})
