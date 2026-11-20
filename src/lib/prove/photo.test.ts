/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { encryptJson } from '../crypto'
import { photoMaxChars, safePhoto } from '../photo'
import type { GroupInfo, GroupMember } from '../db'

// Le foto viaggiano dentro la scheda della persona o del gruppo: se la scheda supera il limite del server,
// il server la rifiuta e la foto (con il nome e i dati per ricevere i soldi) non arriva agli altri.

const maxRecord = Number(/const MAX_RECORD = ([\d_]+)/.exec(readFileSync('worker/index.ts', 'utf8'))![1].replace(/_/g, ''))
const biggest = `data:image/jpeg;base64,${'A'.repeat(photoMaxChars - 'data:image/jpeg;base64,'.length)}`

describe('foto nei gruppi', () => {
  it('la foto più grande ci sta nella scheda di una persona, anche con nome lungo, PayPal e IBAN', async () => {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    const member: GroupMember = {
      type: 'member',
      id: 'x'.repeat(21),
      name: 'Maria Antonietta Rossi Bianchi',
      joinedAt: new Date().toISOString(),
      pay: { paypal: 'MariaAntoniettaRossiBianchi', iban: 'IT60X0542811101000000123456' },
      photo: biggest,
      at: Date.now(),
      by: 'y'.repeat(21),
    }
    expect((await encryptJson(key, member, false)).length).toBeLessThanOrEqual(maxRecord)
    const info: GroupInfo = { type: 'info', name: 'Vacanza in Grecia con tutta la famiglia', emoji: '🏖️', createdAt: new Date().toISOString(), photo: biggest, at: Date.now(), by: 'y'.repeat(21) }
    expect((await encryptJson(key, info, false)).length).toBeLessThanOrEqual(maxRecord)
  })

  it('si mostra solo una piccola immagine vera, niente indirizzi o file troppo grandi', () => {
    expect(safePhoto(biggest)).toBe(biggest)
    expect(safePhoto(biggest + 'AAAA')).toBeUndefined()
    expect(safePhoto('https://esempio.it/foto.jpg')).toBeUndefined()
    expect(safePhoto('data:image/svg+xml;base64,PHN2Zz4=')).toBeUndefined()
    expect(safePhoto('data:image/jpeg;base64,abc"onerror=x')).toBeUndefined()
    expect(safePhoto(undefined)).toBeUndefined()
  })
})
