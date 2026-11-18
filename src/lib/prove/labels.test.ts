import { describe, expect, it } from 'vitest'
import { firstEmoji } from '../labels'

describe('emoji scritta a mano per una categoria', () => {
  it('tiene la prima emoji, anche composta', () => {
    expect(firstEmoji('🏄')).toBe('🏄')
    expect(firstEmoji('ciao 🐱🐶')).toBe('🐱')
    expect(firstEmoji('👨‍👩‍👧')).toBe('👨‍👩‍👧')
    expect(firstEmoji('🇮🇹')).toBe('🇮🇹')
    expect(firstEmoji('🏳️‍🌈')).toBe('🏳️‍🌈')
  })

  it('lettere e numeri non sono un’icona', () => {
    expect(firstEmoji('abc')).toBe('')
    expect(firstEmoji('12')).toBe('')
    expect(firstEmoji('')).toBe('')
  })
})
