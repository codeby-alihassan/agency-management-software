import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Betterflow',
        short_name: 'Betterflow',
        description: 'Money, projects, ideas and plans for the people who run the company.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#F5F6F8',
        theme_color: '#0F1B2D',
        categories: ['business', 'finance', 'productivity'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Add a sale', short_name: 'Sale', url: '/?add=income', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
          { name: 'Add an expense', short_name: 'Expense', url: '/?add=expense', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
          { name: 'Record an idea', short_name: 'Idea', url: '/ideas?record=1', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        importScripts: ['/push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['**/pglite*', '**/postgres*', 'push-sw.js'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            // The on-device database engine is big; cache it only when local mode uses it.
            urlPattern: ({ url }) => /\.(wasm|data)$/.test(url.pathname) || /pglite/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'db-engine', expiration: { maxEntries: 20 } },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { host: true, port: 5173 },
})
