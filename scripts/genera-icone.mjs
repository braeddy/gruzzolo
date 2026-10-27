// Genera le icone PNG dell'app partendo dai loghi SVG in public/.
// logo.svg ha gli angoli arrotondati; logo-maskable.svg è a tutto quadrato,
// perché iPhone e Android applicano da soli la loro forma.
import sharp from 'sharp'

const icone = [
  { da: 'public/logo.svg', a: 'public/pwa-64x64.png', lato: 64 },
  { da: 'public/logo.svg', a: 'public/pwa-192x192.png', lato: 192 },
  { da: 'public/logo.svg', a: 'public/pwa-512x512.png', lato: 512 },
  { da: 'public/logo-maskable.svg', a: 'public/maskable-icon-512x512.png', lato: 512 },
  { da: 'public/logo-maskable.svg', a: 'public/apple-touch-icon-180x180.png', lato: 180 },
]

for (const { da, a, lato } of icone) {
  await sharp(da, { density: 300 }).resize(lato, lato).png().toFile(a)
  console.log(`creata ${a}`)
}
