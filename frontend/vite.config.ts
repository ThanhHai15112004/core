/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' http: https: ws: wss:; frame-ancestors 'self'; base-uri 'self'; form-action 'self';",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@core': fileURLToPath(new URL('./src/core', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5175,
    headers: SECURITY_HEADERS,
    proxy: {
      '/api': {
        target: process.env['VITE_PROXY_TARGET'] || 'http://localhost:3006',
        changeOrigin: true,
      },
    },
    watch: {
      ignored: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/coverage/**'],
    },
  },
  preview: {
    headers: SECURITY_HEADERS,
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-tanstack',
              test: /node_modules[\\/]@tanstack[\\/]/,
              priority: 25,
            },
            {
              name: 'vendor-radix',
              test: /node_modules[\\/](radix-ui|@radix-ui|cmdk|sonner|@floating-ui|vaul)[\\/]/,
              priority: 25,
            },
            {
              name: 'vendor-ui-widgets',
              test: /node_modules[\\/](react-day-picker|date-fns|embla-carousel|react-resizable-panels|input-otp)[\\/]/,
              priority: 22,
            },
            {
              name: 'vendor-icons',
              test: /node_modules[\\/]lucide-react[\\/]/,
              priority: 20,
            },
            {
              name: 'charts',
              test: /node_modules[\\/](echarts|zrender)[\\/]/,
              priority: 20,
            },
            {
              name: 'blocks',
              test: /src[\\/]core[\\/]ui[\\/](primitives|blocks|layout)[\\/]/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
