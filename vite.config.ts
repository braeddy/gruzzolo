import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const background = '#eef2ef'

// L'indirizzo dove è pubblicata l'app (npm run pubblica). In sviluppo le chiamate /api vanno lì:
// chi la pubblica su un altro account Cloudflare scrive qui il suo
export const online = 'https://gruzzolo.tappa.workers.dev'

export default defineConfig({
  // in sviluppo le chiamate /api vanno al server già pubblicato su Cloudflare
  server: { proxy: { '/api': { target: online, changeOrigin: true } } },
  // pezzi di jsPDF che l'app non usa: restano fuori (src/lib/pdfUnused.ts)
  resolve: {
    alias: Object.fromEntries(['canvg', 'dompurify', 'html2canvas'].map((m) => [m, fileURLToPath(new URL('./src/lib/pdfUnused.ts', import.meta.url))])),
  },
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
        name: 'AuraGruzzolo',
        short_name: 'AuraGruzzolo',
        description: 'Il tuo mese in chiaro: quanto puoi spendere, quanto hai speso, quanto resta. E le spese divise con gli amici.',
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
        // il lettore dei PDF (1,7 MB) si scarica solo quando si sceglie uno scontrino in PDF: senza rete
        // non servirebbe comunque, perché poi lo legge l'AI
        globIgnores: ['**/pdf.worker*', '**/pdf-*.js'],
        navigateFallback: '/index.html',
        // le chiamate al server (sincronizzazione e gruppi) non devono mai finire nella cache dell'app
        navigateFallbackDenylist: [/^\/api\//],
        // promemoria la sera: chi riceve e mostra le notifiche (public/push-sw.js)
        importScripts: ['push-sw.js'],
      },
    }),
  ],
})
