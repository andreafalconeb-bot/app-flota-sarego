import { describe, expect, it } from 'vitest'
import { codigoHoja, contenidoQR, datosHoja, lecturasDeHoja, leerQR } from './hojaServicio'
import { datosVacios, type Activo, type Neumatico } from './tipos'

const activo = (x: Partial<Activo> = {}): Activo => ({
  id: '11111111-2222-4333-8444-555555555555', empresa_id: 'e', sitio_id: 's1', codigo: 'TDA-101', tipo: 'camion', marca: 'Mack', modelo: 'Granite', anio: 2019,
  placa: 'A12BC3D', serial: null, combustible: 'diesel', medidor: 'km', km_actual: 184320, horas_actual: null, lectura_at: null,
  configuracion: '2e_dual', aditivo: null, aditivo_desde: null, activo: true, notas: null,
  medidas_eje: { '1': '295/80R22.5', '2': '11R22.5', '3': '11R22.5' }, presiones_eje: { '2': 100 }, ...x,
} as Activo)
const neu = (pos: string, x: Partial<Neumatico> = {}): Neumatico => ({
  id: 'n' + pos, empresa_id: 'e', numero: 7, marca_fuego: null, marca: 'Bridgestone', modelo: null, medida: '295/80R22.5', dot: null,
  profundidad_inicial_mm: 16, presion_ideal_psi: 110, costo: null, fecha_compra: null, estado: 'montado', activo_id: '11111111-2222-4333-8444-555555555555',
  posicion: pos, montado_at: null, notas: null, ...x,
} as Neumatico)

describe('hoja de servicio', () => {
  it('numera HS-000124 y el QR se lee de vuelta', () => {
    expect(codigoHoja(124)).toBe('HS-000124')
    expect(codigoHoja(null)).toBe('')
    const a = activo()
    expect(leerQR(contenidoQR(124, a.id))).toEqual({ codigo: 'HS-000124', activoId: a.id })
    expect(leerQR(contenidoQR(null, a.id))).toEqual({ codigo: null, activoId: a.id })
    expect(leerQR('https://otra.cosa')).toBeNull()
  })

  it('arma las posiciones del activo con la presión ideal del eje y la última profundidad', () => {
    const d = datosVacios()
    d.sitios = [{ id: 's1', empresa_id: 'e', nombre: 'Patio Valencia', direccion: null, lat: null, lng: null, centro_costo: 'CC-01' }]
    d.neumaticos = [neu('1I'), neu('2IE', { id: 'n2', presion_ideal_psi: 120 })]
    d.inspecciones = [
      { id: 'i1', empresa_id: 'e', activo_id: 'x', fecha: '2026-10-01', km: null, horas: null, notas: null },
      { id: 'i2', empresa_id: 'e', activo_id: 'x', fecha: '2026-12-01', km: null, horas: null, notas: null },
    ]
    d.inspeccionNeumaticos = [
      { id: 'b', empresa_id: 'e', inspeccion_id: 'i2', neumatico_id: 'n1I', posicion: '1I', presion_psi: null, presion_ideal_psi: null, profundidades_mm: null, profundidad_min_mm: 9.5, valvula: null, observacion: null },
      { id: 'a', empresa_id: 'e', inspeccion_id: 'i1', neumatico_id: 'n1I', posicion: '1I', presion_psi: null, presion_ideal_psi: null, profundidades_mm: null, profundidad_min_mm: 11, valvula: null, observacion: null },
    ]
    const h = datosHoja(activo(), d)
    expect(h.posiciones.map((p) => p.pos)).toEqual(['1I', '1D', '2IE', '2II', '2DI', '2DE', 'R'])
    expect(h.posiciones[0]).toMatchObject({ ideal: 110, anterior: 9.5 })
    expect(h.posiciones[1].neumatico).toBeNull()
    // El eje 2 tiene presión definida en el activo: manda sobre la del neumático
    expect(h.posiciones[2].ideal).toBe(100)
    expect(h.sitio?.centro_costo).toBe('CC-01')
    // El eje 3 no existe en esta configuración: no sale su medida
    expect(h.medidas).toBe('Eje 1: 295/80R22.5 · Eje 2: 11R22.5')
    expect(h.configuracion).toBe('2 ejes, trasero dual')
  })

  it('un equipo sin cauchos y por horas no lleva posiciones', () => {
    const h = datosHoja(activo({ configuracion: 'ninguna', medidor: 'horas', horas_actual: 14210, km_actual: null }), datosVacios())
    expect(h.posiciones).toEqual([])
    expect(h.unidad).toBe('h')
    expect(h.lectura).toBe(14210)
  })

  it('la maquinaria pesada lleva horómetro y odómetro; el de su medidor es obligatorio', () => {
    const q = (x: Partial<Activo>) => lecturasDeHoja(activo(x)).map((l) => `${l.unidad}${l.obligatorio ? '!' : '?'}`)
    expect(q({ tipo: 'camion', medidor: 'km' })).toEqual(['km!'])
    expect(q({ tipo: 'camion_roquero', medidor: 'km' })).toEqual(['km!', 'h?'])
    expect(q({ tipo: 'cargador_frontal', medidor: 'horas' })).toEqual(['h!', 'km?'])
    expect(q({ tipo: 'camion', medidor: 'km_horas' })).toEqual(['km!', 'h!'])
  })
})
