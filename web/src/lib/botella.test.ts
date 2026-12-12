import { describe, expect, it } from 'vitest'
import { coincideConEscaneo, estadoBotella, normalizarBotella } from './botella'

const e = (escrito: string, repetido = '', leido: string | null = null, inicial: string | null = null, opcional = false) =>
  estadoBotella({ escrito, repetido, leido, inicial, opcional })

describe('botella del laboratorio', () => {
  it('normaliza mayúsculas y espacios', () => {
    expect(normalizarBotella(' p0000 20688 ')).toBe('P000020688')
  })
  it('el escaneo confirma igual o como una parte del código', () => {
    expect(coincideConEscaneo('p000020688', 'P000020688')).toBe(true)
    expect(coincideConEscaneo('P000020688', 'https://lab.example/m?botella=P000020688&x=1')).toBe(true)
    expect(coincideConEscaneo('20688', 'P000020688')).toBe(false)
    expect(coincideConEscaneo('P000020689', 'P000020688')).toBe(false)
  })
  it('exige confirmar una botella nueva', () => {
    expect(e('P000020688').listo).toBe(false)
    expect(e('P000020688', 'p000020688')).toMatchObject({ listo: true, via: 'doble' })
    expect(e('P000020688', 'P000020668')).toMatchObject({ listo: false, problema: expect.stringContaining('no coinciden') })
    expect(e('P000020688', '', 'P000020688')).toMatchObject({ listo: true, via: 'escaneo' })
    expect(e('P000020688', 'P000020688', 'P000099999')).toMatchObject({ listo: false })
  })
  it('sin cambio no pide confirmar', () => {
    expect(e('p000020688', '', null, 'P000020688')).toMatchObject({ listo: true, cambio: false })
  })
  it('acepta números más largos o de otro formato', () => {
    expect(e('p0000324191234', 'P0000324191234')).toMatchObject({ listo: true, via: 'doble' })
    expect(e('SA-2027-000001', '', 'SA-2027-000001')).toMatchObject({ listo: true, via: 'escaneo' })
  })
  it('vacío solo si es opcional', () => {
    expect(e('', '', null, null, true).listo).toBe(true)
    expect(e('').listo).toBe(false)
    expect(e('P12').listo).toBe(false)
  })
})
