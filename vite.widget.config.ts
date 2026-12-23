import { defineConfig } from 'vite'
import { online } from './vite.config.ts'

// `npm run widget`: mette il widget per Scriptable (src/widget/) in un file solo, widget/AuraGruzzolo.js, da incollare
// nell'app. Usa i calcoli veri dell'app (finance.ts), quindi va rifatto quando cambiano.

// il widget usa solo i calcoli: al posto del database e di React c'è un pezzo vuoto
const empty = '\0vuoto'
const stub = `
const any = new Proxy(function () {}, { get: () => any, apply: () => any })
export default class Dexie { version() { return any } table() { return any } }
export const useSyncExternalStore = any
`

const banner = `// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: piggy-bank;

// AuraGruzzolo per la schermata Home. File creato da «npm run widget»: non modificarlo a mano.
// Il codice di sincronizzazione non va scritto qui: lo chiede lo script la prima volta.
`

export default defineConfig({
  publicDir: false,
  define: { __SITE__: JSON.stringify(online) },
  plugins: [
    {
      name: 'senza-database',
      enforce: 'pre',
      resolveId: (id) => (['dexie', 'react'].includes(id) ? empty : null),
      load: (id) => (id === empty ? stub : null),
    },
    {
      // Scriptable aspetta lo script con un «await» all'ultima riga, che chi impacchetta non accetterebbe
      name: 'per-scriptable',
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          for (const file of Object.values(bundle)) if (file.type === 'chunk') file.code = `${banner}\n${file.code}\nawait AuraGruzzolo.main()\n`
        },
      },
    },
  ],
  build: {
    outDir: 'widget',
    target: 'es2022',
    minify: false,
    lib: { entry: 'src/widget/widget.ts', formats: ['iife'], name: 'AuraGruzzolo', fileName: () => 'AuraGruzzolo.js' },
  },
})
