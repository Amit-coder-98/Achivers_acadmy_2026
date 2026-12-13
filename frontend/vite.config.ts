import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'

export default defineConfig(({ command, mode }) => ({
  // Dev, build and tests must not replace a running server's optimized modules.
  cacheDir: `node_modules/.vite-${mode === 'test' ? 'tests' : command === 'build' ? 'build' : 'dev'}`,
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    include: [
      'react',
      'react-dom/client',
      'react-router-dom',
      'react-redux',
      '@reduxjs/toolkit',
      'axios',
      'lucide-react',
      'recharts',
    ],
  },
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true } } },
  test: {
    provide: {
      routeFixtures:
        mode === 'test' && process.env.ACADEMY_UI_FIXTURES
          ? JSON.parse(readFileSync(process.env.ACADEMY_UI_FIXTURES, 'utf8'))
          : null,
    },
    testTimeout: 20000,
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
    restoreMocks: true,
  },
}))
