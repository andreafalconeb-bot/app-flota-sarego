import { describe, expect, it } from 'vitest'
import { compararAditivo, costoPorUso, disponible, estadoBloqueo, estadoPresion, estadoProfundidad, gastoPorCuenta, marcasParaLote, condicionNeumatico, resumenInventario, claseNeumatico, profundidadMaxima, errorProfundidad, fugaLenta, presionActual, presionIdeal, presionSugerida, kgPorIndice, datosCaucho, proximoCambio, tramosConsumo, estadoLectura, DIAS_LECTURA, costoOperacion, proyeccionNeumatico, perdidaPorPresion, vidaPorPresion, evaluarMedida, parejaDual, profundidadIlogica, costoKmActivo, reconocerNaturaleza, aDolares, fijosDelActivo, completitud, calcularFlete, tasaConocida, DIAS_MES, informeMensual, limitesMes, coherenciaLectura, evaluarExpresion, esOperacion, viscosidadDe, usosDeFluidos, agruparFluidos, vidaFluido, previsionFluidos, previsionNeumaticos, usoPorDia, lecturasActivo, filtrosDePrevision, filtrosDeCompartimiento, otrosFiltrosDelActivo, alertaViaje, traccarApagado, existenciasFluidos, claveFluido, seMueve, DetectorConduccion, nivelAvisoTraccar } from './calculos'
import { aplicar } from './datos'
import { datosVacios, type FluidoMovimiento, type Activo, type Carga, type Compartimiento, type Costo, type InspeccionNeumatico, type Movimiento, type Neumatico, type Servicio } from './tipos'

const DIA = 86_400_000
const activo = (x: Partial<Activo> = {}): Activo => ({
  id: 'a1', empresa_id: 'e', sitio_id: null, codigo: 'U-01', tipo: 'camion', marca: null, modelo: null, anio: null,
  placa: null, serial: null, combustible: 'diesel', medidor: 'km', km_actual: 120000, horas_actual: null, lectura_at: null,
  configuracion: null, aditivo: null, aditivo_desde: null, activo: true, notas: null, ...x,
})
const comp = (x: Partial<Compartimiento> = {}): Compartimiento => ({
  id: 'c1', empresa_id: 'e', activo_id: 'a1', componente: 'motor', capacidad_l: 38, producto: null, intervalo_km: 10000,
  intervalo_horas: null, intervalo_dias: null, sugerido_km: null, sugerido_horas: null, sugerencia_nota: null,
  sugerido_por: null, sugerido_at: null, notas: null, ...x,
})
const serv = (x: Partial<Servicio>): Servicio => ({
  id: crypto.randomUUID(), empresa_id: 'e', activo_id: 'a1', compartimiento_id: 'c1', fecha: '2026-10-01', tipo: 'cambio',
  km: null, horas: null, producto: null, litros: null, filtros: null, costo_lubricante: 0, costo_filtros: 0,
  costo_mano_obra: 0, costo_otros: 0, notas: null, ...x,
})
const carga = (fecha: string, km: number, litros: number, x: Partial<Carga> = {}): Carga => ({
  id: crypto.randomUUID(), empresa_id: 'e', activo_id: 'a1', fecha, litros, costo_total: litros * 0.5, km, horas: null,
  tanque_lleno: true, con_aditivo: false, aditivo: null, aditivo_ml: null, proveedor: null, notas: null, ...x,
})

describe('estadoBloqueo', () => {
  const ahora = Date.parse('2026-11-23T12:00:00Z')
  const hace = (d: number) => new Date(ahora - d * DIA).toISOString()
  it('la versión gratis nunca se tranca', () => {
    expect(estadoBloqueo({ plan: 'gratis', ultimaSync: hace(90), diasBloqueo: 30, diasAviso: 7, ahora }).estado).toBe('ok')
  })
  it('avisa en los últimos días y se tranca pasado el plazo', () => {
    expect(estadoBloqueo({ plan: 'pago', ultimaSync: hace(10), diasBloqueo: 30, diasAviso: 7, ahora }).estado).toBe('ok')
    const aviso = estadoBloqueo({ plan: 'pago', ultimaSync: hace(25), diasBloqueo: 30, diasAviso: 7, ahora })
    expect(aviso.estado).toBe('aviso')
    expect(aviso.diasRestantes).toBe(5)
    expect(estadoBloqueo({ plan: 'pago', ultimaSync: hace(31), diasBloqueo: 30, diasAviso: 7, ahora }).estado).toBe('bloqueada')
  })
  it('sin copia local pide sincronizar', () => {
    expect(estadoBloqueo({ plan: 'pago', ultimaSync: null, diasBloqueo: 30, diasAviso: 7, ahora }).estado).toBe('sin_copia')
  })
})

describe('disponible', () => {
  it('lo extendido solo en la versión pago', () => {
    expect(disponible('gratis', 'combustible')).toBe(false)
    expect(disponible('pago', 'combustible')).toBe(true)
  })
  it('las alarmas solo en la versión pago', () => {
    expect(disponible('gratis', 'alarmas')).toBe(false)
    expect(disponible('pago', 'alarmas')).toBe(true)
  })
})

describe('proximoCambio', () => {
  it('calcula lo que falta para el próximo cambio', () => {
    const p = proximoCambio(comp(), activo({ km_actual: 118000 }), [serv({ km: 100000, fecha: '2026-01-01' }), serv({ km: 110000, fecha: '2026-06-01' })])
    expect(p.vence).toBe(120000)
    expect(p.restante).toBe(2000)
    expect(p.estado).toBe('ok')
  })
  it('marca próximo con menos del 10 % y vencido al pasarse', () => {
    expect(proximoCambio(comp(), activo({ km_actual: 119500 }), [serv({ km: 110000 })]).estado).toBe('proximo')
    expect(proximoCambio(comp(), activo({ km_actual: 121000 }), [serv({ km: 110000 })]).estado).toBe('vencido')
  })
  it('vence por días aunque no llegue al kilometraje', () => {
    const p = proximoCambio(comp({ intervalo_dias: 180 }), activo({ km_actual: 111000 }), [serv({ km: 110000, fecha: '2026-01-01' })], Date.parse('2026-11-23'))
    expect(p.estado).toBe('vencido')
  })
  it('sin servicios no hay datos', () => {
    expect(proximoCambio(comp(), activo(), []).estado).toBe('sin_datos')
  })
})

describe('costoPorUso', () => {
  it('divide lo gastado entre lo trabajado desde el primer servicio', () => {
    const r = costoPorUso(
      [serv({ km: 100000, costo_lubricante: 200, costo_filtros: 50 }), serv({ km: 110000, costo_lubricante: 200, costo_mano_obra: 50 })],
      activo({ km_actual: 120000 }),
    )
    expect(r?.total).toBe(500)
    expect(r?.uso).toBe(20000)
    expect(r?.porUnidad).toBeCloseTo(0.025)
  })
  it('en horas para equipos con horómetro', () => {
    const r = costoPorUso([serv({ horas: 1000, costo_lubricante: 300 })], activo({ medidor: 'horas', horas_actual: 1250, km_actual: null }))
    expect(r?.unidad).toBe('horas')
    expect(r?.porUnidad).toBeCloseTo(1.2)
  })
  it('null sin recorrido', () => {
    expect(costoPorUso([serv({ km: 120000, costo_lubricante: 100 })], activo({ km_actual: 120000 }))).toBeNull()
  })
})

describe('tramosConsumo', () => {
  it('suma las cargas parciales al tramo entre llenados completos', () => {
    const t = tramosConsumo(
      [carga('2026-01-01', 1000, 50), carga('2026-01-03', 1200, 30, { tanque_lleno: false }), carga('2026-01-05', 1500, 70)],
      'km',
    )
    expect(t).toHaveLength(1)
    expect(t[0].litros).toBe(100)
    expect(t[0].uso).toBe(500)
    expect(t[0].consumo).toBe(20)
  })
  it('ignora lo anterior al primer tanque lleno', () => {
    expect(tramosConsumo([carga('2026-01-01', 900, 10, { tanque_lleno: false }), carga('2026-01-02', 1000, 50)], 'km')).toHaveLength(0)
  })
})

describe('compararAditivo', () => {
  it('compara los 2 meses antes con el periodo con aditivo', () => {
    // Antes: 30 L/100 km. Con aditivo: 25.5 L/100 km (15 % menos)
    const cargas = [
      carga('2026-07-01', 10000, 100),
      carga('2026-07-20', 11000, 300),
      carga('2026-08-25', 12000, 300),
      carga('2026-09-05', 13000, 255, { con_aditivo: true }),
      carga('2026-09-25', 14000, 255, { con_aditivo: true }),
    ]
    const costos: Costo[] = [
      { id: 'x', empresa_id: 'e', activo_id: 'a1', fecha: '2026-08-10', cuenta: 'combustible_inyeccion', tipo: 'repuesto', descripcion: 'Inyector', proveedor: null, factura: null, monto: 400, km: null, horas: null },
      { id: 'y', empresa_id: 'e', activo_id: 'a1', fecha: '2026-09-20', cuenta: 'combustible_inyeccion', tipo: 'repuesto', descripcion: 'Filtro', proveedor: null, factura: null, monto: 100, km: null, horas: null },
    ]
    const r = compararAditivo({ cargas, costos, unidad: 'km', aditivoDesde: '2026-09-01', hoy: '2026-10-01' })
    expect(r.base.consumo).toBeCloseTo(30)
    expect(r.conAditivo.consumo).toBeCloseTo(25.5)
    expect(r.ahorro).toBeCloseTo(0.15)
    // El tramo 25/ago-5/sep cruza el inicio del aditivo: no cuenta en ninguno
    expect(r.base.tramos).toBe(2)
    expect(r.conAditivo.tramos).toBe(1)
    expect(r.litrosAhorrados).toBeCloseTo(45)
    expect(r.dineroAhorrado).toBeCloseTo(22.5)
    expect(r.inyeccionBase).toBeCloseTo(0.2)
    expect(r.inyeccionCon).toBeCloseTo(0.1)
    expect(r.ahorroInyeccion).toBeCloseTo(0.5)
  })
})

describe('neumáticos', () => {
  it('presión: 10 % baja alerta, 20 % crítico', () => {
    expect(estadoPresion(100, 105)).toBe('ok')
    expect(estadoPresion(90, 100)).toBe('alerta')
    expect(estadoPresion(80, 100)).toBe('critico')
    expect(estadoPresion(null, 100)).toBe('sin_dato')
  })
  it('profundidad: 5 mm planificar, 3 mm retirar', () => {
    expect(estadoProfundidad(8)).toBe('ok')
    expect(estadoProfundidad(5)).toBe('alerta')
    expect(estadoProfundidad(3)).toBe('critico')
  })
})

describe('gastoPorCuenta', () => {
  it('suma facturas y servicios a la cuenta de su compartimiento', () => {
    const m = gastoPorCuenta(
      [{ id: 'x', empresa_id: 'e', activo_id: 'a1', fecha: '2026-10-01', cuenta: 'frenos', tipo: 'repuesto', descripcion: 'Pastillas', proveedor: null, factura: null, monto: 180, km: null, horas: null }],
      [serv({ costo_lubricante: 100 }), serv({ compartimiento_id: 'c2', costo_lubricante: 60 })],
      [comp(), comp({ id: 'c2', componente: 'hidraulico' })],
    )
    expect(m.get('frenos')).toBe(180)
    expect(m.get('motor')).toBe(100)
    expect(m.get('hidraulico')).toBe(60)
  })
})

describe('aplicar', () => {
  it('inserta, actualiza y borra en la copia local', () => {
    let d = datosVacios()
    d = aplicar(d, { coleccion: 'activos', op: 'upsert', id: 'a1', fila: { codigo: 'U-01' } })
    d = aplicar(d, { coleccion: 'activos', op: 'upsert', id: 'a1', fila: { placa: 'A1B' } })
    expect(d.activos).toEqual([{ id: 'a1', codigo: 'U-01', placa: 'A1B' }])
    d = aplicar(d, { coleccion: 'activos', op: 'delete', id: 'a1' })
    expect(d.activos).toHaveLength(0)
  })
})

describe('marcasParaLote', () => {
  it('en serie si termina en número, respetando los ceros', () => {
    expect(marcasParaLote('tg001', 3)).toEqual(['TG001', 'TG002', 'TG003'])
    expect(marcasParaLote('A-98', 3)).toEqual(['A-98', 'A-99', 'A-100'])
  })
  it('la misma si no termina en número, y vacía si no hay marca', () => {
    expect(marcasParaLote('TGX', 2)).toEqual(['TGX', 'TGX'])
    expect(marcasParaLote(' ', 3)).toEqual([null, null, null])
    expect(marcasParaLote('TG010', 1)).toEqual(['TG010'])
  })
})

describe('datosCaucho', () => {
  it('saca medida, modelo y marca del nombre del artículo', () => {
    expect(datosCaucho({ nombre: '265/65R17 112T FR GRABBER AT GENERAL TIRE', categoria: 'GENERAL TIRE' }))
      .toMatchObject({ marca: 'GENERAL TIRE', medida: '265/65R17', modelo: '112T FR GRABBER AT' })
    expect(datosCaucho({ nombre: '275/70R22.5  PR16 HS205 (DIREC) TERRAKING RIN/Otros: 22.5', categoria: 'VARIAS MARCAS' }))
      .toMatchObject({ marca: null, medida: '275/70R22.5', modelo: 'PR16 HS205 (DIREC) TERRAKING' })
    expect(datosCaucho({ nombre: '7.50-16 10L CONVENCIONAL DIR', categoria: 'VARIAS MARCAS' }).medida).toBe('7.50-16')
    expect(datosCaucho({ nombre: 'LT315/70R17 121/118R LRD FR GRABBER X3 GENERAL TIRE', categoria: 'GENERAL TIRE' }).medida).toBe('LT315/70R17')
    expect(datosCaucho({ nombre: '31X10.50R15LT 109R DESTINATION A/T FIRESTONE', categoria: 'FIRESTONE' }).medida).toBe('31X10.50R15LT')
    expect(datosCaucho({ nombre: '295/80R22.5 152/148M TL EV600 EVERTON', categoria: 'VARIAS MARCAS' })).toMatchObject({ indice: '152/148', construccion: 'tubeless' })
  })
})

describe('condicionNeumatico', () => {
  const n = { id: 'n1', profundidad_inicial_mm: 17 }
  it('nuevo: nunca montado, con la profundidad de compra', () => {
    expect(condicionNeumatico(n, [], [])).toMatchObject({ nuevo: true, mm: 17, origen: 'compra' })
  })
  it('usado: toma la última profundidad medida, de movimiento o inspección', () => {
    const movs = [
      { neumatico_id: 'n1', tipo: 'montaje', fecha: '2026-01-10', profundidad_mm: 17, activo_id: 'a1' },
      { neumatico_id: 'n1', tipo: 'desmontaje', fecha: '2026-09-01', profundidad_mm: 11, activo_id: 'a1' },
    ]
    expect(condicionNeumatico(n, movs, [{ neumatico_id: 'n1', fecha: '2026-06-01T10:00:00Z', profundidad_min_mm: 13 }]))
      .toMatchObject({ nuevo: false, mm: 11, origen: 'movimiento', activoId: 'a1' })
    expect(condicionNeumatico(n, movs.slice(0, 1), [{ neumatico_id: 'n1', fecha: '2026-06-01T10:00:00Z', profundidad_min_mm: 13 }]))
      .toMatchObject({ nuevo: false, mm: 13, origen: 'inspeccion' })
  })
})

describe('resumenInventario', () => {
  it('agrupa el inventario por medida y marca, con nuevos, usados y renovados', () => {
    const ns = [
      { id: 'a', estado: 'inventario', medida: '295/80R22.5', marca: 'Everton' },
      { id: 'b', estado: 'inventario', medida: '295/80r22.5', marca: 'EVERTON' },
      { id: 'c', estado: 'inventario', medida: '295/80R22.5', marca: 'Evergreen', renovaciones: 1 },
      { id: 'd', estado: 'montado', medida: '295/80R22.5', marca: 'Everton' },
      { id: 'e', estado: 'inventario', medida: '11R22.5', marca: null },
    ]
    const usados = new Set(['b', 'c'])
    const r = resumenInventario(ns, (id) => claseNeumatico(ns.find((n) => n.id === id)!, { nuevo: !usados.has(id) }))
    expect(r.map((x) => x.medida)).toEqual(['11R22.5', '295/80R22.5'])
    expect(r[1].marcas).toEqual([
      { marca: 'EVERTON', nuevo: 1, usado: 1, renovado: 0, total: 2 },
      { marca: 'EVERGREEN', nuevo: 0, usado: 0, renovado: 1, total: 1 },
    ])
    expect(r[1].total).toMatchObject({ nuevo: 1, usado: 1, renovado: 1, total: 3 })
    expect(r[0].marcas[0].marca).toBe('Sin marca')
  })
})

describe('profundidadMaxima', () => {
  it('la de compra, o la de la última banda renovada', () => {
    const movs = [
      { neumatico_id: 'n1', tipo: 'reparacion', fecha: '2026-05-01', profundidad_mm: 15, motivo: 'Banda renovada (1ª vez)' },
      { neumatico_id: 'n1', tipo: 'desmontaje', fecha: '2026-09-01', profundidad_mm: 8, motivo: null },
    ]
    expect(profundidadMaxima({ id: 'n1', profundidad_inicial_mm: 17 }, movs)).toBe(17)
    expect(profundidadMaxima({ id: 'n1', profundidad_inicial_mm: 17, renovaciones: 1 }, movs)).toBe(15)
  })
  it('error si una ranura pasa la máxima', () => {
    expect(errorProfundidad([14, 15, null], 14)).toMatch(/No puede pasar de 14 mm/)
    expect(errorProfundidad([14, 12], 14)).toBeNull()
    expect(errorProfundidad([20], null)).toBeNull()
    expect(errorProfundidad([8.5, 9], null)).toMatch(/mm enteros.*8,5 mm/)
  })
})

describe('presión encontrada y dejada', () => {
  it('la actual es la dejada, o la encontrada si no se ajustó', () => {
    expect(presionActual({ presion_psi: 85, presion_dejada_psi: 110 })).toBe(110)
    expect(presionActual({ presion_psi: 105, presion_dejada_psi: null })).toBe(105)
  })
  it('fuga lenta: encontrado bajo en las 2 últimas inspecciones', () => {
    const l = (fecha: string, presion_psi: number) => ({ fecha, presion_psi, presion_ideal_psi: 110 })
    expect(fugaLenta([l('2026-11-01', 90), l('2026-11-15', 95)])).toBe(true)
    expect(fugaLenta([l('2026-11-01', 90), l('2026-11-15', 108)])).toBe(false)
    expect(fugaLenta([l('2026-11-15', 90)])).toBe(false)
  })
})

describe('presionIdeal', () => {
  it('la del activo por eje manda sobre la del neumático', () => {
    expect(presionIdeal({ presiones_eje: { '1': 105, R: 110 } }, '1', { presion_ideal_psi: 120 })).toEqual({ psi: 105, origen: 'activo' })
    expect(presionIdeal({ presiones_eje: { '1': 105 } }, '2', { presion_ideal_psi: 120 })).toEqual({ psi: 120, origen: 'fabricante' })
    expect(presionIdeal({}, '2', null)).toEqual({ psi: null, origen: null })
  })
})

describe('presionSugerida (estimación por carga)', () => {
  it('índice de carga a kg', () => {
    expect(kgPorIndice(146)).toBe(3000)
    expect(kgPorIndice(143)).toBe(2725)
  })
  it('a plena carga del índice da la presión máxima', () => {
    const r = presionSugerida({ cargaEjeKg: 6000, neumaticos: 2, dual: false, indice: '146/143', presionMaxPsi: 120 })
    expect(r.psi).toBe(120)
    expect(r.sobrecarga).toBe(false)
  })
  it('con menos carga sugiere menos presión, redondeada de 5 en 5 hacia arriba', () => {
    // 4 duales con 9000 kg: 2250 kg c/u; 143 = 2725 kg → 120 × (2250/2725)^(1/0,585) ≈ 86 → 90
    const r = presionSugerida({ cargaEjeKg: 9000, neumaticos: 4, dual: true, indice: '146/143', presionMaxPsi: 120 })
    expect(r.psi).toBe(90)
  })
  it('avisa sobrecarga y no pasa de la máxima', () => {
    const r = presionSugerida({ cargaEjeKg: 13000, neumaticos: 4, dual: true, indice: '146/143', presionMaxPsi: 120 })
    expect(r.sobrecarga).toBe(true)
    expect(r.psi).toBe(120)
  })
  it('pide el índice dual en un eje dual', () => {
    expect(presionSugerida({ cargaEjeKg: 9000, neumaticos: 4, dual: true, indice: '146', presionMaxPsi: 120 }).error).toMatch(/dual/)
  })
})

describe('lectura semanal', () => {
  const hoy = new Date('2026-11-24T12:00:00Z').getTime()
  const hace = (d: number) => new Date(hoy - d * 86_400_000).toISOString()
  it('pide lectura a los 7 días o si nunca se leyó', () => {
    expect(DIAS_LECTURA).toBe(7)
    expect(estadoLectura(activo({ lectura_at: hace(3) }), hoy)).toEqual({ estado: 'al_dia', dias: 3, faltan: 4 })
    expect(estadoLectura(activo({ lectura_at: hace(7) }), hoy).estado).toBe('pendiente')
    expect(estadoLectura(activo({ lectura_at: hace(12) }), hoy).faltan).toBe(-5)
    expect(estadoLectura(activo({ lectura_at: null }), hoy).estado).toBe('pendiente')
  })
  it('en inactividad o de baja no pide lectura', () => {
    expect(estadoLectura(activo({ lectura_at: hace(40), en_inactividad: true }), hoy).estado).toBe('inactivo')
    expect(estadoLectura(activo({ lectura_at: hace(40), activo: false }), hoy).estado).toBe('baja')
  })
  it('en inactividad el fluido vence solo por tiempo', () => {
    const a = activo({ km_actual: 105000, en_inactividad: true })
    const s = { id: 's', empresa_id: 'e', activo_id: 'a1', compartimiento_id: 'c1', tipo: 'cambio', fecha: '2026-05-01', km: 100000, horas: null } as unknown as Servicio
    const r = proximoCambio(comp({ intervalo_km: 10000, intervalo_dias: 180 }), a, [s], hoy)
    expect(r.restante).toBe(5000)
    expect(r.estado).toBe('vencido')
  })
})

describe('costo por km y proyección de neumáticos', () => {
  const neu = (x: Partial<Neumatico> = {}): Neumatico => ({
    id: 'n1', empresa_id: 'e', marca_fuego: null, marca: null, modelo: null, medida: null, dot: null,
    profundidad_inicial_mm: 16, presion_ideal_psi: null, costo: 450, fecha_compra: null, estado: 'montado',
    activo_id: 'a1', posicion: '1I', montado_at: '2026-06-01', km_montaje: 100000, horas_montaje: null, notas: null, ...x,
  })
  const mov = (x: Partial<Movimiento>): Movimiento => ({
    id: crypto.randomUUID(), empresa_id: 'e', neumatico_id: 'n1', tipo: 'montaje', activo_id: 'a1', posicion: '1I',
    posicion_anterior: null, fecha: '2026-06-01', km: 100000, horas: null, profundidad_mm: 16, motivo: null, ...x,
  })
  const base = () => {
    const d = datosVacios()
    d.activos = [activo({ km_actual: 124000, lectura_at: '2026-11-01T10:00:00Z' })]
    d.neumaticos = [neu()]
    d.movimientos = [mov({})]
    d.inspecciones = [
      { id: 'i1', empresa_id: 'e', activo_id: 'a1', fecha: '2026-08-01T10:00:00Z', km: 110000, horas: null, notas: null },
      { id: 'i2', empresa_id: 'e', activo_id: 'a1', fecha: '2026-10-01T10:00:00Z', km: 120000, horas: null, notas: null },
    ]
    const med = (id: string, inspeccion_id: string, mm: number): InspeccionNeumatico => ({
      id, empresa_id: 'e', inspeccion_id, neumatico_id: 'n1', posicion: '1I', presion_psi: null, presion_ideal_psi: null,
      profundidades_mm: [mm], profundidad_min_mm: mm, valvula: 'ok', observacion: null,
    })
    d.inspeccionNeumaticos = [med('m1', 'i1', 13), med('m2', 'i2', 11)]
    return d
  }

  it('proyecta por regla de tres hasta 1,5 mm', () => {
    const { proyeccion: p } = proyeccionNeumatico(neu(), base(), '2026-11-27')
    expect(p).not.toBeNull()
    expect(p!.porMm).toBe(4000) // 20.000 km / 5 mm
    expect(p!.vidaTotal).toBe(58000) // (16 − 1,5) × 4.000
    expect(p!.restante).toBe(38000) // (11 − 1,5) × 4.000
    expect(p!.lecturaRetiro).toBe(158000)
    expect(p!.restanteHoy).toBe(34000)
    expect(p!.mmHoy).toBe(10)
    expect(p!.costoPorUnidad).toBeCloseTo(450 / 14.5 / 4000, 8)
    expect(p!.preliminar).toBe(false) // 5 mm medidos
    expect(p!.fechaRetiro).toBe('2027-08-18') // 34.000 km a 4.000 km en 31 días
  })

  it('no cuenta lo que pasó entre un desmontaje y el montaje siguiente', () => {
    const d = base()
    d.movimientos.push(
      mov({ tipo: 'desmontaje', fecha: '2026-10-02', km: 120000, profundidad_mm: 11 }),
      mov({ tipo: 'montaje', fecha: '2026-10-20', km: 130000, profundidad_mm: 11 }),
    )
    expect(proyeccionNeumatico(neu(), d).proyeccion!.porMm).toBe(4000)
  })

  it('pide desgaste medido antes de proyectar', () => {
    const d = base()
    d.inspeccionNeumaticos = d.inspeccionNeumaticos.slice(0, 0)
    const r = proyeccionNeumatico(neu(), d)
    expect(r.proyeccion).toBeNull()
    expect(r.motivo).toMatch(/al menos 2 mm/)
  })

  it('una banda renovada sin desgaste propio usa la tasa de la anterior y no tiene costo por km', () => {
    const d = base()
    d.movimientos.push(
      mov({ tipo: 'desmontaje', fecha: '2026-10-02', km: 120000, profundidad_mm: 11 }),
      mov({ tipo: 'reparacion', activo_id: null, fecha: '2026-10-10', km: null, profundidad_mm: 14, motivo: 'Banda renovada (1ª vez)' }),
    )
    const n = neu({ renovaciones: 1, estado: 'inventario', activo_id: null })
    const p = proyeccionNeumatico(n, d).proyeccion!
    expect(p.tasaBandaAnterior).toBe(true)
    expect(p.mmNuevo).toBe(14)
    expect(p.vidaTotal).toBe(50000)
    expect(p.costoPorUnidad).toBeNull()
  })

  it('costo por km del activo con todos sus rubros', () => {
    const d = base()
    d.combustible = [carga('2026-09-01', 115000, 400, { costo_total: 200 })]
    d.servicios = [serv({ fecha: '2026-09-15', km: 117000, costo_lubricante: 100 })]
    d.costos = [{ id: 'k1', empresa_id: 'e', activo_id: 'a1', fecha: '2026-10-10', cuenta: 'frenos', tipo: 'repuesto', descripcion: 'Pastillas', proveedor: null, factura: null, monto: 300, km: null, horas: null }]
    const c = costoOperacion(d.activos[0], d, '2026-07-01', '2026-11-27')!
    expect(c.uso).toBe(24000) // 124.000 − 100.000 (última lectura antes del periodo)
    const llanta = (450 / 14.5) * 5
    expect(c.total).toBeCloseTo(200 + 100 + 300 + llanta, 6)
    expect(c.porUnidad).toBeCloseTo((600 + llanta) / 24000, 8)
    expect(c.partes.map((p) => p.rubro)).toEqual(['combustible', 'fluidos', 'neumaticos', 'mantenimiento'])
  })

  it('curva TMC de vida según la presión', () => {
    expect(vidaPorPresion(1)).toBe(1)
    expect(vidaPorPresion(0.9)).toBeCloseTo(0.88, 6)
    expect(vidaPorPresion(0.8)).toBeCloseTo(0.7, 6)
    expect(vidaPorPresion(0.95)).toBeCloseTo(0.94, 6)
    expect(vidaPorPresion(1.1)).toBeCloseTo(1 / 1.05, 6)
    expect(vidaPorPresion(0.3)).toBeCloseTo(0.34, 6)
  })

  it('dinero perdido por presión: desgaste de más y combustible', () => {
    const d = base()
    d.inspeccionNeumaticos[0] = { ...d.inspeccionNeumaticos[0], presion_psi: 80, presion_dejada_psi: 100, presion_ideal_psi: 100 }
    d.inspeccionNeumaticos[1] = { ...d.inspeccionNeumaticos[1], presion_psi: 90, presion_dejada_psi: 100, presion_ideal_psi: 100 }
    d.combustible = [carga('2026-09-01', 115000, 400, { costo_total: 240 })] // 240 / 24.000 km = 0,01 por km
    const r = perdidaPorPresion(d, null, '2026-11-27').get('a1')!
    const porKm = 450 / 14.5 / 4000
    expect(r.tramos.map((t) => t.presionRodada)).toEqual([80, 95]) // 1º sin presión anterior; 2º promedio de 100 dejada y 90 encontrada
    expect(r.tramos[0].dinero).toBeCloseTo(porKm * 10000 * (1 / 0.7 - 1), 6)
    expect(r.tramos[1].dinero).toBeCloseTo(porKm * 10000 * (1 / 0.94 - 1), 6)
    expect(r.combustible).toBeCloseTo(0.01 * 10000 * 0.5 * 0.005, 6) // 5 % bajo en 10.000 km
    expect(r.total).toBeCloseTo(r.desgaste + r.combustible, 6)
  })

  it('evalúa la medida en la inspección y avisa', () => {
    const d = base()
    const ev = (ranuras: (number | null)[], lectura = 124000, mmPareja?: number) =>
      evaluarMedida({ n: d.neumaticos[0], activo: d.activos[0], d, lectura, ranuras, mmPareja, hoy: '2026-11-27' })
    const normal = ev([10, 10, 10.5])
    expect(normal.previa).toMatchObject({ mm: 11, lectura: 120000 })
    expect(normal.tramo).toMatchObject({ uso: 4000, mm: 1, porMm: 4000 })
    expect(normal.ahora!.porMm).toBe(4000) // 24.000 km / 6 mm
    expect(normal.alertas).toEqual([])
    expect(ev([8, 8, 8]).alertas.map((a) => a.tipo)).toEqual(['acelerado']) // 4.000 km en 3 mm
    expect(ev([12, 12, 12]).alertas.map((a) => a.tipo)).toContain('sube')
    expect(ev([11.2, 11.2, 11.2]).alertas.map((a) => a.tipo)).toEqual(['sube']) // cualquier valor mayor que 11 mm
    expect(ev([11, 11, 11]).alertas).toEqual([])
    expect(ev([11, 9, 10]).alertas.map((a) => a.tipo)).toContain('irregular')
    expect(ev([10, 10, 10], 124000, 6).alertas.map((a) => a.tipo)).toEqual(['duales'])
    expect(ev([1.5]).alertas.map((a) => a.tipo)).toContain('remanente')
  })

  it('alarma de profundidad ilógica hasta que una medida nueva la corrija', () => {
    const d = base()
    expect(profundidadIlogica(d.neumaticos[0], d)).toBeNull()
    d.inspecciones.push({ id: 'i3', empresa_id: 'e', activo_id: 'a1', fecha: '2026-11-10T10:00:00Z', km: 122000, horas: null, notas: null })
    d.inspeccionNeumaticos.push({ ...d.inspeccionNeumaticos[1], id: 'm3', inspeccion_id: 'i3', profundidad_min_mm: 12 })
    expect(profundidadIlogica(d.neumaticos[0], d)).toMatchObject({ mm: 12, anterior: 11 })
    d.inspecciones.push({ id: 'i4', empresa_id: 'e', activo_id: 'a1', fecha: '2026-11-20T10:00:00Z', km: 123000, horas: null, notas: null })
    d.inspeccionNeumaticos.push({ ...d.inspeccionNeumaticos[1], id: 'm4', inspeccion_id: 'i4', profundidad_min_mm: 10.5 })
    expect(profundidadIlogica(d.neumaticos[0], d)).toBeNull()
  })

  it('costo por km proyectado del activo', () => {
    const d = base()
    d.compartimientos = [comp({ intervalo_km: 10000 })]
    d.servicios = [
      serv({ fecha: '2026-06-15', km: 105000, costo_lubricante: 200 }),
      serv({ fecha: '2026-09-15', km: 112000, costo_lubricante: 250 }), // el real fue de 7.000 km
    ]
    d.combustible = [carga('2026-09-01', 115000, 400, { costo_total: 240 })]
    const c = costoKmActivo(d.activos[0], d, '2026-11-27')
    const linea = (r: string) => c.lineas.filter((l) => l.rubro === r)
    expect(linea('neumaticos')[0].porUnidad).toBeCloseTo(450 / 58000, 8) // costo ÷ vida proyectada
    expect(linea('aceites')[0].porUnidad).toBeCloseTo(250 / 7000, 8) // último cambio ÷ intervalo real
    expect(linea('combustible')[0].porUnidad).toBeCloseTo(240 / 24000, 8)
    expect(c.porUnidad).toBeCloseTo(450 / 58000 + 250 / 7000 + 240 / 24000, 8)
    expect(c.faltan).toEqual([])
  })

  it('reconoce gastos fortuitos y los deja fuera del costo por km', () => {
    expect(reconocerNaturaleza('Espejo retrovisor dañado').naturaleza).toBe('fortuito')
    expect(reconocerNaturaleza('Reparación por choque en la Panamericana').motivo).toBe('choque o accidente')
    expect(reconocerNaturaleza('Faro delantero roto').naturaleza).toBe('fortuito')
    expect(reconocerNaturaleza('Latonería y pintura puerta').naturaleza).toBe('fortuito')
    expect(reconocerNaturaleza('Le robaron la batería').naturaleza).toBe('fortuito')
    expect(reconocerNaturaleza('Cambio de pastillas de freno').naturaleza).toBe('uso')
    expect(reconocerNaturaleza('Filtro de aire y aceite').naturaleza).toBe('uso')
    expect(reconocerNaturaleza('Bombillo de faro quemado').naturaleza).toBe('uso')
    // Daños de neumáticos y rines rodando: realidad de la operación, no accidente
    expect(reconocerNaturaleza('Reparación de caucho por impacto').naturaleza).toBe('uso')
    expect(reconocerNaturaleza('Rin golpeado por un hueco').naturaleza).toBe('uso')
    expect(reconocerNaturaleza('Parche por corte en la banda', 'neumaticos_rines').naturaleza).toBe('uso')
    expect(reconocerNaturaleza('Golpe en el flanco', 'neumaticos_rines').naturaleza).toBe('uso')
    // Robo o choque siguen siendo fortuitos, aunque sea un caucho
    expect(reconocerNaturaleza('Le robaron el caucho de repuesto').naturaleza).toBe('fortuito')
    expect(reconocerNaturaleza('Cauchos dañados en el choque').naturaleza).toBe('fortuito')
    const d = base()
    const k = (id: string, descripcion: string, monto: number, naturaleza: Costo['naturaleza'] = null): Costo => ({ id, empresa_id: 'e', activo_id: 'a1', fecha: '2026-10-10', cuenta: 'carroceria', tipo: 'repuesto', descripcion, proveedor: null, factura: null, monto, km: null, horas: null, naturaleza })
    d.costos = [k('1', 'Pastillas', 100), k('2', 'Espejo retrovisor dañado', 80), k('3', 'Puerta abollada', 500, 'uso')]
    const op = costoOperacion(d.activos[0], d, '2026-07-01', '2026-11-27')!
    expect(op.fortuito).toBe(80)
    expect(op.partes.find((p) => p.rubro === 'mantenimiento')!.monto).toBe(600) // la elección guardada manda
    const km = costoKmActivo(d.activos[0], d, '2026-11-27')
    expect(km.fortuitos.map((c) => c.id)).toEqual(['2'])
  })

  it('todo en dólares: Bs ÷ tasa BCV del día de la factura', () => {
    expect(aDolares(36500, 36.5)).toBe(1000)
    expect(aDolares(100, 0)).toBeNull()
    const d = base()
    d.costos = [{ id: 'k', empresa_id: 'e', activo_id: 'a1', fecha: '2026-11-20', cuenta: 'frenos', tipo: 'repuesto', descripcion: 'x', proveedor: null, factura: null, monto: 10, km: null, horas: null, monto_bs: 450, tasa_bcv: 45 }]
    expect(tasaConocida(d, '2026-11-25')).toEqual({ tasa: 45, fecha: '2026-11-20' })
    expect(tasaConocida(d, '2026-11-19')).toBeNull()
  })

  it('costo por km completo: fijos, depreciación, indirectos y km cargado', () => {
    const d = base()
    d.activos[0] = { ...d.activos[0], valor_reposicion_usd: 120000, valor_residual_usd: 30000, vida_util_anios: 10, pct_retorno_vacio: 40 }
    const fijo = (id: string, activo_id: string | null, concepto: 'chofer' | 'oficina', monto_mensual: number) => ({ id, empresa_id: 'e', activo_id, concepto, descripcion: null, monto_mensual, desde: '2026-01-01', hasta: null })
    d.costosFijos = [fijo('f1', 'a1', 'chofer', 800), fijo('f2', null, 'oficina', 400), { ...fijo('f3', 'a1', 'chofer', 999), hasta: '2026-03-01' }]
    const f = fijosDelActivo(d.activos[0], d, '2026-11-27')
    expect(f.fijos.map((x) => x.mensual)).toEqual([800]) // el terminado no cuenta
    expect(f.depreciacion!.mensual).toBe(750) // (120.000 − 30.000) ÷ 120 meses
    expect(f.indirecto!.mensual).toBe(400) // único activo: todo el indirecto
    const sinFijos = costoKmActivo(d.activos[0], d, '2026-11-27')
    const c = costoKmActivo(d.activos[0], d, '2026-11-27', { completo: true })
    const usoMes = (4000 / 31) * DIAS_MES
    expect(c.usoMes).toBeCloseTo(usoMes, 6)
    expect(c.porUnidad - sinFijos.porUnidad).toBeCloseTo((800 + 750 + 400) / usoMes, 8)
    expect(c.porUnidadCargado).toBeCloseTo(c.porUnidad / 0.6, 8)
    expect(sinFijos.lineas.some((l) => l.rubro === 'fijos')).toBe(false) // gratis: no suma fijos
  })

  it('completitud del costo por km', () => {
    const d = base()
    const c = completitud(d.activos[0], d)
    expect(c.items.find((i) => i.clave === 'lecturas')!.listo).toBe(true)
    expect(c.items.find((i) => i.clave === 'chofer')!.listo).toBe(false)
    expect(c.pct).toBeGreaterThan(0)
    expect(c.pct).toBeLessThan(100)
  })

  it('calculadora de flete', () => {
    const r = calcularFlete(0.5, 3100, { kmIda: 500, kmVacio: 500, peajes: 20, viaticos: 30, diasEspera: 2, margen: 0.2 })
    expect(r.rodar).toBe(500)
    expect(r.espera).toBeCloseTo((3100 / DIAS_MES) * 2, 6)
    expect(r.costo).toBeCloseTo(550 + (3100 / DIAS_MES) * 2, 6)
    expect(r.precio).toBeCloseTo(r.costo / 0.8, 6)
    expect(r.porKmCargado).toBeCloseTo(r.precio / 500, 6)
  })

  it('informe mensual', () => {
    expect(limitesMes('2026-02')).toEqual({ desde: '2026-02-01', hasta: '2026-02-28' })
    const d = base()
    d.lecturas = [
      { id: 'l1', empresa_id: 'e', activo_id: 'a1', fecha: '2026-10-31', km: 121000, horas: null, notas: null },
      { id: 'l2', empresa_id: 'e', activo_id: 'a1', fecha: '2026-11-30', km: 125000, horas: null, notas: null },
    ]
    d.combustible = [carga('2026-11-10', 122000, 400, { costo_total: 300 })]
    d.costos = [
      { id: 'k1', empresa_id: 'e', activo_id: 'a1', fecha: '2026-11-12', cuenta: 'frenos', tipo: 'repuesto', descripcion: 'Pastillas', proveedor: null, factura: null, monto: 100, km: null, horas: null },
      { id: 'k2', empresa_id: 'e', activo_id: 'a1', fecha: '2026-11-15', cuenta: 'carroceria', tipo: 'repuesto', descripcion: 'Espejo retrovisor roto', proveedor: null, factura: null, monto: 80, km: null, horas: null },
    ]
    const inf = informeMensual(d, '2026-11', { hoy: '2026-11-30' })
    const f = inf.filas[0]
    expect(f.uso).toBe(4000) // 125.000 − 121.000
    expect(f.rubros.combustible).toBe(300)
    expect(f.rubros.mantenimiento).toBe(100)
    expect(f.fortuito).toBe(80) // aparte
    expect(f.porUnidad).toBeCloseTo(400 / 4000, 8)
    expect(inf.flota.porKm).toBeCloseTo(0.1, 8)
    expect(inf.alertas.some((a) => a.texto.includes('fortuitos'))).toBe(true)
  })

  it('una lectura nueva tiene que cuadrar con las anteriores y las posteriores', () => {
    const p = [{ fecha: '2026-10-01', valor: 120000 }, { fecha: '2026-11-20', valor: 124000 }]
    expect(coherenciaLectura(p, '2026-11-25', 125000, 'km')).toBeNull()
    expect(coherenciaLectura(p, '2026-11-01', 122000, 'km')).toBeNull() // entre las dos
    expect(coherenciaLectura(p, '2026-11-25', 123000, 'km')).toMatch(/ya marcaba 124\.000 km/)
    expect(coherenciaLectura(p, '2026-11-01', 126000, 'km')).toMatch(/marcaba 124\.000 km, menos/)
  })

  it('operaciones en los campos numéricos', () => {
    expect(evaluarExpresion('+350/1.16*.4')).toBeCloseTo(120.6897, 4) // la factura sin IVA × 0,4 kg
    expect(evaluarExpresion('=350/1,16*0,4')).toBeCloseTo(120.6897, 4)
    expect(evaluarExpresion('(100+50)*2')).toBe(300)
    expect(evaluarExpresion('2x3')).toBe(6)
    expect(evaluarExpresion('-5+10')).toBe(5)
    expect(evaluarExpresion('10/0')).toBeNull()
    expect(evaluarExpresion('alert(1)')).toBeNull()
    expect(evaluarExpresion('3*')).toBeNull()
    expect(esOperacion('350')).toBe(false)
    expect(esOperacion('-5')).toBe(false)
    expect(esOperacion('+350/1.16')).toBe(true)
  })

  it('el símbolo % no cambia el número', async () => {
    const { num } = await import('../components/ui')
    expect(num('50%')).toBe(50)
    expect(num('50 %')).toBe(50)
    expect(num('abc')).toBeNull()
  })

  it('viscosidad leída del nombre del producto', () => {
    expect(viscosidadDe('MOBIL DELVAC MX 15W40')).toBe('SAE 15W-40')
    expect(viscosidadDe('Shell Spirax S2 A 80W-90')).toBe('SAE 80W-90')
    expect(viscosidadDe('SHELL TELLUS S2 MX 68')).toBeNull() // sin VG ni AW no se adivina
    expect(viscosidadDe('Hidráulico AW 68')).toBe('ISO VG 68')
    expect(viscosidadDe('ISO VG 46')).toBe('ISO VG 46')
    expect(viscosidadDe('SHELL GADUS S2 V220 2')).toBeNull()
    expect(viscosidadDe('Grasa EP2 litio')).toBe('NLGI 2')
    expect(viscosidadDe('Grasa NLGI 2')).toBe('NLGI 2')
    expect(viscosidadDe('Aceite SAE 50')).toBe('SAE 50')
    expect(viscosidadDe('Liquido de frenos DOT 4')).toBe('DOT 4')
  })

  it('acumulado de lubricantes y grasa', () => {
    const d = base()
    d.compartimientos = [comp({ id: 'c1', componente: 'motor' }), comp({ id: 'c2', componente: 'engrase' })]
    d.servicios = [
      serv({ fecha: '2026-11-01', compartimiento_id: 'c1', producto: 'MOBIL DELVAC MX 15W40', producto_codigo: 'M1', litros: 38, costo_lubricante: 190, costo_filtros: 40 }),
      serv({ fecha: '2026-11-10', compartimiento_id: 'c1', tipo: 'relleno', producto: 'Castrol CRB 15W-40', litros: 4, costo_lubricante: 22 }),
      serv({ fecha: '2026-11-15', compartimiento_id: 'c2', producto: 'SHELL GADUS S460', litros: 0.4, costo_lubricante: 8 }),
      serv({ fecha: '2026-11-15', compartimiento_id: 'c1', tipo: 'filtro', costo_filtros: 30 }),
    ]
    const usos = usosDeFluidos(d, '2026-11-01', '2026-11-30', [{ codigo: 'M1', marca: 'Mobil', nombre: 'MOBIL DELVAC MX 15W40', categoria: 'Motor' }])
    expect(usos).toHaveLength(3) // el de solo filtro no es lubricante
    const porTipo = agruparFluidos(usos, 'tipo')
    expect(porTipo.map((g) => [g.clave, g.litros, g.kilos, g.costo])).toEqual([['Motor', 42, 0, 212], ['Grasa', 0, 0.4, 8]])
    const porVisc = agruparFluidos(usos, 'viscosidad')
    expect(porVisc[0]).toMatchObject({ clave: 'SAE 15W-40', litros: 42 }) // Mobil y Castrol juntos
    expect(agruparFluidos(usos, 'marca').map((g) => g.clave)).toEqual(['MOBIL', 'CASTROL', 'SHELL'])
    expect(usos.find((u) => u.marca === 'MOBIL')!.costo).toBe(190) // sin los filtros
  })

  it('vida útil del lubricante y previsión de cambios', () => {
    const d = base() // trabaja 4.000 km en 31 días (~129 km/día) y marca 124.000 km
    d.compartimientos = [comp({ id: 'c1', componente: 'motor', intervalo_km: 10000, capacidad_l: 38, producto: 'MOBIL DELVAC MX 15W40' })]
    d.servicios = [serv({ fecha: '2026-10-05', compartimiento_id: 'c1', km: 118000, litros: 38, costo_lubricante: 190 })]
    const v = vidaFluido(d.compartimientos[0], d.activos[0], d, '2026-11-27')!
    expect(v.pct).toBeCloseTo(0.4, 6) // le quedan 4.000 de 10.000 km
    expect(v.fecha).toBe('2026-12-28') // 4.000 km a ~129 km/día = 31 días
    expect(previsionFluidos(d, 30, '2026-11-27').necesidades).toEqual([]) // todavía no le toca
    const n = previsionFluidos(d, 60, '2026-11-27').necesidades
    expect(n).toHaveLength(1)
    expect(n[0]).toMatchObject({ clase: 'cambio', veces: 1, cantidad: 38, costo: 190, unidad: 'Lt', fecha: '2026-12-28' })
    // Los filtros del compartimiento entran en la compra
    d.filtros = [
      { id: 'f1', empresa_id: 'e', activo_id: 'a1', compartimiento_id: 'c1', tipo: 'aceite', marca: 'Fleetguard', referencia: 'LF9009', cantidad: 1, notas: null },
      { id: 'f2', empresa_id: 'e', activo_id: 'a1', compartimiento_id: 'c1', tipo: 'combustible_primario', marca: 'Fleetguard', referencia: 'FS1000', cantidad: 2, notas: null },
    ]
    // El de combustible está mal anotado en Motor: se cuenta igual, como "otro filtro" que va con el motor
    expect(filtrosDePrevision(n, d.filtros, d.compartimientos).map((f) => [f.referencia, f.cantidad])).toEqual([['FS1000', 2], ['LF9009', 1]])
    expect(filtrosDeCompartimiento(d.filtros, d.compartimientos[0]).map((f) => f.referencia)).toEqual(['LF9009'])
    expect(otrosFiltrosDelActivo(d.filtros, d.compartimientos, 'a1').map((f) => f.referencia)).toEqual(['FS1000'])
    // Un filtro de aire en "otros" no va en la compra del cambio de motor
    d.filtros.push({ id: 'f3', empresa_id: 'e', activo_id: 'a1', compartimiento_id: null, tipo: 'aire_primario', marca: 'Donaldson', referencia: 'P527682', cantidad: 1, notas: null })
    expect(filtrosDePrevision(n, d.filtros, d.compartimientos).map((f) => f.referencia)).not.toContain('P527682')
  })

  it('previsión de neumáticos contra el stock', () => {
    const d = base()
    d.neumaticos = [neu({ medida: '295/80R22.5' }), neu({ id: 'n2', medida: '295/80r22.5', estado: 'inventario', activo_id: null, posicion: null })]
    const pos = () => ['1I', '1D']
    // En 30 días no llega a 1,5 mm (le quedan ~34.000 km); la 1D está vacía
    let r = previsionNeumaticos(d, 30, '2026-11-27', pos)
    expect(r.necesidades.map((x) => [x.posicion, x.motivo])).toEqual([['1D', 'vacia']])
    expect(r.stock).toEqual([{ medida: '295/80R22.5', necesarios: 1, nuevos: 1, usados: 0, faltan: 0 }])
    // En 300 días también llega al remanente: hacen falta 2 y hay 1
    r = previsionNeumaticos(d, 300, '2026-11-27', pos)
    expect(r.stock[0]).toMatchObject({ necesarios: 2, nuevos: 1, faltan: 1 })
    // La posición vacía toma la medida definida para su eje
    d.activos[0] = { ...d.activos[0], medidas_eje: { '1': '11r22.5' } }
    r = previsionNeumaticos(d, 30, '2026-11-27', pos)
    expect(r.necesidades.find((x) => x.motivo === 'vacia')!.medida).toBe('11R22.5')
    // Un activo sin ningún neumático registrado no cuenta como vacío
    d.activos.push(activo({ id: 'a2', codigo: 'U-02' }))
    r = previsionNeumaticos(d, 30, '2026-11-27', pos)
    expect(r.sinNeumaticos.map((a) => a.codigo)).toEqual(['U-02'])
    expect(r.necesidades.every((x) => x.activo.id === 'a1')).toBe(true)
  })

  it('el estado inicial no es una lectura y las lecturas imposibles no se proyectan (casos SA003 y sa001)', () => {
    // SA003: "Anotar el estado actual" guardó km de cambios viejos con la fecha de hoy
    const d = base()
    d.activos = [activo({ id: 'a1', codigo: 'SA003', km_actual: 135000, lectura_at: '2026-12-04T21:16:14Z' })]
    d.movimientos = []
    d.inspecciones = []
    d.inspeccionNeumaticos = []
    d.lecturas = [{ id: 'l1', empresa_id: 'e', activo_id: 'a1', fecha: '2026-11-25T21:48:14Z', km: 125000, horas: null, notas: null }]
    d.compartimientos = [comp({ id: 'c1', componente: 'motor', intervalo_km: 10000, capacidad_l: 20 })]
    d.servicios = [
      serv({ fecha: '2026-11-25', km: 5000, compartimiento_id: 'c9', notas: 'Estado inicial (aproximado): último cambio antes de usar la app' }),
      serv({ fecha: '2026-11-26', km: 125000, compartimiento_id: 'c1', litros: 20, costo_lubricante: 200 }),
    ]
    expect(lecturasActivo(d.activos[0], d).map((p) => p.valor)).toEqual([125000, 125000, 135000]) // sin el 5.000
    expect(usoPorDia(lecturasActivo(d.activos[0], d))).toBeCloseTo(10000 / 9, 6) // ~1.111 km/día, no 14.444
    const r = previsionFluidos(d, 30, '2026-12-07').necesidades.filter((x) => x.clase === 'cambio')
    expect(r[0].veces).toBeLessThanOrEqual(4) // antes daba 44
    // sa001: lecturas que dan ~2.900 km por día no son creíbles: no se proyecta, se avisa
    const e = base()
    e.activos = [activo({ id: 'a1', codigo: 'sa001', km_actual: 205000, lectura_at: '2026-12-02T21:46:06Z' })]
    e.movimientos = []
    e.inspecciones = []
    e.inspeccionNeumaticos = []
    e.lecturas = [
      { id: 'l1', empresa_id: 'e', activo_id: 'a1', fecha: '2026-11-23T22:26:15Z', km: 178549, horas: null, notas: null },
      { id: 'l2', empresa_id: 'e', activo_id: 'a1', fecha: '2026-11-29T20:41:45Z', km: 196000, horas: null, notas: null },
    ]
    e.compartimientos = [comp({ id: 'c1', componente: 'motor', intervalo_km: 6000, capacidad_l: 10, intervalo_dias: null })]
    e.servicios = [serv({ fecha: '2026-11-30', km: 200001, compartimiento_id: 'c1', litros: 10, costo_lubricante: 100 })]
    expect(usoPorDia(lecturasActivo(e.activos[0], e))).toBeNull()
    const f = previsionFluidos(e, 30, '2026-12-07')
    expect(f.necesidades.filter((x) => x.clase === 'cambio')).toEqual([])
    expect(f.sinDatos[0].motivo).toMatch(/no es creíble/)
  })

  it('pareja dual', () => {
    expect(parejaDual('2IE')).toBe('2II')
    expect(parejaDual('3DE')).toBe('3DI')
    expect(parejaDual('1I')).toBeNull()
  })

  it('sin recorrido en el periodo no hay costo por km', () => {
    const d = base()
    expect(costoOperacion(d.activos[0], d, '2026-11-15', '2026-11-27')).toBeNull()
  })
})

describe('traccarApagado (portal del chofer)', () => {
  const ahora = new Date('2026-12-31T20:00:00Z')
  const recien = new Date('2026-12-31T19:59:30Z')
  it('sin viaje o sin consulta reciente no acusa', () => {
    expect(traccarApagado(null, recien, ahora)).toBeNull()
    expect(traccarApagado({ inicio: '2026-12-31T19:00:00Z', ultima_posicion_at: null }, new Date('2026-12-31T19:50:00Z'), ahora)).toBeNull()
    expect(traccarApagado({ inicio: '2026-12-31T19:00:00Z', ultima_posicion_at: null }, null, ahora)).toBeNull()
  })
  it('espera la primera posición unos minutos', () => {
    expect(traccarApagado({ inicio: '2026-12-31T19:58:00Z', ultima_posicion_at: null }, recien, ahora)).toBeNull()
    expect(traccarApagado({ inicio: '2026-12-31T19:55:00Z', ultima_posicion_at: null }, recien, ahora)).toBe('sin_inicio')
  })
  it('avisa si dejan de llegar', () => {
    expect(traccarApagado({ inicio: '2026-12-31T19:00:00Z', ultima_posicion_at: '2026-12-31T19:54:00Z' }, recien, ahora)).toBeNull()
    expect(traccarApagado({ inicio: '2026-12-31T19:00:00Z', ultima_posicion_at: '2026-12-31T19:50:00Z' }, recien, ahora)).toBe('sin_senal')
  })
})

describe('alertaViaje (rastreo GPS)', () => {
  const ahora = new Date('2026-12-31T20:00:00Z')
  it('sin aviso si está cerrado o va bien', () => {
    expect(alertaViaje({ inicio: '2026-12-31T10:00:00Z', fin: '2026-12-31T12:00:00Z', ultima_posicion_at: null }, ahora)).toBeNull()
    expect(alertaViaje({ inicio: '2026-12-31T18:00:00Z', fin: null, ultima_posicion_at: '2026-12-31T19:55:00Z' }, ahora)).toBeNull()
  })
  it('avisa si lleva más de 16 h abierto', () => {
    expect(alertaViaje({ inicio: '2026-12-31T02:00:00Z', fin: null, ultima_posicion_at: '2026-12-31T19:59:00Z' }, ahora)).toMatch(/olvidó/)
  })
  it('avisa si no llegan posiciones', () => {
    expect(alertaViaje({ inicio: '2026-12-31T15:00:00Z', fin: null, ultima_posicion_at: null }, ahora)).toBe('No llegan posiciones')
    expect(alertaViaje({ inicio: '2026-12-31T12:00:00Z', fin: null, ultima_posicion_at: '2026-12-31T16:00:00Z' }, ahora)).toMatch(/Sin posiciones hace 4 h/)
  })
})

describe('sinMarcaDistribuidor', () => {
  it('cambia el nombre del distribuidor en los mensajes de la base', async () => {
    const { sinMarcaDistribuidor } = await import('../components/ui')
    expect(sinMarcaDistribuidor('La versión gratis de Flota SAREGO admite hasta 10 activos. Pídele a SAREGO la versión completa.'))
      .toBe('La versión gratis de Cuídalo IA admite hasta 10 activos. Pídele a tu distribuidor la versión completa.')
    expect(sinMarcaDistribuidor('Ese dato lo cambia SAREGO')).toBe('Ese dato lo cambia tu distribuidor')
    expect(sinMarcaDistribuidor('Esta empresa todavía no está ligada a SAREGO para los análisis de aceite. Pídeselo a tu ingeniero de SAREGO.'))
      .toBe('Esta empresa todavía no está ligada a tu distribuidor para los análisis de aceite. Pídeselo a tu distribuidor.')
  })
})

describe('emergencias y conducción', () => {
  it('posible choque: golpe fuerte con el vehículo andando', async () => {
    const { esPosibleChoque, enG } = await import('./calculos')
    expect(esPosibleChoque(4, 60)).toBe(true)
    expect(esPosibleChoque(4, 5)).toBe(false) // el teléfono se cayó en el patio
    expect(esPosibleChoque(4, null)).toBe(false)
    expect(esPosibleChoque(2, 80)).toBe(false) // un bache
    expect(enG(0, 0, 9.81)).toBeCloseTo(1)
  })
  it('calificación de la semana ponderada por km', async () => {
    const { resumenConduccion } = await import('./calculos')
    const c = (calificacion: number, min_exceso = 0) => ({ limite_kmh: 80, max_kmh: 90, min_exceso, frenadas: 1, aceleraciones: 0, min_detenido: 0, km_noche: 0, intervalo_seg: 30, calificacion })
    const r = resumenConduccion([{ km_gps: 300, conduccion: c(90, 3) }, { km_gps: 100, conduccion: c(50, 10) }, { km_gps: 20, conduccion: null }])
    expect(r.calificacion).toBe(80)
    expect(r.km).toBe(420)
    expect(r.minExceso).toBe(13)
    expect(r.bruscas).toBe(2)
    expect(resumenConduccion([]).calificacion).toBeNull()
  })
})

describe('odómetro contra GPS', () => {
  it('km de un recorrido sin ruido ni saltos', async () => {
    const { kmDeRuta } = await import('./calculos')
    const p = (min: number, lat: number, prec = 8, viaje = 'v1') => ({ ts: new Date(Date.UTC(2026, 11, 31, 12, min)).toISOString(), lat, lng: -66.9, precision_m: prec, viaje_id: viaje })
    // 0,1° de latitud ≈ 11,1 km en 10 min; un punto impreciso; un salto imposible
    const km = kmDeRuta([p(0, 10.4), p(10, 10.5), p(11, 10.5001), p(12, 10.7, 500), p(20, 10.6), p(21, 11.6)])
    expect(km).toBeCloseTo(22.24, 1)
    // puntos de viajes distintos no se unen
    expect(kmDeRuta([p(0, 10.4, 8, 'a'), p(10, 10.5, 8, 'b')])).toBe(0)
  })
  it('compara con tolerancia', async () => {
    const { compararOdometroGps } = await import('./calculos')
    const v = (o: number, g: number) => ({ fin: 'x', lectura_inicio: 1000, lectura_fin: 1000 + o, km_gps: g })
    expect(compararOdometroGps([v(100, 97)]).estado).toBe('ok')
    expect(compararOdometroGps([v(100, 88)]).estado).toBe('revisar')
    expect(compararOdometroGps([v(100, 60)])).toMatchObject({ estado: 'mal', diferenciaPct: -40 })
    expect(compararOdometroGps([{ fin: null, lectura_inicio: 1, lectura_fin: null, km_gps: 0 }]).estado).toBe('sin_datos')
  })
})

describe('existenciasFluidos (inventario)', () => {
  const m = (x: Partial<FluidoMovimiento>) => ({ sitio_id: 's1', producto: 'MOBIL DELVAC MX 15W40', producto_codigo: 'GMOB011R', unidad: 'l' as const, cantidad: 0, costo_unitario: null, estado: 'recibido' as const, fecha: '2026-12-01', tipo: 'compra' as const, ...x })
  it('promedio ponderado: las compras lo mueven, las salidas no', () => {
    const [e] = existenciasFluidos([
      m({ cantidad: 208, costo_unitario: 8, fecha: '2026-12-01' }),
      m({ tipo: 'consumo', cantidad: -108, costo_unitario: 8, fecha: '2026-12-05' }),
      m({ cantidad: 100, costo_unitario: 10, fecha: '2026-12-10' }),
    ])
    expect(e.cantidad).toBe(200)
    expect(e.costo_promedio).toBeCloseTo(9, 5)
    expect(e.valor).toBeCloseTo(1800, 5)
  })
  it('lo por recibir no cuenta y cada sitio va aparte', () => {
    const r = existenciasFluidos([
      m({ cantidad: 50, costo_unitario: 8 }),
      m({ cantidad: 400, costo_unitario: 8, estado: 'por_recibir' }),
      m({ sitio_id: 's2', cantidad: 10, costo_unitario: 9 }),
    ])
    expect(r.map((e) => [e.sitio_id, e.cantidad])).toEqual([['s1', 50], ['s2', 10]])
  })
  it('otro proveedor se junta por nombre y el negativo se marca', () => {
    const r = existenciasFluidos([
      m({ producto: 'Aceite X 15W40', producto_codigo: null, cantidad: 10, costo_unitario: 5 }),
      m({ producto: 'aceite x  15w40', producto_codigo: null, tipo: 'consumo', cantidad: -12, fecha: '2026-12-02' }),
    ])
    expect(r).toHaveLength(1)
    expect(r[0].cantidad).toBe(-2)
    expect(r[0].valor).toBe(0)
    expect(claveFluido({ producto: 'Aceite X 15W40' })).toBe('aceite x 15w40')
  })
})

describe('seMueve (Traccar pausado en iPhone con el vehículo parado)', () => {
  const f = (lat: number, lng: number, precision_m = 10, velocidad_kmh: number | null = null) => ({ lat, lng, precision_m, velocidad_kmh })
  it('parado: no se mueve aunque el GPS baile', () => {
    expect(seMueve(f(10.5, -66.9), f(10.5005, -66.9))).toBe(false) // ~55 m
    expect(seMueve(f(10.5, -66.9, 120), f(10.502, -66.9, 120))).toBe(false) // ~220 m con 120 m de precisión
  })
  it('en marcha: por la velocidad o por la distancia', () => {
    expect(seMueve(f(10.5, -66.9), f(10.5, -66.9, 8, 40))).toBe(true)
    expect(seMueve(f(10.5, -66.9), f(10.5, -66.9, 120, 40))).toBe(false) // velocidad con mala precisión no cuenta
    expect(seMueve(f(10.5, -66.9), f(10.503, -66.9))).toBe(true) // ~330 m
  })
})

describe('DetectorConduccion (tablero)', () => {
  const t0 = 1_700_000_000_000
  // Muestras una por segundo, hacia el norte (cada 0,00001° de latitud ≈ 1,1 m)
  const serie = (vels: number[], o: { rumbos?: number[]; g?: number | null; precision?: number } = {}) => {
    const d = new DetectorConduccion()
    let lat = 10.5
    const ev = vels.flatMap((kmh, i) => {
      lat += (kmh / 3.6) / 111_000
      return d.agregar({ ts: t0 + i * 1000, lat, lng: -66.9, kmh, rumbo: o.rumbos?.[i] ?? 0, precision_m: o.precision ?? 5, gAcel: o.g === undefined ? 0.4 : o.g })
    })
    return [...ev, ...d.cerrarTodo()]
  }
  it('frenada brusca de 60 a 25 en 2 s: un solo evento con su punto más fuerte', () => {
    const ev = serie([60, 60, 60, 45, 25, 20, 20, 20])
    expect(ev).toHaveLength(1)
    expect(ev[0].tipo).toBe('frenada')
    expect(ev[0].vel_ini).toBe(60)
    expect(ev[0].intensidad).toBeGreaterThanOrEqual(17)
  })
  it('frenada normal (60 a 30 en 6 s) no cuenta', () => {
    expect(serie([60, 60, 55, 50, 45, 40, 35, 30, 30])).toEqual([])
  })
  it('severa y aceleración', () => {
    expect(serie([80, 80, 55, 30, 30])[0]).toMatchObject({ tipo: 'frenada', severa: true })
    expect(serie([10, 10, 25, 40, 50, 50])[0]).toMatchObject({ tipo: 'aceleracion' })
  })
  it('salto del GPS: el acelerómetro dice que no hubo nada', () => {
    expect(serie([60, 60, 60, 30, 30, 30], { g: 0.05 })).toEqual([])
    // sin acelerómetro, se cree al GPS
    expect(serie([60, 60, 60, 30, 30, 30], { g: null })).toHaveLength(1)
  })
  it('con mala precisión no se evalúa', () => {
    expect(serie([60, 60, 60, 30, 30, 30], { precision: 40 })).toEqual([])
  })
  it('curva brusca a 60 km/h girando 20° por segundo; recta y curva suave no cuentan', () => {
    const rumbos = [0, 0, 20, 40, 60, 80, 80, 80]
    const ev = serie([60, 60, 60, 60, 60, 60, 60, 60], { rumbos })
    expect(ev).toHaveLength(1)
    expect(ev[0].tipo).toBe('curva')
    expect(ev[0].intensidad).toBeGreaterThan(0.55)
    expect(serie([60, 60, 60, 60, 60], { rumbos: [0, 5, 10, 15, 20] })).toEqual([])
    expect(serie([60, 60, 60, 60, 60])).toEqual([])
  })
})

describe('nivelAvisoTraccar', () => {
  const t0 = Date.parse('2026-12-31T18:00:00Z')
  const min = (m: number) => t0 + m * 60_000
  const hace20 = new Date(min(-20)).toISOString()
  it('sin moverse o sin sospecha, no avisa', () => {
    expect(nivelAvisoTraccar('sin_senal', hace20, null, min(30))).toBeNull()
    expect(nivelAvisoTraccar(null, hace20, min(0), min(30))).toBeNull()
  })
  it('al arrancar da tiempo: suave a los 4 min, fuerte a los 12', () => {
    expect(nivelAvisoTraccar('sin_senal', hace20, min(0), min(2))).toBeNull()
    expect(nivelAvisoTraccar('sin_senal', hace20, min(0), min(5))).toBe('suave')
    expect(nivelAvisoTraccar('sin_senal', hace20, min(0), min(12))).toBe('fuerte')
  })
  it('si llegó una ubicación de cuando ya se movía, no avisa', () => {
    expect(nivelAvisoTraccar('sin_senal', new Date(min(0.5)).toISOString(), min(0), min(20))).toBeNull()
  })
})
