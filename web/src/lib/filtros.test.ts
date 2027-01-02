import { describe, expect, it } from 'vitest'
import { datosVacios, type Activo, type Compartimiento, type Filtro, type FluidoMovimiento, type Servicio } from './tipos'
import { claveFiltro, existenciasFiltros, previsionFiltros, referenciasFiltro, vidaFiltro } from './filtros'

const activo = (x: Partial<Activo> = {}): Activo => ({
  id: 'a1', empresa_id: 'e', sitio_id: null, codigo: 'U-01', tipo: 'camion', marca: null, modelo: null, anio: null,
  placa: null, serial: null, combustible: 'diesel', medidor: 'km', km_actual: 120000, horas_actual: null, lectura_at: null,
  configuracion: null, aditivo: null, aditivo_desde: null, activo: true, notas: null, ...x,
}) as Activo
const comp = (x: Partial<Compartimiento> = {}): Compartimiento => ({
  id: 'c1', empresa_id: 'e', activo_id: 'a1', componente: 'motor', capacidad_l: 38, producto: null, intervalo_km: 10000,
  intervalo_horas: null, intervalo_dias: null, sugerido_km: null, sugerido_horas: null, sugerencia_nota: null,
  sugerido_por: null, sugerido_at: null, notas: null, ...x,
}) as Compartimiento
const filtro = (x: Partial<Filtro> = {}): Filtro => ({
  id: 'f1', empresa_id: 'e', activo_id: 'a1', compartimiento_id: null, tipo: 'combustible', marca: 'Fleetguard', referencia: 'FS-1040', cantidad: 1, notas: null, ...x,
}) as Filtro
const serv = (x: Partial<Servicio>): Servicio => ({
  id: crypto.randomUUID(), empresa_id: 'e', activo_id: 'a1', compartimiento_id: 'c1', fecha: '2026-10-01', tipo: 'cambio',
  km: null, horas: null, producto: null, litros: null, filtros: null, costo_lubricante: 0, costo_filtros: 0,
  costo_mano_obra: 0, costo_otros: 0, notas: null, ...x,
}) as Servicio
const mov = (x: Partial<FluidoMovimiento>): FluidoMovimiento => ({
  id: crypto.randomUUID(), empresa_id: 'e', clase: 'filtro', sitio_id: null, tipo: 'compra', producto: 'FLEETGUARD FS-1040', producto_codigo: claveFiltro('Fleetguard', 'FS-1040'),
  unidad: 'und', cantidad: 4, costo_unitario: 20, estado: 'recibido', fecha: '2026-12-01', proveedor: null, presentacion: null,
  articulo_codigo: null, factura_id: null, servicio_id: null, traslado_id: null, motivo: null, notas: null, monto_bs: null, tasa_bcv: null, ...x,
}) as FluidoMovimiento

describe('claveFiltro', () => {
  it('no distingue mayúsculas, espacios ni guiones en la referencia', () => {
    expect(claveFiltro('fleetguard ', 'fs 1040')).toBe(claveFiltro('FLEETGUARD', 'FS-1040'))
  })
})

describe('vidaFiltro', () => {
  it('con intervalo propio cuenta desde su último cambio, aunque el lubricante se haya cambiado después', () => {
    const d = datosVacios()
    const a = activo()
    const f = filtro({ intervalo_km: 20000 })
    d.activos = [a]
    d.filtros = [f]
    d.compartimientos = [comp()]
    d.servicios = [
      serv({ fecha: '2026-06-01', km: 105000, tipo: 'filtro', filtros_det: [{ filtro_id: 'f1', tipo: 'combustible', marca: 'FLEETGUARD', referencia: 'FS-1040', cantidad: 1 }] }),
      serv({ fecha: '2026-11-01', km: 115000, tipo: 'cambio', filtros_det: [] }),
    ]
    const v = vidaFiltro(f, a, d, '2026-12-01')
    expect(v.desde).toBe(15000)
    expect(v.restante).toBe(5000)
    expect(v.pct).toBeCloseTo(0.25)
    expect(v.estado).toBe('ok')
  })
  it('vence por días aunque no haya recorrido', () => {
    const d = datosVacios()
    const a = activo()
    const f = filtro({ intervalo_dias: 90 })
    d.activos = [a]
    d.servicios = [serv({ fecha: '2026-08-01', km: 119000, tipo: 'filtro', filtros_det: [{ filtro_id: 'f1', tipo: 'combustible', marca: 'x', referencia: 'y', cantidad: 1 }] })]
    expect(vidaFiltro(f, a, d, '2026-12-01').estado).toBe('vencido')
  })
  it('sin intervalo propio acompaña al lubricante y dice el uso desde su último cambio', () => {
    const d = datosVacios()
    const a = activo()
    const f = filtro({ id: 'f2', compartimiento_id: 'c1', tipo: 'aceite', referencia: 'LF9009' })
    d.activos = [a]
    d.compartimientos = [comp()]
    d.servicios = [serv({ fecha: '2026-06-01', km: 100000, filtros_det: [{ filtro_id: 'f2', tipo: 'aceite', marca: 'FLEETGUARD', referencia: 'LF9009', cantidad: 1 }] })]
    const v = vidaFiltro(f, a, d, '2026-12-01')
    expect(v.estado).toBe('con_lubricante')
    expect(v.desde).toBe(20000)
  })
})

describe('inventario de filtros', () => {
  it('va aparte del de lubricantes y valora al promedio', () => {
    const d = datosVacios()
    d.fluidoMovimientos = [
      mov({}),
      mov({ cantidad: 4, costo_unitario: 30, fecha: '2026-12-05' }),
      mov({ tipo: 'consumo', cantidad: -2, costo_unitario: 25, fecha: '2026-12-10' }),
      mov({ clase: 'fluido', producto: 'Aceite 15W40', producto_codigo: 'X1', unidad: 'l', cantidad: 200, costo_unitario: 4 }),
    ]
    const e = existenciasFiltros(d)
    expect(e).toHaveLength(1)
    expect(e[0].cantidad).toBe(6)
    expect(e[0].costo_promedio).toBe(25)
  })
  it('junta en una referencia los activos que usan el mismo filtro', () => {
    const d = datosVacios()
    d.activos = [activo(), activo({ id: 'a2', codigo: 'U-02', tipo: 'maquina' })]
    d.filtros = [filtro(), filtro({ id: 'f9', activo_id: 'a2', marca: 'FLEETGUARD', referencia: 'FS1040' })]
    d.fluidoMovimientos = [mov({ cantidad: 1 })]
    const r = referenciasFiltro(d)
    expect(r).toHaveLength(1)
    expect(r[0].asignados).toHaveLength(2)
    expect(r[0].existencia).toBe(1)
  })
  it('la previsión suma los de cambio propio que tocan y dice cuántos comprar', () => {
    const d = datosVacios()
    const a = activo()
    const b = activo({ id: 'a2', codigo: 'U-02' })
    d.activos = [a, b]
    d.filtros = [filtro({ intervalo_km: 20000 }), filtro({ id: 'f9', activo_id: 'a2', intervalo_km: 20000 })]
    d.fluidoMovimientos = [mov({ cantidad: 1 })]
    // Ninguno tiene cambio anotado: tocan ya
    const p = previsionFiltros(d, [], 30, '2026-12-01')
    expect(p).toHaveLength(1)
    expect(p[0].cantidad).toBe(2)
    expect(p[0].hay).toBe(1)
    expect(p[0].faltan).toBe(1)
    expect(p[0].usos.every((u) => u.propio)).toBe(true)
  })
})
