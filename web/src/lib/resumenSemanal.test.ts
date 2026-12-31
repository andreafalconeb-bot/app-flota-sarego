import { describe, expect, it } from 'vitest'
import { hechosSemana, numerosEnTexto, numerosInventados } from './resumenSemanal'
import { datosVacios, type Activo, type Compartimiento, type Servicio } from './tipos'

const activo = (x: Partial<Activo> = {}): Activo => ({
  id: 'a1', empresa_id: 'e', sitio_id: null, codigo: 'U-01', tipo: 'camion', marca: null, modelo: null, anio: null,
  placa: 'AB123CD', serial: null, combustible: 'diesel', medidor: 'km', km_actual: 120000, horas_actual: null, lectura_at: '2026-12-30T12:00:00Z',
  configuracion: null, aditivo: null, aditivo_desde: null, activo: true, notas: null, ...x,
})
const comp = (x: Partial<Compartimiento> = {}): Compartimiento => ({
  id: 'c1', empresa_id: 'e', activo_id: 'a1', componente: 'motor', capacidad_l: 38, producto: 'MOBIL DELVAC 15W-40', intervalo_km: null,
  intervalo_horas: null, intervalo_dias: 90, sugerido_km: null, sugerido_horas: null, sugerencia_nota: null,
  sugerido_por: null, sugerido_at: null, notas: null, ...x,
})
const serv = (x: Partial<Servicio>): Servicio => ({
  id: crypto.randomUUID(), empresa_id: 'e', activo_id: 'a1', compartimiento_id: 'c1', fecha: '2026-10-01', tipo: 'cambio',
  km: null, horas: null, producto: 'MOBIL DELVAC 15W-40', litros: 38, filtros: null, costo_lubricante: 190, costo_filtros: 0,
  costo_mano_obra: 0, costo_otros: 0, notas: null, ...x,
})

describe('hechosSemana', () => {
  const hoy = '2027-01-04'
  it('reparte los cambios en vencidos, 7, 15 y 30 días, con su costo', () => {
    const d = datosVacios()
    d.activos = [activo(), activo({ id: 'a2', codigo: 'U-02', placa: 'U-02' }), activo({ id: 'a3', codigo: 'U-03', placa: null })]
    d.compartimientos = [comp(), comp({ id: 'c2', activo_id: 'a2' }), comp({ id: 'c3', activo_id: 'a3', componente: 'refrigerante', intervalo_dias: 365 })]
    d.servicios = [
      serv({ fecha: '2026-10-01' }), // vence 2026-12-30: vencido
      serv({ compartimiento_id: 'c2', activo_id: 'a2', fecha: '2026-10-10' }), // vence 2027-01-08: 7 días
      serv({ compartimiento_id: 'c3', activo_id: 'a3', fecha: '2026-01-20', producto: 'REFRIGERANTE', costo_lubricante: 0 }), // vence 2027-01-20: 30 días
    ]
    const h = hechosSemana(d, 'ACME', hoy)
    expect(h.activos).toBe(3)
    expect(h.agenda.vencidos.map((x) => x.activo)).toEqual(['U-01 (AB123CD)'])
    expect(h.agenda.vencidos[0].que).toBe('Cambio de lubricante · Motor')
    expect(h.agenda.vencidos[0].costo_usd).toBe(190)
    expect(h.agenda.d7.map((x) => x.activo)).toEqual(['U-02'])
    expect(h.agenda.d15).toEqual([])
    expect(h.agenda.d30.map((x) => x.que)).toEqual(['Cambio de refrigerante · Refrigerante'])
    expect(h.costo_cambios_30d_usd).toBe(380)
    // Sin inventario no se dice "comprar todo"
    expect(h.comprar_fluidos).toEqual([])
  })
  it('lecturas atrasadas y compartimientos sin datos', () => {
    const d = datosVacios()
    d.activos = [activo({ lectura_at: '2026-12-20T12:00:00Z' }), activo({ id: 'a2', codigo: 'U-02', lectura_at: null }), activo({ id: 'a3', codigo: 'U-03', en_inactividad: true, lectura_at: null })]
    d.compartimientos = [comp({ activo_id: 'a2' })]
    const h = hechosSemana(d, 'ACME', hoy)
    expect(h.lecturas_atrasadas.map((x) => x.activo)).toEqual(['U-02 (AB123CD)', 'U-01 (AB123CD)'])
    expect(h.lecturas_atrasadas[1].dias_sin_lectura).toBe(15)
    expect(h.en_inactividad).toBe(1)
    expect(h.sin_datos).toEqual([{ activo: 'U-02 (AB123CD)', compartimiento: 'Motor', motivo: 'sin cambios registrados' }])
  })
  it('compra de fluidos contra el inventario', () => {
    const d = datosVacios()
    d.activos = [activo()]
    d.compartimientos = [comp()]
    d.servicios = [serv({ fecha: '2026-10-01' })]
    d.fluidoMovimientos = [{ id: 'm1', empresa_id: 'e', sitio_id: null, tipo: 'compra', producto: 'MOBIL DELVAC 15W-40', producto_codigo: null, unidad: 'l', cantidad: 20, costo_unitario: 5, estado: 'recibido', fecha: '2026-12-01', proveedor: null, presentacion: null, articulo_codigo: null, factura_id: null, servicio_id: null } as never]
    const h = hechosSemana(d, 'ACME', hoy)
    expect(h.comprar_fluidos).toEqual([{ producto: 'MOBIL DELVAC 15W-40', hace_falta: 38, hay: 20, comprar: 18, unidad: 'Lt' }])
  })
})

describe('números de la IA', () => {
  it('lee números en español', () => {
    expect(numerosEnTexto('Cuesta US$ 1.250,50 y son 3,5 Lt, 38 Lt el 2027-01-08')).toEqual([1250.5, 3.5, 38, 2027, 1, 8])
  })
  it('rechaza un número que no está en los hechos', () => {
    const hechos = { agenda: [{ costo_usd: 190, fecha: '2027-01-08', cantidad: 38 }], lecturas: [{ dias: 15 }] }
    expect(numerosInventados('Cambia el motor de U-01 antes del 8 de enero: 38 Lt, US$ 190. Lleva 15 días sin lectura.', hechos)).toEqual([])
    expect(numerosInventados('Ahorrarías US$ 2.400 al año', hechos)).toEqual([2400])
  })
  it('acepta los horizontes y la numeración de una lista', () => {
    expect(numerosInventados('1. En los próximos 7 días… 2. A 30 días…', {})).toEqual([])
  })
})
