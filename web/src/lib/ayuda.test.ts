import { describe, expect, it } from 'vitest'
import { AYUDAS, ORDEN_MANUAL, type ClaveAyuda } from './ayuda'

describe('ayudas', () => {
  const claves = Object.keys(AYUDAS) as ClaveAyuda[]
  it('cada ayuda tiene para qué, pasos y ejemplo, y todas salen en el manual', () => {
    for (const k of claves) {
      const a = AYUDAS[k]
      expect(a.titulo.length, k).toBeGreaterThan(5)
      expect(a.para.length, k).toBeGreaterThan(20)
      expect(a.pasos.length, k).toBeGreaterThanOrEqual(3)
      expect(a.ejemplo.length, k).toBeGreaterThan(40)
    }
    expect([...ORDEN_MANUAL].sort()).toEqual([...claves].sort())
  })
  it('no nombran al distribuidor ni dicen chofer', () => {
    const todo = JSON.stringify(AYUDAS).toLowerCase()
    expect(todo).not.toMatch(/sarego|chofer/)
  })
})
