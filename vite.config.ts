import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const background = '#f5f5f0'

export default defineConfig({
  // in sviluppo le chiamate /api vanno al server già pubblicato su Cloudflare
  server: { proxy: { '/api': { target: 'https://gruzzolo.tappa.workers.dev', changeOrigin: true } } },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: '/',
        name: 'Gruzzolo',
        short_name: 'Gruzzolo',
        description: 'Il tuo mese in chiaro: quanto entra, quanto esce, quanto resta. E le spese divise con gli amici.',
        lang: 'it',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: background,
        theme_color: background,
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,webmanifest}'],
        navigateFallback: '/index.html',
        // le chiamate al server (sincronizzazione e gruppi) non devono mai finire nella cache dell'app
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
})
