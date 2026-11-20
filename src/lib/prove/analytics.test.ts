/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

// Quante persone usano l'app: lo script di Cloudflare non deve mai partire con un codice segreto nell'indirizzo.

describe('quanti usano Gruzzolo', () => {
  it('con un «#» (inviti, sincronizzazione) o un «?» (scorciatoia di Siri) nell’indirizzo lo script non parte, e conta solo le aperture', () => {
    const src = readFileSync('src/lib/analytics.ts', 'utf8')
    expect(src).toMatch(/if \(!token \|\| !import\.meta\.env\.PROD \|\| location\.hash \|\| location\.search\) return/)
    expect(src).toContain('spa: false')
  })
})
