import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

// Versión visible: fecha y hora de publicación (Venezuela) + commit
const fecha = new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).replace(/\./g, '').replace(',', '').replace('-', '/')
let commit = ''
try { commit = execSync('git rev-parse --short HEAD').toString().trim() } catch { /* sin git */ }
const VERSION = commit ? `${fecha} · ${commit}` : fecha

export default defineConfig({
  define: { __VERSION__: JSON.stringify(VERSION) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Cuídalo IA',
        short_name: 'Cuídalo IA',
        description: 'Mantenimiento de flota: fluidos, combustible, neumáticos y costos',
        theme_color: '#123a4a',
        background_color: '#f3f5f6',
        display: 'standalone',
        start_url: '/',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
      workbox: {
        // Funciona sin señal: el shell queda cacheado y los datos los
        // maneja src/lib/offline.ts (cache de lecturas + cola de escrituras).
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/rest/v1') ||
              url.pathname.startsWith('/auth/v1') ||
              url.pathname.startsWith('/storage/v1') ||
              url.pathname.startsWith('/functions/v1'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
})
