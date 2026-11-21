import { describe, expect, it } from 'vitest'
import { glassByDefault } from '../glass'

// Su Android il vetro sfocato rallentava tanto da far sembrare l'app bloccata: lì parte spento.

describe('effetto vetro', () => {
  it('spento di base su Android, acceso su iPhone e computer', () => {
    expect(glassByDefault('Mozilla/5.0 (Linux; Android 14; SM-A156B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36')).toBe(false)
    expect(glassByDefault('Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36')).toBe(false)
    expect(glassByDefault('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBe(true)
    expect(glassByDefault('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36')).toBe(true)
  })
})
