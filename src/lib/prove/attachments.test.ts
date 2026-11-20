/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { decryptBytes, encryptBytes } from '../crypto'
import { attachmentProblem, maxPdf } from '../attachments'

// Gli allegati delle spese dei gruppi: il file cifrato deve stare nel limite del server, tornare uguale
// a chi lo apre, e ogni rifiuto del server deve diventare una frase che si capisce.

const worker = readFileSync('worker/index.ts', 'utf8')
const limit = (name: string) => Number(new RegExp(`const ${name} = ([\\d_]+)`).exec(worker)![1].replace(/_/g, ''))

describe('allegati dei gruppi', () => {
  it('il PDF più grande, cifrato, il server lo accetta', async () => {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    const sealed = await encryptBytes(key, new Uint8Array(maxPdf).buffer)
    expect(sealed.byteLength).toBeLessThanOrEqual(limit('MAX_FILE'))
  })

  it('chi lo apre ritrova esattamente lo stesso file, e con un altro codice non si apre', async () => {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    const other = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    const file = crypto.getRandomValues(new Uint8Array(5000))
    const sealed = await encryptBytes(key, file.buffer)
    expect(new Uint8Array(await decryptBytes(key, sealed.buffer))).toEqual(file)
    await expect(decryptBytes(other, sealed.buffer)).rejects.toThrow('allegato')
  })

  it('ogni gruppo ha la sua parte dello spazio, e tutti insieme stanno nel giga gratuito', () => {
    expect(limit('MAX_GROUP_FILES')).toBeLessThan(limit('MAX_ALL_FILES'))
    expect(limit('MAX_ALL_FILES')).toBeLessThan(1_000_000_000)
  })

  it('i rifiuti del server diventano frasi chiare', () => {
    expect(attachmentProblem(0)).toContain('internet')
    expect(attachmentProblem(413, 'group_full')).toContain('100 MB')
    expect(attachmentProblem(413, 'too_big')).toContain('2 MB')
    expect(attachmentProblem(507, 'full')).toContain('spazio gratuito')
    expect(attachmentProblem(404)).toContain('non c’è più')
  })
})
