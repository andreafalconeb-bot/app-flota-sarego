import { describe, expect, it } from 'vitest'
import { asegurarOrden, hojaDelDia, resolverOrden } from './ordenes'
import type { Activo, Orden } from './tipos'

const E = 'e1'
const activos = [{ id: 'a1', codigo: 'SA001' }, { id: 'a2', codigo: 'SA002' }] as Activo[]
const o = (x: Partial<Orden>): Orden => ({ id: 'o', empresa_id: E, activo_id: 'a1', externa: null, fecha: '2026-12-31', ...x })

describe('órdenes de servicio', () => {
  const ordenes = [o({ id: 'o1', numero: 1, externa: 'HS 0045' }), o({ id: 'o2', numero: 2, fecha: '2026-12-30' })]
  const d = { ordenes, activos }
  it('una hoja ya usada en el mismo activo junta los registros', () => {
    expect(resolverOrden(d, 'a1', '2026-12-31', ' hs   0045 ').orden?.id).toBe('o1')
  })
  it('una hoja de otro activo no se acepta', () => {
    const r = resolverOrden(d, 'a2', '2026-12-31', 'HS 0045')
    expect(r.orden).toBeNull()
    expect(r.error).toContain('SA001')
  })
  it('sin hoja junta lo del mismo activo y día; otro día es orden nueva', () => {
    expect(resolverOrden(d, 'a1', '2026-12-30', '').orden?.id).toBe('o2')
    expect(resolverOrden(d, 'a1', '2026-12-29', '').orden).toBeNull()
  })
  it('trae puesta la hoja del día', () => {
    expect(hojaDelDia(d, 'a1', '2026-12-31')).toBe('HS 0045')
    expect(hojaDelDia(d, 'a2', '2026-12-31')).toBe('')
  })
  it('crea la orden nueva con la hoja normalizada', async () => {
    const creadas: Partial<Orden>[] = []
    const id = await asegurarOrden(d, async (_c, f) => { creadas.push(f); return 'nueva' }, 'a2', '2026-12-31', ' hs 77 ')
    expect(id).toBe('nueva')
    expect(creadas[0]).toMatchObject({ activo_id: 'a2', externa: 'HS 77' })
    await expect(asegurarOrden(d, async () => 'x', 'a2', '2026-12-31', 'HS 0045')).rejects.toThrow()
  })
})
