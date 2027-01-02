import { describe, expect, it } from 'vitest'
import { csvContable, cuentaSugerida, resumenContable, valorizar } from './valorizacion'
import { datosVacios, type Costo, type Orden, type Servicio } from './tipos'

const base = () => {
  const d = datosVacios()
  d.sitios = [{ id: 's1', empresa_id: 'e', nombre: 'Campamento El Tigre', direccion: null, lat: null, lng: null, centro_costo: 'CC-0102' }]
  d.activos = [{ id: 'a1', codigo: 'TDA-101', sitio_id: 's1' } as never]
  d.compartimientos = [{ id: 'c1', activo_id: 'a1', componente: 'motor' } as never]
  const o: Orden = { id: 'o1', empresa_id: 'e', activo_id: 'a1', numero: 12, externa: 'HS-000124', fecha: '2027-01-02' } as Orden
  d.ordenes = [o]
  d.servicios = [{ id: 'sv1', activo_id: 'a1', orden_id: 'o1', compartimiento_id: 'c1', fecha: '2027-01-02', tipo: 'cambio', producto: 'Mobil Delvac MX 15W-40', litros: 38.5, filtros: null,
    costo_lubricante: 190.4, costo_filtros: 22, costo_mano_obra: 0, costo_otros: 0 } as unknown as Servicio]
  d.movimientos = [{ id: 'm1', neumatico_id: 'n1', orden_id: 'o1', tipo: 'rotacion', posicion: '2DE', posicion_anterior: '1D' } as never]
  d.neumaticos = [{ id: 'n1', numero: 7 } as never]
  return { d, o }
}
const mano = (x: Partial<Costo> = {}): Costo => ({ id: 'k1', activo_id: 'a1', orden_id: 'o1', fecha: '2027-01-02', cuenta: 'motor', tipo: 'mano_obra', descripcion: 'Cambio y rotación, 2 técnicos', proveedor: null, factura: null, monto: 45, km: null, horas: null, ...x } as Costo)

describe('valorización de la orden', () => {
  it('suma los materiales del servicio y la mano de obra que anota la oficina', () => {
    const { d, o } = base()
    expect(valorizar(o, d).total).toBe(212.4)
    d.costos = [mano()]
    const v = valorizar(o, d)
    expect([v.materiales, v.manoObra, v.total]).toEqual([212.4, 45, 257.4])
    expect(v.sitio?.centro_costo).toBe('CC-0102')
    expect(v.trabajos).toEqual(['Cambio de lubricante · motor (Mobil Delvac MX 15W-40, 38,5 Lt)', 'Rotación de caucho N.º 7 · 1D → 2DE'])
    expect(cuentaSugerida(v)).toBe('motor')
  })

  it('valorizada, queda en el campamento de ese momento aunque el activo se mude', () => {
    const { d, o } = base()
    d.sitios.push({ id: 's2', empresa_id: 'e', nombre: 'Patio Valencia', direccion: null, lat: null, lng: null })
    const lista = [valorizar({ ...o, valorizada_at: '2027-01-03T10:00:00Z', sitio_id: 's1' }, { ...d, activos: [{ id: 'a1', codigo: 'TDA-101', sitio_id: 's2' } as never] })]
    expect(lista[0].sitio?.nombre).toBe('Campamento El Tigre')
    expect(valorizar(o, { ...d, activos: [{ id: 'a1', codigo: 'TDA-101', sitio_id: 's2' } as never] }).sitio?.nombre).toBe('Patio Valencia')
    expect(resumenContable(lista)).toEqual([{ centro: 'Campamento El Tigre', codigo: 'CC-0102', cuenta: 'motor', materiales: 212.4, manoObra: 0, otros: 0, total: 212.4 }])
  })

  it('el CSV para contabilidad lleva solo lo valorizado, con punto y coma y coma decimal', () => {
    const { d, o } = base()
    d.costos = [mano({ descripcion: 'Taller "El Primo"; 1 h', proveedor: 'El Primo' })]
    expect(csvContable([valorizar(o, d)])).toBe('\ufeffFecha;Orden;Hoja;Activo;Centro de costo;Código contable;Cuenta;Tipo;Descripción;Monto US$\r\n')
    const csv = csvContable([valorizar({ ...o, valorizada_at: '2027-01-03', sitio_id: 's1' }, d)])
    expect(csv).toContain('2027-01-02;OS-12;HS-000124;TDA-101;Campamento El Tigre;CC-0102;Motor;Materiales;Mobil Delvac MX 15W-40 · 38,5 Lt;190,40')
    expect(csv).toContain(';Mano de obra;"Taller ""El Primo""; 1 h (El Primo)";45,00')
  })

  it('una orden de solo cauchos propone la cuenta de neumáticos', () => {
    const { d, o } = base()
    d.servicios = []
    expect(cuentaSugerida(valorizar(o, d))).toBe('neumaticos_rines')
  })
})
