import { describe, expect, it } from 'vitest'
import { leerRanura } from './ranura'

const memoria = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }

describe('cuenta aparte por pestaña', () => {
  it('la pestaña normal no tiene ranura', () => expect(leerRanura('', memoria())).toBe(''))
  it('el enlace la fija y la recarga la recuerda', () => {
    const m = memoria()
    expect(leerRanura('?sesion=Ab12', m)).toBe('ab12')
    expect(leerRanura('', m)).toBe('ab12')
  })
  it('rechaza ids raros', () => expect(leerRanura('?sesion=../x', memoria())).toBe(''))
})
