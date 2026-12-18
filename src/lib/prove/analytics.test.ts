/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { deviceInfo, summarizeUsage, usagePlan } from '../analytics'

// Quanti usano l'app: ogni dispositivo si conta una volta al giorno, senza mandare niente che dica chi è,
// e la pagina del proprietario somma i totali giusti.

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const android = 'Mozilla/5.0 (Linux; Android 14; SM-A156B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const androidTablet = 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

describe('quanti usano Gruzzolo', () => {
  it('una volta al giorno; «mese» la prima volta nel mese, «nuovo» la prima volta in assoluto', () => {
    expect(usagePlan(null, '2026-12-18')).toEqual({ nuovo: true, mese: true })
    expect(usagePlan('2026-12-18', '2026-12-18')).toBeNull()
    expect(usagePlan('2026-12-17', '2026-12-18')).toEqual({ nuovo: false, mese: false })
    expect(usagePlan('2026-11-30', '2026-12-01')).toEqual({ nuovo: false, mese: true })
  })

  it('riconosce il dispositivo solo a grandi linee', () => {
    expect(deviceInfo(iphone, true, true)).toEqual({ dev: 'telefono', os: 'iPhone', app: 'installata' })
    expect(deviceInfo(android, false, true)).toEqual({ dev: 'telefono', os: 'Android', app: 'browser' })
    expect(deviceInfo(androidTablet, false, true)).toEqual({ dev: 'tablet', os: 'Android', app: 'browser' })
    expect(deviceInfo(ipad, true, true)).toEqual({ dev: 'tablet', os: 'iPhone', app: 'installata' })
    expect(deviceInfo(ipad, false, false)).toEqual({ dev: 'computer', os: 'Mac', app: 'browser' })
    expect(deviceInfo(windows, false, false)).toEqual({ dev: 'computer', os: 'Windows', app: 'browser' })
  })

  it('non manda niente che dica chi è: solo tipo, sistema, installata e i due segni del giorno', () => {
    const all = readFileSync('src/lib/analytics.ts', 'utf8')
    // il conteggio, da startUsageCount alla funzione dopo: lì l'indirizzo della pagina non si legge mai
    const start = all.indexOf('export function startUsageCount')
    const src = all.slice(start, all.indexOf('export', start + 10))
    expect(src).toContain('JSON.stringify({ ...info, ...plan })')
    expect(src).not.toMatch(/location\.(href|hash|search|pathname)/)
    const worker = readFileSync('worker/index.ts', 'utf8')
    expect(worker).toMatch(/INSERT INTO usage \(day, key, n\)/)
  })

  it('il link della dashboard salva la chiave prima che l’app scelga la pagina, anche dove non è configurata', () => {
    expect(readFileSync('src/main.tsx', 'utf8')).toMatch(/saveStatsKeyFromLink\(\)[\s\S]*createRoot/)
    expect(readFileSync('src/App.tsx', 'utf8')).toMatch(/const open = [^\n]*'\/impostazioni\/statistiche'/)
  })

  it('i totali: oggi, ultimi 30 giorni, il mese e da cosa', () => {
    const rows = [
      { day: '2026-11-20', key: 'mese', n: 4 },
      { day: '2026-12-01', key: 'attivi', n: 5 },
      { day: '2026-12-01', key: 'mese', n: 5 },
      { day: '2026-12-01', key: 'mese:os:iPhone', n: 3 },
      { day: '2026-12-01', key: 'mese:os:Android', n: 2 },
      { day: '2026-12-01', key: 'nuovi', n: 1 },
      { day: '2026-12-18', key: 'attivi', n: 3 },
      { day: '2026-12-18', key: 'mese', n: 1 },
      { day: '2026-12-18', key: 'mese:os:Android', n: 1 },
      { day: '2026-12-18', key: 'nuovi', n: 1 },
    ]
    const s = summarizeUsage(rows, '2026-12-18')
    expect(s.today).toBe(3)
    expect(s.days).toHaveLength(30)
    expect(s.days.at(-1)).toEqual({ day: '2026-12-18', attivi: 3, nuovi: 1 })
    expect(s.month).toEqual({ attivi: 6, nuovi: 2 })
    expect(s.prevMonth).toEqual({ attivi: 4 })
    expect(s.os).toEqual([
      { name: 'Android', n: 3 },
      { name: 'iPhone', n: 3 },
    ])
  })
})
