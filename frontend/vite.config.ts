import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { contentSecurityPolicy } from './csp.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
  // Headers for `vite preview`, which serves the built app. A real web server should send the same.
  preview: {
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "frame-ancestors 'none'",
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        // Keep the Host the browser used. The backend checks it against ALLOWED_HOSTS, and compares it with Origin for
        // browsers that send no Sec-Fetch-Site (any browser on plain http away from localhost).
        changeOrigin: false,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // The whole suite runs in parallel; on a busy machine a test that takes 1-2 s alone can take 5+ s (found at 0.20.6).
    testTimeout: 15000,
  },
})
