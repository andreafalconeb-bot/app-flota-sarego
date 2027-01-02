// Cálculos de Flota SAREGO. Funciones puras, con pruebas en
// calculos.test.ts.
import { FILTROS_CON_MOTOR, filtroPermitido } from './catalogos'
import type { Activo, Carga, Compartimiento, Costo, CostoFijo, Datos, FluidoMovimiento, Medidor, Neumatico, Plan, Servicio, Viaje } from './tipos'

const DIA = 86_400_000

// ------------------------------------------------------------
// Bloqueo por falta de sincronización
// ------------------------------------------------------------
export type EstadoBloqueo = 'ok' | 'aviso' | 'bloqueada' | 'sin_copia'

/**
 * Andrea: "la app se tranca si se desconecta más que un cierto tiempo y
 * no actualiza la base". Solo aplica a la versión pago (la gratis
 * trabaja siempre contra la nube). Al trancarse se puede seguir
 * cargando, pero no se ven reportes ni costos.
 */
export function estadoBloqueo(p: {
  plan: Plan
  ultimaSync: string | null
  diasBloqueo: number
  diasAviso: number
  ahora?: number
}): { estado: EstadoBloqueo; diasSinSync: number | null; diasRestantes: number | null } {
  if (!p.ultimaSync) return { estado: 'sin_copia', diasSinSync: null, diasRestantes: null }
  const ahora = p.ahora ?? Date.now()
  const transcurrido = ahora - new Date(p.ultimaSync).getTime()
  const diasSinSync = Math.max(0, Math.floor(transcurrido / DIA))
  const diasRestantes = Math.max(0, Math.ceil((p.diasBloqueo * DIA - transcurrido) / DIA))
  if (p.plan !== 'pago') return { estado: 'ok', diasSinSync, diasRestantes: null }
  if (transcurrido > p.diasBloqueo * DIA) return { estado: 'bloqueada', diasSinSync, diasRestantes: 0 }
  if (transcurrido > Math.max(0, p.diasBloqueo - p.diasAviso) * DIA) return { estado: 'aviso', diasSinSync, diasRestantes }
  return { estado: 'ok', diasSinSync, diasRestantes }
}

// ------------------------------------------------------------
// Versión gratis y pago
// ------------------------------------------------------------
export type Funcion =
  | 'sin_conexion'
  | 'combustible'
  | 'costo_por_hora'
  /** Costos fijos, indirectos, depreciación, retorno vacío y calculadora de flete (0144) */
  | 'costo_completo'
  /** Acumulado de lubricantes y grasa por tipo, marca, producto y viscosidad */
  | 'consumo_fluidos'
  /** Previsión de lubricantes, grasa y neumáticos para los próximos días */
  | 'prevision'
  /** Equivalencias de filtros entre marcas, buscadas con IA */
  | 'equivalencias'
  /** Rastreo GPS del chofer, mapa y viajes (0174) */
  | 'gps'
  /** Resumen semanal con IA al administrador y al gerente de mantenimiento (0189) */
  | 'resumen_ia'
  | 'intervalo_sugerido'
  | 'informe_aditivo'
  | 'alarmas'

/**
 * Funciones extendidas: solo en la versión pago (Andrea, formulario 2).
 * Alarmas (cambios de aceite vencidos o próximos y neumáticos con
 * alerta): solo pago (Andrea, 23/nov/2026); en la gratis el cliente ve
 * los datos y lo verifica a mano.
 */
const SOLO_PAGO: Funcion[] = ['sin_conexion', 'combustible', 'costo_por_hora', 'costo_completo', 'consumo_fluidos', 'prevision', 'equivalencias', 'gps', 'resumen_ia', 'intervalo_sugerido', 'informe_aditivo', 'alarmas']

export function disponible(plan: Plan, f: Funcion): boolean {
  return plan === 'pago' || !SOLO_PAGO.includes(f)
}

// ------------------------------------------------------------
// Medidores
// ------------------------------------------------------------
export type Unidad = 'km' | 'horas'

/** Unidad principal de un activo para intervalos y rendimientos. */
export function unidadPrincipal(m: Medidor): Unidad {
  return m === 'horas' ? 'horas' : 'km'
}

export function lectura(x: { km: number | null; horas: number | null }, u: Unidad): number | null {
  return u === 'km' ? x.km : x.horas
}

export function lecturaActual(a: Activo, u: Unidad): number | null {
  return u === 'km' ? a.km_actual : a.horas_actual
}

/** Cada activo pide odómetro u horómetro cada 7 días (Andrea, 24/nov/2026). */
export const DIAS_LECTURA = 7

export interface EstadoLectura {
  /** 'al_dia' | 'pendiente' (pasaron 7 días o nunca se leyó) | 'inactivo' (parado: no pide) | 'baja' */
  estado: 'al_dia' | 'pendiente' | 'inactivo' | 'baja'
  /** Días desde la última lectura (null si nunca) */
  dias: number | null
  /** Días que faltan para pedir la próxima (negativo = atrasada) */
  faltan: number | null
}

/**
 * Lectura semanal: pendiente si nunca se leyó o pasaron DIAS_LECTURA días.
 * Un activo en inactividad está parado, su medidor no avanza y no pide
 * lectura (sus fluidos solo vencen por tiempo); uno dado de baja tampoco.
 */
export function estadoLectura(a: Pick<Activo, 'activo' | 'lectura_at'> & { en_inactividad?: boolean | null }, hoy = Date.now()): EstadoLectura {
  const dias = a.lectura_at ? Math.max(0, Math.floor((hoy - new Date(a.lectura_at).getTime()) / DIA)) : null
  if (!a.activo) return { estado: 'baja', dias, faltan: null }
  if (a.en_inactividad) return { estado: 'inactivo', dias, faltan: null }
  if (dias == null) return { estado: 'pendiente', dias, faltan: null }
  const faltan = DIAS_LECTURA - dias
  return { estado: faltan <= 0 ? 'pendiente' : 'al_dia', dias, faltan }
}

// ------------------------------------------------------------
// Fluidos: próximo cambio y costo por hora / km
// ------------------------------------------------------------
export type EstadoServicio = 'ok' | 'proximo' | 'vencido' | 'sin_datos'

export interface ProximoCambio {
  ultimo: Servicio | null
  intervalo: number | null
  unidad: Unidad
  vence: number | null
  restante: number | null
  venceFecha: string | null
  diasRestantes: number | null
  estado: EstadoServicio
}

/**
 * Próximo cambio de un compartimiento según el intervalo que usa el
 * cliente (el sugerido por SAREGO se muestra aparte). Vence lo que
 * llegue primero: lectura o días. "Próximo" = queda menos del 10 % del
 * intervalo o menos de 7 días.
 */
export function proximoCambio(c: Compartimiento, activo: Activo, servicios: Servicio[], hoy = Date.now()): ProximoCambio {
  const unidad = unidadPrincipal(activo.medidor)
  const ultimo =
    servicios
      .filter((s) => s.compartimiento_id === c.id && s.tipo === 'cambio')
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (lectura(b, unidad) ?? 0) - (lectura(a, unidad) ?? 0))[0] ?? null
  const intervalo = unidad === 'km' ? c.intervalo_km : c.intervalo_horas
  const actual = lecturaActual(activo, unidad)
  const base = ultimo ? lectura(ultimo, unidad) : null
  const vence = intervalo && base != null ? base + intervalo : null
  const restante = vence != null && actual != null ? vence - actual : null
  const venceFecha = c.intervalo_dias && ultimo ? new Date(new Date(ultimo.fecha + 'T12:00:00').getTime() + c.intervalo_dias * DIA).toISOString().slice(0, 10) : null
  const diasRestantes = venceFecha ? Math.floor((new Date(venceFecha + 'T12:00:00').getTime() - hoy) / DIA) : null

  let estado: EstadoServicio = 'sin_datos'
  if (restante != null || diasRestantes != null) {
    const vencido = (restante != null && restante <= 0) || (diasRestantes != null && diasRestantes <= 0)
    const proximo = (restante != null && intervalo != null && restante <= intervalo * 0.1) || (diasRestantes != null && diasRestantes <= 7)
    estado = vencido ? 'vencido' : proximo ? 'proximo' : 'ok'
  }
  return { ultimo, intervalo, unidad, vence, restante, venceFecha, diasRestantes, estado }
}

export interface CostoPorUso {
  total: number
  uso: number
  porUnidad: number
  unidad: Unidad
  desde: number
  hasta: number
}

/**
 * Costo real de fluidos por hora o por km: todo lo gastado en servicios
 * (lubricante, filtros, mano de obra) dividido entre lo que trabajó el
 * activo desde el primer servicio registrado hasta la lectura actual.
 * Null si todavía no hay recorrido suficiente para dividir.
 */
export function costoPorUso(servicios: Servicio[], activo: Activo, compartimientoId?: string): CostoPorUso | null {
  const unidad = unidadPrincipal(activo.medidor)
  const lista = servicios.filter((s) => s.activo_id === activo.id && (!compartimientoId || s.compartimiento_id === compartimientoId))
  const lecturas = lista.map((s) => lectura(s, unidad)).filter((v): v is number => v != null)
  const actual = lecturaActual(activo, unidad)
  if (!lecturas.length || actual == null) return null
  const desde = Math.min(...lecturas)
  const hasta = Math.max(actual, ...lecturas)
  const uso = hasta - desde
  if (uso <= 0) return null
  const total = lista.reduce((t, s) => t + totalServicio(s), 0)
  return { total, uso, porUnidad: total / uso, unidad, desde, hasta }
}

export function totalServicio(s: Servicio): number {
  return s.costo_total ?? (s.costo_lubricante || 0) + (s.costo_filtros || 0) + (s.costo_mano_obra || 0) + (s.costo_otros || 0)
}

// ------------------------------------------------------------
// Combustible y aditivos
// ------------------------------------------------------------
export interface Tramo {
  desde: string
  hasta: string
  litros: number
  uso: number
  /** L/100 km o L/hora */
  consumo: number
  conAditivo: boolean
  costo: number | null
}

/**
 * Rendimiento entre llenados completos: los litros cargados después de
 * un tanque lleno hasta el siguiente tanque lleno (inclusive), entre lo
 * recorrido en ese lapso. Las cargas parciales se suman al tramo.
 */
export function tramosConsumo(cargas: Carga[], unidad: Unidad): Tramo[] {
  const lista = cargas
    .filter((c) => lectura(c, unidad) != null)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || lectura(a, unidad)! - lectura(b, unidad)!)
  const tramos: Tramo[] = []
  let inicio: Carga | null = null
  let litros = 0
  let costo: number | null = 0
  let todasConAditivo = true
  for (const c of lista) {
    if (!inicio) {
      if (c.tanque_lleno) inicio = c
      continue
    }
    litros += c.litros
    costo = costo != null && c.costo_total != null ? costo + c.costo_total : null
    todasConAditivo &&= c.con_aditivo
    if (c.tanque_lleno) {
      const uso = lectura(c, unidad)! - lectura(inicio, unidad)!
      if (uso > 0) {
        tramos.push({
          desde: inicio.fecha,
          hasta: c.fecha,
          litros,
          uso,
          consumo: unidad === 'km' ? (litros / uso) * 100 : litros / uso,
          conAditivo: todasConAditivo,
          costo,
        })
      }
      inicio = c
      litros = 0
      costo = 0
      todasConAditivo = true
    }
  }
  return tramos
}

export interface Periodo {
  tramos: number
  litros: number
  uso: number
  consumo: number | null
  precioLitro: number | null
}

function resumir(tramos: Tramo[], unidad: Unidad): Periodo {
  const litros = tramos.reduce((t, x) => t + x.litros, 0)
  const uso = tramos.reduce((t, x) => t + x.uso, 0)
  const conCosto = tramos.filter((x) => x.costo != null)
  const litrosConCosto = conCosto.reduce((t, x) => t + x.litros, 0)
  return {
    tramos: tramos.length,
    litros,
    uso,
    consumo: uso > 0 ? (unidad === 'km' ? (litros / uso) * 100 : litros / uso) : null,
    precioLitro: litrosConCosto > 0 ? conCosto.reduce((t, x) => t + x.costo!, 0) / litrosConCosto : null,
  }
}

export interface ComparacionAditivo {
  unidad: Unidad
  base: Periodo
  conAditivo: Periodo
  /** Fracción de ahorro medida (0,15 = 15 %) */
  ahorro: number | null
  litrosAhorrados: number | null
  dineroAhorrado: number | null
  /** Inyección: gasto de la cuenta combustible_inyeccion por unidad de uso */
  inyeccionBase: number | null
  inyeccionCon: number | null
  ahorroInyeccion: number | null
}

/** Andrea: línea base de 2 meses antes de empezar el aditivo. */
export const MESES_LINEA_BASE = 2
/** Lo que promete SAREGO: ~15 % de ahorro de diésel y 50 % en inyección. */
export const AHORRO_PROMETIDO = 0.15
export const AHORRO_INYECCION_PROMETIDO = 0.5

export function inicioLineaBase(aditivoDesde: string): string {
  const d = new Date(aditivoDesde + 'T12:00:00')
  d.setMonth(d.getMonth() - MESES_LINEA_BASE)
  return d.toISOString().slice(0, 10)
}

/**
 * Compara el consumo de los 2 meses antes del aditivo con el consumo
 * desde que se usa. También compara el gasto de la cuenta de
 * inyección por km u hora en los mismos lapsos.
 */
export function compararAditivo(p: {
  cargas: Carga[]
  costos: Costo[]
  unidad: Unidad
  aditivoDesde: string
  hoy?: string
}): ComparacionAditivo {
  const desdeBase = inicioLineaBase(p.aditivoDesde)
  const tramos = tramosConsumo(p.cargas, p.unidad)
  const antes = tramos.filter((t) => t.desde.slice(0, 10) >= desdeBase && t.hasta.slice(0, 10) <= p.aditivoDesde)
  const despues = tramos.filter((t) => t.desde.slice(0, 10) >= p.aditivoDesde)
  const base = resumir(antes, p.unidad)
  const con = resumir(despues, p.unidad)

  const ahorro = base.consumo && con.consumo != null ? (base.consumo - con.consumo) / base.consumo : null
  // Litros que se habrían gastado con el consumo de la línea base
  const litrosAhorrados = base.consumo && con.uso > 0 ? (p.unidad === 'km' ? (base.consumo * con.uso) / 100 : base.consumo * con.uso) - con.litros : null
  const precio = con.precioLitro ?? base.precioLitro
  const dineroAhorrado = litrosAhorrados != null && precio != null ? litrosAhorrados * precio : null

  const hoy = p.hoy ?? new Date().toISOString().slice(0, 10)
  // [desde, hasta] por fecha; la línea base termina el día antes del aditivo
  const inyeccion = (desde: string, hasta: string) =>
    p.costos.filter((c) => c.cuenta === 'combustible_inyeccion' && c.fecha >= desde && c.fecha <= hasta).reduce((t, c) => t + c.monto, 0)
  const diaAntes = new Date(new Date(p.aditivoDesde + 'T12:00:00').getTime() - DIA).toISOString().slice(0, 10)
  const inyeccionBase = base.uso > 0 ? inyeccion(desdeBase, diaAntes) / base.uso : null
  const inyeccionCon = con.uso > 0 ? inyeccion(p.aditivoDesde, hoy) / con.uso : null
  const ahorroInyeccion = inyeccionBase && inyeccionCon != null ? (inyeccionBase - inyeccionCon) / inyeccionBase : null

  return { unidad: p.unidad, base, conAditivo: con, ahorro, litrosAhorrados, dineroAhorrado, inyeccionBase, inyeccionCon, ahorroInyeccion }
}

// ------------------------------------------------------------
// Neumáticos (básico)
// ------------------------------------------------------------
export type EstadoMedida = 'ok' | 'alerta' | 'critico' | 'sin_dato'

/** Desviación de la presión respecto a la ideal: -0,2 = 20 % baja. */
export function desviacionPresion(presion: number | null, ideal: number | null): number | null {
  if (presion == null || !ideal) return null
  return (presion - ideal) / ideal
}

/** 10 % por debajo ya gasta de más; 20 % por debajo es crítico (curva TMC). */
export function estadoPresion(presion: number | null, ideal: number | null): EstadoMedida {
  const d = desviacionPresion(presion, ideal)
  if (d == null) return 'sin_dato'
  if (d <= -0.2 || d >= 0.2) return 'critico'
  if (d <= -0.1 || d >= 0.1) return 'alerta'
  return 'ok'
}

/** Profundidad mínima de banda: 3 mm o menos = retirar; 5 mm = planificar. */
export function estadoProfundidad(mm: number | null): EstadoMedida {
  if (mm == null) return 'sin_dato'
  if (mm <= 3) return 'critico'
  if (mm <= 5) return 'alerta'
  return 'ok'
}

/**
 * Marcas a fuego para cargar varios neumáticos iguales de una vez. La
 * marca a fuego es opcional y se puede repetir (Andrea, 23/nov/2026):
 *  * vacía: todos sin marca (se distinguen por su serial);
 *  * termina en número: en serie, respetando los ceros (TG001 x 3 =
 *    TG001, TG002, TG003);
 *  * sin número al final: la misma en todos.
 */
export function marcasParaLote(inicio: string, cantidad: number): (string | null)[] {
  const marca = inicio.trim().toUpperCase()
  const n = Math.max(1, Math.floor(cantidad))
  if (!marca) return Array(n).fill(null)
  const m = /^(.*?)(\d+)$/.exec(marca)
  if (!m || n === 1) return Array(n).fill(marca)
  const [, prefijo, numero] = m
  const desde = parseInt(numero, 10)
  return Array.from({ length: n }, (_, i) => prefijo + String(desde + i).padStart(numero.length, '0'))
}

/**
 * Datos técnicos de un caucho del catálogo de SAREGO (articulos_erp,
 * línea CAUCHOS) a partir de su nombre: "275/70R22.5 PR16 HS205 (DIREC)
 * TERRAKING RIN/Otros: 22.5" → medida 275/70R22.5, modelo "PR16 HS205
 * (DIREC) TERRAKING". La marca es la categoría, salvo "VARIAS MARCAS".
 */
export function datosCaucho(a: { nombre: string; categoria: string | null }): {
  marca: string | null
  medida: string | null
  modelo: string | null
  indice: string | null
  construccion: 'tubeless' | 'tube_type' | null
} {
  const limpio = a.nombre.replace(/RIN\/Otros:.*$/i, '').replace(/\s+/g, ' ').trim()
  const m = /^((?:LT)?[\d.]+(?:X[\d.]+)?(?:R|-|\/)[\d.R/]+(?:\s?LT)?)\s*(.*)$/i.exec(limpio)
  const medida = m ? m[1].replace(/\s/g, '').toUpperCase() : null
  let modelo = (m ? m[2] : limpio).trim()
  const cat = (a.categoria ?? '').trim()
  const marca = cat && !/VARIAS/i.test(cat) ? cat : null
  if (marca && modelo.toUpperCase().endsWith(marca.toUpperCase())) modelo = modelo.slice(0, -marca.length).trim()
  const indice = /(?:^|\s)(\d{3}\/\d{3})[A-Z]?(?:\s|$)/.exec(limpio)?.[1] ?? null
  const N = a.nombre.toUpperCase()
  const construccion = /(^|\s)(TL|TUBELESS|S\/C)(\s|$)/.test(N) ? 'tubeless' : /(^|\s)(TT|TUBE TYPE|C\/C|CON CAMARA)(\s|$)/.test(N) ? 'tube_type' : null
  return { marca, medida, modelo: modelo || null, indice, construccion }
}

/**
 * Condición de un neumático en inventario (Andrea, 23/nov/2026): al
 * montarlo no se pregunta la profundidad, se toma de lo que ya se sabe.
 *  * Nuevo: nunca se ha montado; su profundidad es la de compra.
 *  * Usado: ya se montó alguna vez; su profundidad es la última medida
 *    (al desmontarlo, en una rotación o en una inspección).
 */
export interface CondicionNeumatico {
  nuevo: boolean
  mm: number | null
  fecha: string | null
  origen: 'compra' | 'movimiento' | 'inspeccion' | null
  /** Activo del que se desmontó por última vez */
  activoId: string | null
}

export function condicionNeumatico(
  n: { id: string; profundidad_inicial_mm: number | null },
  movimientos: { neumatico_id: string; tipo: string; fecha: string; profundidad_mm: number | null; activo_id: string | null }[],
  medidas: { neumatico_id: string | null; fecha: string; profundidad_min_mm: number | null }[],
): CondicionNeumatico {
  const suyos = movimientos.filter((m) => m.neumatico_id === n.id)
  const nuevo = !suyos.some((m) => m.tipo === 'montaje')
  const ultimoDesmontaje = suyos.filter((m) => m.tipo !== 'montaje' && m.tipo !== 'rotacion').sort((a, b) => b.fecha.localeCompare(a.fecha))[0]
  type Lectura = { mm: number; fecha: string; origen: 'movimiento' | 'inspeccion' }
  const lecturas: Lectura[] = [
    ...suyos.filter((m) => m.profundidad_mm != null).map((m) => ({ mm: m.profundidad_mm!, fecha: m.fecha, origen: 'movimiento' as const })),
    ...medidas.filter((x) => x.neumatico_id === n.id && x.profundidad_min_mm != null).map((x) => ({ mm: x.profundidad_min_mm!, fecha: x.fecha, origen: 'inspeccion' as const })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha))
  const ultima = lecturas[0]
  if (ultima) return { nuevo, mm: ultima.mm, fecha: ultima.fecha, origen: ultima.origen, activoId: ultimoDesmontaje?.activo_id ?? null }
  return { nuevo, mm: n.profundidad_inicial_mm, fecha: null, origen: n.profundidad_inicial_mm != null ? 'compra' : null, activoId: ultimoDesmontaje?.activo_id ?? null }
}

/** Nuevo (nunca montado, banda original), usado (ya montado) o renovado (banda renovada). */
export type ClaseNeumatico = 'nuevo' | 'usado' | 'renovado'

export function claseNeumatico(n: { renovaciones?: number | null }, c: { nuevo: boolean }): ClaseNeumatico {
  if ((n.renovaciones ?? 0) > 0) return 'renovado'
  return c.nuevo ? 'nuevo' : 'usado'
}

export interface FilaResumen {
  marca: string
  nuevo: number
  usado: number
  renovado: number
  total: number
}

/**
 * Inventario disponible resumido siempre por medida (Andrea,
 * 23/nov/2026): por cada medida, sus marcas con la cantidad de nuevos,
 * usados y renovados, y el total de la medida.
 */
export function resumenInventario(
  neumaticos: { id: string; estado: string; medida: string | null; marca: string | null; renovaciones?: number | null }[],
  clase: (id: string) => ClaseNeumatico,
): { medida: string; marcas: FilaResumen[]; total: FilaResumen }[] {
  const porMedida = new Map<string, Map<string, FilaResumen>>()
  for (const n of neumaticos) {
    if (n.estado !== 'inventario') continue
    const medida = n.medida?.trim().toUpperCase() || 'Sin medida'
    const marca = n.marca?.trim().toUpperCase() || 'Sin marca'
    const marcas = porMedida.get(medida) ?? new Map<string, FilaResumen>()
    porMedida.set(medida, marcas)
    const f = marcas.get(marca) ?? { marca, nuevo: 0, usado: 0, renovado: 0, total: 0 }
    marcas.set(marca, f)
    f[clase(n.id)]++
    f.total++
  }
  return [...porMedida.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }))
    .map(([medida, marcas]) => {
      const lista = [...marcas.values()].sort((a, b) => b.total - a.total || a.marca.localeCompare(b.marca))
      const total = lista.reduce((t, f) => ({ ...t, nuevo: t.nuevo + f.nuevo, usado: t.usado + f.usado, renovado: t.renovado + f.renovado, total: t.total + f.total }), { marca: 'Total', nuevo: 0, usado: 0, renovado: 0, total: 0 })
      return { medida, marcas: lista, total }
    })
}

/**
 * Profundidad máxima posible de un neumático (Andrea, 23/nov/2026: "la
 * profundidad nunca puede ser mayor a la del nuevo"): la de compra o, si
 * se renovó la banda, la de la última banda renovada.
 */
export function profundidadMaxima(
  n: { id: string; profundidad_inicial_mm: number | null; renovaciones?: number | null },
  movimientos: { neumatico_id: string; tipo: string; fecha: string; profundidad_mm: number | null; motivo?: string | null }[],
): number | null {
  if ((n.renovaciones ?? 0) > 0) {
    const r = movimientos
      .filter((m) => m.neumatico_id === n.id && m.profundidad_mm != null && /banda renovada/i.test(m.motivo ?? ''))
      .sort((a, b) => b.fecha.localeCompare(a.fecha))[0]
    if (r) return r.profundidad_mm
  }
  return n.profundidad_inicial_mm
}

/** Texto de error si alguna profundidad pasa la máxima, o null. */
export function errorProfundidad(valores: (number | null)[], maxima: number | null): string | null {
  const decimales = valores.filter((v): v is number => v != null && !Number.isInteger(v))
  if (decimales.length) return `La profundidad va en mm enteros, sin decimales (Andrea, 2/ene/2027): anotaste ${decimales.map((v) => String(v).replace('.', ',')).join(', ')} mm.`
  if (maxima == null) return null
  const mal = valores.filter((v): v is number => v != null && v > maxima)
  return mal.length ? `No puede pasar de ${maxima} mm (profundidad de nuevo); anotaste ${mal.join(', ')} mm.` : null
}

/** Presión actual del neumático tras una inspección: la dejada, o la encontrada si no se ajustó. */
export function presionActual(m: { presion_psi: number | null; presion_dejada_psi?: number | null }): number | null {
  return m.presion_dejada_psi ?? m.presion_psi
}

/**
 * Posible fuga lenta: el neumático se ENCONTRÓ bajo (10 % o más bajo la
 * ideal) en sus 2 últimas inspecciones, aunque se haya corregido cada vez.
 */
export function fugaLenta(lecturas: { fecha: string; presion_psi: number | null; presion_ideal_psi: number | null }[]): boolean {
  const ultimas = lecturas.filter((l) => l.presion_psi != null && l.presion_ideal_psi).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 2)
  return ultimas.length === 2 && ultimas.every((l) => (desviacionPresion(l.presion_psi, l.presion_ideal_psi) ?? 0) <= -0.1)
}

/**
 * Presión ideal de una posición (Andrea, 24/nov/2026): la que se calculó
 * para el trabajo de ese activo, por eje (igual en todo el eje); si el
 * activo no la tiene, la del neumático (fabricante).
 */
export function presionIdeal(
  activo: { presiones_eje?: Record<string, number> | null },
  eje: string,
  neumatico: { presion_ideal_psi: number | null } | null | undefined,
): { psi: number | null; origen: 'activo' | 'fabricante' | null } {
  const delActivo = activo.presiones_eje?.[eje]
  if (delActivo != null && !isNaN(Number(delActivo))) return { psi: Number(delActivo), origen: 'activo' }
  if (neumatico?.presion_ideal_psi != null) return { psi: neumatico.presion_ideal_psi, origen: 'fabricante' }
  return { psi: null, origen: null }
}

// ------------------------------------------------------------
// Presión sugerida por carga (estimación)
// ------------------------------------------------------------
/** Índice de carga (ISO 4223 / ETRTO / TRA) → kg por neumático. */
const INDICE_CARGA: Record<number, number> = {
  100: 800, 101: 825, 102: 850, 103: 875, 104: 900, 105: 925, 106: 950, 107: 975, 108: 1000, 109: 1030,
  110: 1060, 111: 1090, 112: 1120, 113: 1150, 114: 1180, 115: 1215, 116: 1250, 117: 1285, 118: 1320, 119: 1360,
  120: 1400, 121: 1450, 122: 1500, 123: 1550, 124: 1600, 125: 1650, 126: 1700, 127: 1750, 128: 1800, 129: 1850,
  130: 1900, 131: 1950, 132: 2000, 133: 2060, 134: 2120, 135: 2180, 136: 2240, 137: 2300, 138: 2360, 139: 2430,
  140: 2500, 141: 2575, 142: 2650, 143: 2725, 144: 2800, 145: 2900, 146: 3000, 147: 3075, 148: 3150, 149: 3250,
  150: 3350, 151: 3450, 152: 3550, 153: 3650, 154: 3750, 155: 3875, 156: 4000, 157: 4125, 158: 4250, 159: 4375,
  160: 4500, 161: 4625, 162: 4750, 163: 4875, 164: 5000, 165: 5150, 166: 5300, 167: 5450, 168: 5600, 169: 5800, 170: 6000,
}

export function kgPorIndice(indice: number): number | null {
  return INDICE_CARGA[indice] ?? null
}

/** "146/143" → { sencillo: 146, dual: 143 }; "146" → solo sencillo. */
export function leerIndice(texto: string): { sencillo: number; dual: number | null } | null {
  const m = /^\s*(\d{3})\s*(?:\/\s*(\d{3}))?\s*$/.exec(texto)
  if (!m) return null
  return { sencillo: Number(m[1]), dual: m[2] ? Number(m[2]) : null }
}

/** Exponente de la presión en la fórmula de carga de la TRA (carga ∝ presión^0,585). */
const EXPONENTE_TRA = 0.585

export interface PresionSugerida {
  psi: number | null
  kgPorNeumatico: number
  kgMaximo: number | null
  sobrecarga: boolean
  /** La sugerida quedó en el piso del 60 % de la máxima (carga muy baja) */
  enPiso: boolean
  error: string | null
}

/**
 * Presión sugerida para un eje a partir de su carga máxima (Andrea,
 * 24/nov/2026). ES UNA ESTIMACIÓN: usa la fórmula de carga de la TRA
 * (base de las tablas de carga e inflación de ETRTO y de los
 * fabricantes): la carga que soporta el neumático varía con la presión
 * elevada a 0,585. Con el índice de carga del costado (sencillo / dual) y
 * su presión máxima se despeja la presión mínima que soporta la carga
 * por neumático, redondeada hacia arriba de 5 en 5 psi. Nunca pasa de la
 * máxima del costado ni baja del 60 % de ella. Solo un técnico, tras una
 * inspección meticulosa, fija la presión de carga indicada.
 */
export function presionSugerida(p: { cargaEjeKg: number; neumaticos: number; dual: boolean; indice: string; presionMaxPsi: number }): PresionSugerida {
  const base = { psi: null, kgPorNeumatico: p.neumaticos ? p.cargaEjeKg / p.neumaticos : 0, kgMaximo: null, sobrecarga: false, enPiso: false }
  const ind = leerIndice(p.indice)
  if (!ind) return { ...base, error: 'Índice de carga no válido (ej.: 146/143).' }
  const li = p.dual ? (ind.dual ?? null) : ind.sencillo
  if (li == null) return { ...base, error: 'Para un eje dual hace falta el índice dual (el segundo número, ej.: 146/143).' }
  const kgMax = kgPorIndice(li)
  if (kgMax == null) return { ...base, error: `No tengo el índice ${li} en la tabla.` }
  if (!(p.presionMaxPsi > 0) || !(p.cargaEjeKg > 0) || !(p.neumaticos > 0)) return { ...base, kgMaximo: kgMax, error: 'Faltan la carga del eje o la presión máxima.' }
  const porNeumatico = p.cargaEjeKg / p.neumaticos
  const sobrecarga = porNeumatico > kgMax
  const exacta = p.presionMaxPsi * Math.pow(Math.min(porNeumatico / kgMax, 1), 1 / EXPONENTE_TRA)
  const piso = p.presionMaxPsi * 0.6
  const redondeada = Math.min(p.presionMaxPsi, Math.ceil(Math.max(exacta, piso) / 5) * 5)
  return { psi: redondeada, kgPorNeumatico: porNeumatico, kgMaximo: kgMax, sobrecarga, enPiso: exacta < piso, error: null }
}

export function minimo(valores: (number | null | undefined)[]): number | null {
  const v = valores.filter((x): x is number => x != null && !isNaN(x))
  return v.length ? Math.min(...v) : null
}

// ------------------------------------------------------------
// Costos
// ------------------------------------------------------------
/** Cuenta de costo a la que va cada compartimiento de fluidos. */
export const CUENTA_DE_COMPONENTE: Record<string, string> = {
  motor: 'motor',
  transmision: 'transmision',
  caja_transferencia: 'tren_motriz',
  convertidor_par: 'transmision',
  diferencial: 'tren_motriz',
  mando_final: 'tren_motriz',
  mando_final_delantero: 'tren_motriz',
  mando_final_trasero: 'tren_motriz',
  sistema_giro: 'hidraulico',
  motor_traslacion: 'hidraulico',
  hidraulico: 'hidraulico',
  direccion: 'direccion_suspension',
  frenos: 'frenos',
  refrigerante: 'refrigeracion',
  engrase: 'engrase',
}

export interface Partida {
  cuenta: string
  monto: number
}

/**
 * Gasto por cuenta: las facturas cargadas a mano más los servicios de
 * fluidos (cada uno a la cuenta de su compartimiento; los sin
 * compartimiento van a motor salvo el engrase).
 */
export function gastoPorCuenta(costos: Costo[], servicios: Servicio[], compartimientos: Compartimiento[]): Map<string, number> {
  const mapa = new Map<string, number>()
  const sumar = (cuenta: string, monto: number) => mapa.set(cuenta, (mapa.get(cuenta) ?? 0) + monto)
  for (const c of costos) sumar(c.cuenta, c.monto)
  const comp = new Map(compartimientos.map((c) => [c.id, c]))
  for (const s of servicios) {
    const componente = s.compartimiento_id ? comp.get(s.compartimiento_id)?.componente : null
    const cuenta = componente ? CUENTA_DE_COMPONENTE[componente] ?? 'motor' : s.tipo === 'engrase' ? 'engrase' : 'motor'
    sumar(cuenta, totalServicio(s))
  }
  return mapa
}

// ------------------------------------------------------------
// Costo de operación por km o por hora de cada activo
// ------------------------------------------------------------
/** Una lectura de odómetro u horómetro con su fecha (día). */
export interface PuntoUso {
  fecha: string
  valor: number
}

/**
 * Todas las lecturas conocidas de un activo en su unidad: las lecturas
 * semanales, cargas de combustible, servicios, gastos, inspecciones y
 * movimientos de neumáticos, y la lectura actual. Ordenadas por fecha.
 */
export function lecturasActivo(activo: Activo, d: Pick<Datos, 'lecturas' | 'combustible' | 'servicios' | 'costos' | 'inspecciones' | 'movimientos'>, u: Unidad = unidadPrincipal(activo.medidor)): PuntoUso[] {
  const puntos: PuntoUso[] = []
  const sumar = (fecha: string | null | undefined, x: { km: number | null; horas: number | null }) => {
    const v = lectura(x, u)
    if (fecha && v != null && !isNaN(v)) puntos.push({ fecha: fecha.slice(0, 10), valor: v })
  }
  const deEste = <T extends { activo_id: string | null }>(xs: T[]) => xs.filter((x) => x.activo_id === activo.id)
  deEste(d.lecturas).forEach((x) => sumar(x.fecha, x))
  deEste(d.combustible).forEach((x) => sumar(x.fecha, x))
  // El "estado inicial" trae el km del último cambio con una fecha que no se
  // sabe (si no se anotó, queda la de hoy): no es una lectura de ese día
  deEste(d.servicios).filter((x) => !/^Estado inicial/i.test(x.notas ?? '')).forEach((x) => sumar(x.fecha, x))
  deEste(d.costos).forEach((x) => sumar(x.fecha, x))
  deEste(d.inspecciones).forEach((x) => sumar(x.fecha, x))
  deEste(d.movimientos).forEach((x) => sumar(x.fecha, x))
  sumar(activo.lectura_at, { km: activo.km_actual, horas: activo.horas_actual })
  return limpiarPuntos(puntos)
}

/**
 * Lecturas en orden y sin las que no pueden ser: por día queda la mayor, y
 * se descarta la que retrocede respecto a una de antes (un km viejo
 * anotado con fecha nueva). El odómetro y el horómetro solo avanzan.
 */
export function limpiarPuntos(puntos: PuntoUso[]): PuntoUso[] {
  const porDia = new Map<string, number>()
  for (const p of puntos) porDia.set(p.fecha, Math.max(porDia.get(p.fecha) ?? -Infinity, p.valor))
  const orden = [...porDia.entries()].map(([fecha, valor]) => ({ fecha, valor })).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const limpios: PuntoUso[] = []
  for (const p of orden) {
    const previo = limpios[limpios.length - 1]
    if (!previo || p.valor >= previo.valor) limpios.push(p)
  }
  return limpios
}

/**
 * Lo que trabajó el activo entre dos fechas (inclusive): la mayor
 * lectura hasta `hasta` menos la última lectura antes de `desde` (o, si
 * no hay ninguna antes, la primera dentro del periodo).
 */
export function usoEnPeriodo(puntos: PuntoUso[], desde: string | null, hasta: string): { uso: number; desde: string; hasta: string } | null {
  const hastaD = hasta.slice(0, 10)
  const antes = desde ? puntos.filter((p) => p.fecha < desde) : []
  const dentro = puntos.filter((p) => (!desde || p.fecha >= desde) && p.fecha <= hastaD)
  if (!dentro.length) return null
  const inicio = antes.length ? antes.reduce((m, p) => (p.valor > m.valor ? p : m)) : dentro.reduce((m, p) => (p.valor < m.valor ? p : m))
  const fin = dentro.reduce((m, p) => (p.valor > m.valor ? p : m))
  const uso = fin.valor - inicio.valor
  return uso > 0 ? { uso, desde: inicio.fecha, hasta: fin.fecha } : null
}

/**
 * Cuánto trabaja el activo por día: lo recorrido en los últimos 90 días
 * con lectura (o en todo su historial si es más corto). Null si hay
 * menos de 7 días entre lecturas.
 */
/** Ritmo de uso que ya no es creíble: más de esto por día es una lectura mal anotada. */
export const USO_MAXIMO_DIA: Record<Unidad, number> = { km: 1500, horas: 24 }

/** El ritmo calculado aunque pase el tope (para avisar que las lecturas no cuadran). */
export function ritmoBruto(puntos: PuntoUso[]): number | null {
  return usoPorDiaSinTope(puntos)
}

/** Ritmo de uso por día; null si no hay lecturas suficientes o si no es creíble. */
export function usoPorDia(puntos: PuntoUso[], unidad: Unidad = 'km'): number | null {
  const v = usoPorDiaSinTope(puntos)
  return v != null && v > USO_MAXIMO_DIA[unidad] ? null : v
}

function usoPorDiaSinTope(puntos: PuntoUso[]): number | null {
  if (puntos.length < 2) return null
  const ultimo = puntos.reduce((m, p) => (p.fecha > m.fecha || (p.fecha === m.fecha && p.valor > m.valor) ? p : m))
  const limite = new Date(new Date(ultimo.fecha + 'T12:00:00').getTime() - 90 * DIA).toISOString().slice(0, 10)
  const recientes = puntos.filter((p) => p.fecha >= limite && p.fecha < ultimo.fecha)
  const base = (recientes.length ? recientes : puntos.filter((p) => p.fecha < ultimo.fecha))[0]
  if (!base) return null
  const dias = (new Date(ultimo.fecha).getTime() - new Date(base.fecha).getTime()) / DIA
  if (dias < 7 || ultimo.valor <= base.valor) return null
  return (ultimo.valor - base.valor) / dias
}

export type Rubro = 'combustible' | 'fluidos' | 'neumaticos' | 'mantenimiento'

export interface ParteCosto {
  rubro: Rubro
  /** Cuenta de costo (solo en mantenimiento) */
  cuenta?: string
  monto: number
  porUnidad: number
}

export interface CostoOperacion {
  unidad: Unidad
  /** Km u horas trabajados en el periodo */
  uso: number
  desde: string
  hasta: string
  total: number
  porUnidad: number
  partes: ParteCosto[]
  /** Cargas de combustible sin costo anotado (no suman) */
  cargasSinCosto: number
  /** Neumáticos con desgaste medido pero sin costo o sin profundidad de nuevo (no suman) */
  neumaticosSinCosto: number
  /** Gastos cargados en la cuenta de neumáticos (pueden repetir la compra) */
  gastoCuentaNeumaticos: number
  /** Gastos fortuitos del periodo: aparte, no entran en el costo por km */
  fortuito: number
}

/**
 * Costo de operación de un activo por km (o por hora, si trabaja con
 * horómetro): todo lo que costó en el periodo dividido entre lo que
 * trabajó en ese mismo periodo.
 *  * Combustible: las cargas con costo.
 *  * Fluidos: los servicios de aceite, filtros y engrase.
 *  * Neumáticos: el desgaste medido en este activo, a su costo por mm
 *    útil (costo ÷ (profundidad de nuevo − 1,5 mm)).
 *  * Mantenimiento: las facturas y gastos, por cuenta.
 * Null si en el periodo no hay recorrido para dividir.
 */
export function costoOperacion(activo: Activo, d: Datos, desde: string | null, hasta: string): CostoOperacion | null {
  const unidad = unidadPrincipal(activo.medidor)
  const periodo = usoEnPeriodo(lecturasActivo(activo, d, unidad), desde, hasta)
  if (!periodo) return null
  const hastaD = hasta.slice(0, 10)
  const enPeriodo = (f: string) => (!desde || f.slice(0, 10) >= desde) && f.slice(0, 10) <= hastaD
  const suyos = <T extends { activo_id: string | null; fecha: string }>(xs: T[]) => xs.filter((x) => x.activo_id === activo.id && enPeriodo(x.fecha))

  const cargas = suyos(d.combustible)
  const combustible = cargas.reduce((t, c) => t + (c.costo_total ?? 0), 0)
  const cargasSinCosto = cargas.filter((c) => c.costo_total == null).length
  const fluidos = suyos(d.servicios).reduce((t, s) => t + totalServicio(s), 0)
  const porCuenta = new Map<string, number>()
  // Lo fortuito (choque, robo…) es real pero no entra en el costo por km
  let fortuito = 0
  for (const c of suyos(d.costos)) {
    if (esFortuito(c)) fortuito += c.monto
    else porCuenta.set(c.cuenta, (porCuenta.get(c.cuenta) ?? 0) + c.monto)
  }

  let neumaticos = 0
  let neumaticosSinCosto = 0
  for (const n of d.neumaticos) {
    const h = historialBanda(n, d)
    const mm = desgasteEnActivo(h, activo.id, unidad, desde, hastaD)
    if (mm <= 0) continue
    const porMm = costoPorMm(n)
    if (porMm == null) neumaticosSinCosto++
    else neumaticos += mm * porMm
  }

  const div = (v: number) => v / periodo.uso
  const partes: ParteCosto[] = []
  if (combustible) partes.push({ rubro: 'combustible', monto: combustible, porUnidad: div(combustible) })
  if (fluidos) partes.push({ rubro: 'fluidos', monto: fluidos, porUnidad: div(fluidos) })
  if (neumaticos) partes.push({ rubro: 'neumaticos', monto: neumaticos, porUnidad: div(neumaticos) })
  for (const [cuenta, monto] of [...porCuenta.entries()].sort((a, b) => b[1] - a[1])) {
    if (monto) partes.push({ rubro: 'mantenimiento', cuenta, monto, porUnidad: div(monto) })
  }
  const total = partes.reduce((t, p) => t + p.monto, 0)
  return {
    unidad,
    uso: periodo.uso,
    desde: periodo.desde,
    hasta: periodo.hasta,
    total,
    porUnidad: div(total),
    partes,
    cargasSinCosto,
    neumaticosSinCosto,
    gastoCuentaNeumaticos: porCuenta.get('neumaticos_rines') ?? 0,
    fortuito,
  }
}

// ------------------------------------------------------------
// Proyección de duración de cada neumático (regla de tres km / mm)
// ------------------------------------------------------------
/**
 * Remanente estándar para sustituir el neumático o mandarlo a renovar si
 * la carcasa está buena (Andrea, 27/nov/2026).
 */
export const REMANENTE_MM = 1.5

/**
 * Desgaste mínimo medido para proyectar: el medidor tiene un error de
 * ±0,5 mm, que con 1 mm gastado mueve la proyección ±50 % y con 2 mm ±25 %.
 */
export const MM_MINIMO_PROYECCION = 2
/** Con menos de este desgaste medido la proyección es preliminar (error de ±12 % o más). */
export const MM_PROYECCION_FIRME = 4

/** Una medición de profundidad del neumático, con la lectura del activo donde estaba. */
export interface MedidaBanda {
  fecha: string
  mm: number
  activoId: string | null
  km: number | null
  horas: number | null
  /** Empieza un montaje (no se cuenta el recorrido desde la medición anterior) */
  inicio: boolean
  /** Termina un montaje (desmontaje, desecho, reparación, renovación) */
  fin: boolean
  /** Banda renovada: empieza una banda nueva */
  renovacion: boolean
}

/**
 * Mediciones de profundidad del neumático en orden: las de los
 * movimientos (montaje, rotación, desmontaje, renovación) y las de las
 * inspecciones.
 */
export function historialBanda(n: { id: string }, d: Pick<Datos, 'movimientos' | 'inspecciones' | 'inspeccionNeumaticos'>): MedidaBanda[] {
  const lista: (MedidaBanda & { orden: number })[] = []
  for (const m of d.movimientos) {
    if (m.neumatico_id !== n.id || m.profundidad_mm == null) continue
    const renovacion = /banda renovada/i.test(m.motivo ?? '')
    const orden = m.tipo === 'montaje' ? 0 : m.tipo === 'rotacion' ? 1 : 3
    lista.push({ fecha: m.fecha.slice(0, 10), mm: m.profundidad_mm, activoId: renovacion ? null : m.activo_id, km: m.km, horas: m.horas, inicio: m.tipo === 'montaje', fin: m.tipo !== 'montaje' && m.tipo !== 'rotacion', renovacion, orden })
  }
  const insp = new Map(d.inspecciones.map((i) => [i.id, i]))
  for (const x of d.inspeccionNeumaticos) {
    const i = insp.get(x.inspeccion_id)
    if (x.neumatico_id !== n.id || x.profundidad_min_mm == null || !i) continue
    lista.push({ fecha: i.fecha.slice(0, 10), mm: x.profundidad_min_mm, activoId: i.activo_id, km: i.km, horas: i.horas, inicio: false, fin: false, renovacion: false, orden: 2 })
  }
  // Mismo día: montaje, rotación, inspección y desmontaje, en ese orden
  return lista
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.orden - b.orden || (a.km ?? a.horas ?? 0) - (b.km ?? b.horas ?? 0))
    .map(({ orden: _, ...m }) => m)
}

/** Un tramo entre dos mediciones del mismo montaje. */
export interface TramoBanda {
  activoId: string
  hasta: string
  uso: number
  mm: number
  /** Tramo de la banda original (antes de cualquier renovación) */
  original: boolean
}

/**
 * Tramos entre mediciones seguidas dentro del mismo montaje: lo que
 * recorrió (km u h, según `u`) y lo que se gastó (mm; puede salir
 * negativo por el error de medir, y así se compensa).
 */
export function tramosBanda(h: MedidaBanda[], u: Unidad | ((activoId: string) => Unidad)): TramoBanda[] {
  const tramos: TramoBanda[] = []
  let original = true
  for (let i = 1; i < h.length; i++) {
    const a = h[i - 1]
    const b = h[i]
    if (b.renovacion) original = false
    if (a.fin || b.inicio || b.renovacion || !a.activoId || a.activoId !== b.activoId) continue
    const un = typeof u === 'function' ? u(a.activoId) : u
    const la = lectura(a, un)
    const lb = lectura(b, un)
    if (la == null || lb == null || lb < la) continue
    tramos.push({ activoId: a.activoId, hasta: b.fecha, uso: lb - la, mm: a.mm - b.mm, original })
  }
  return tramos
}

/** Desgaste (mm) medido en un activo entre dos fechas, solo de la banda original. */
export function desgasteEnActivo(h: MedidaBanda[], activoId: string, u: Unidad, desde: string | null, hasta: string): number {
  const mm = tramosBanda(h, u)
    .filter((t) => t.original && t.activoId === activoId && (!desde || t.hasta >= desde) && t.hasta <= hasta)
    .reduce((s, t) => s + t.mm, 0)
  return Math.max(0, mm)
}

/** Costo de cada mm útil de la banda original: costo ÷ (profundidad de nuevo − 1,5). */
export function costoPorMm(n: Pick<Neumatico, 'costo' | 'profundidad_inicial_mm'>): number | null {
  if (n.costo == null || n.costo <= 0 || n.profundidad_inicial_mm == null) return null
  const util = n.profundidad_inicial_mm - REMANENTE_MM
  return util > 0 ? n.costo / util : null
}

export interface ProyeccionNeumatico {
  unidad: Unidad
  /** Km u horas recorridos entre mediciones */
  usoMedido: number
  mmGastados: number
  /** Km (u horas) por cada mm de banda: la base de la regla de tres */
  porMm: number
  /** Profundidad de la banda nueva (la de compra o la de la última renovación) */
  mmNuevo: number | null
  /** Duración total proyectada de la banda, de nueva a 1,5 mm */
  vidaTotal: number | null
  mmUltima: number
  fechaUltima: string
  /** Lo que le queda desde la última medición hasta 1,5 mm */
  restante: number
  /** Lectura del activo donde llega a 1,5 mm (si está montado) */
  lecturaRetiro: number | null
  /** Lo que le queda desde la lectura actual del activo */
  restanteHoy: number | null
  /** Profundidad estimada hoy (la medida menos lo recorrido después) */
  mmHoy: number | null
  /** Fecha estimada en que llega a 1,5 mm, según lo que trabaja el activo */
  fechaRetiro: string | null
  /** Costo por km (u hora) de la banda original */
  costoPorUnidad: number | null
  /** Menos de 4 mm medidos: puede moverse bastante con las próximas mediciones */
  preliminar: boolean
  /** La tasa sale de la banda anterior porque la renovada aún no tiene desgaste medido */
  tasaBandaAnterior: boolean
  /** Ya está en 1,5 mm o menos */
  llego: boolean
}

/**
 * Proyección de duración por regla de tres: con lo que recorrió y lo
 * que gastó (km por mm), cuánto le falta hasta el remanente de 1,5 mm,
 * cuando toca sustituirlo o mandarlo a renovar si la carcasa está buena.
 * Devuelve el motivo si todavía no se puede proyectar.
 */
export function proyeccionNeumatico(
  n: Pick<Neumatico, 'id' | 'costo' | 'profundidad_inicial_mm' | 'renovaciones' | 'estado' | 'activo_id'>,
  d: Pick<Datos, 'movimientos' | 'inspecciones' | 'inspeccionNeumaticos' | 'activos' | 'lecturas' | 'combustible' | 'servicios' | 'costos'>,
  hoy = new Date().toISOString().slice(0, 10),
): { proyeccion: ProyeccionNeumatico | null; motivo: string | null } {
  const h = historialBanda(n, d)
  const ultima = h[h.length - 1]
  if (!ultima) return { proyeccion: null, motivo: 'Sin profundidades medidas.' }
  const activos = new Map(d.activos.map((a) => [a.id, a]))
  const unidadDe = (id: string) => unidadPrincipal(activos.get(id)?.medidor ?? 'km')
  const montadoEn = n.estado === 'montado' && n.activo_id ? activos.get(n.activo_id) ?? null : null
  const tramos = tramosBanda(h, unidadDe)
  const unidad: Unidad = montadoEn ? unidadPrincipal(montadoEn.medidor) : tramos.length ? unidadDe(tramos[tramos.length - 1].activoId) : 'km'
  const deUnidad = tramos.filter((t) => unidadDe(t.activoId) === unidad)
  const renovado = (n.renovaciones ?? 0) > 0
  const actuales = renovado ? deUnidad.filter((t) => !t.original) : deUnidad
  const suma = (ts: TramoBanda[]) => ts.reduce((s, t) => ({ uso: s.uso + t.uso, mm: s.mm + t.mm }), { uso: 0, mm: 0 })
  let base = suma(actuales)
  let tasaBandaAnterior = false
  if (renovado && base.mm < MM_MINIMO_PROYECCION) {
    const anterior = suma(deUnidad)
    if (anterior.mm >= MM_MINIMO_PROYECCION) {
      base = anterior
      tasaBandaAnterior = true
    }
  }
  if (base.uso <= 0 || base.mm < MM_MINIMO_PROYECCION) {
    return { proyeccion: null, motivo: `Hace falta medir al menos ${MM_MINIMO_PROYECCION} mm de desgaste en el activo (montaje e inspección con ${unidad === 'km' ? 'odómetro' : 'horómetro'}) para proyectar.` }
  }
  const porMm = base.uso / base.mm
  // Banda nueva: la última renovación o la de compra
  const ultimaRenovacion = [...h].reverse().find((m) => m.renovacion)
  const mmNuevo = renovado ? ultimaRenovacion?.mm ?? null : n.profundidad_inicial_mm
  const vidaTotal = mmNuevo != null && mmNuevo > REMANENTE_MM ? (mmNuevo - REMANENTE_MM) * porMm : null
  const restante = Math.max(0, (ultima.mm - REMANENTE_MM) * porMm)

  let lecturaRetiro: number | null = null
  let restanteHoy: number | null = null
  let mmHoy: number | null = null
  let fechaRetiro: string | null = null
  if (montadoEn && ultima.activoId === montadoEn.id) {
    const enUltima = lectura(ultima, unidad)
    const actual = lecturaActual(montadoEn, unidad)
    if (enUltima != null) {
      lecturaRetiro = enUltima + restante
      if (actual != null) {
        restanteHoy = Math.max(0, lecturaRetiro - Math.max(actual, enUltima))
        mmHoy = Math.max(0, ultima.mm - (Math.max(actual, enUltima) - enUltima) / porMm)
      }
      const diario = usoPorDia(lecturasActivo(montadoEn, d, unidad), unidad)
      if (diario && restanteHoy != null) {
        const f = new Date(hoy + 'T12:00:00')
        f.setDate(f.getDate() + Math.round(restanteHoy / diario))
        fechaRetiro = f.toISOString().slice(0, 10)
      }
    }
  }
  const costo = !renovado ? costoPorMm(n) : null
  return {
    proyeccion: {
      unidad,
      usoMedido: base.uso,
      mmGastados: base.mm,
      porMm,
      mmNuevo,
      vidaTotal,
      mmUltima: ultima.mm,
      fechaUltima: ultima.fecha,
      restante,
      lecturaRetiro,
      restanteHoy,
      mmHoy,
      fechaRetiro,
      costoPorUnidad: costo != null ? costo / porMm : null,
      preliminar: base.mm < MM_PROYECCION_FIRME,
      tasaBandaAnterior,
      llego: (mmHoy ?? ultima.mm) <= REMANENTE_MM,
    },
    motivo: null,
  }
}

// ------------------------------------------------------------
// Dinero perdido por presión fuera de la ideal
// ------------------------------------------------------------
/**
 * Vida de la banda según la presión con que rodó (presión ÷ ideal), de la
 * curva de TMC (RP 235A, citada por la prensa del ramo): 10 % por debajo
 * pierde entre 9 y 16 % de vida (se toma 12 %), 20 % por debajo pierde
 * 30 %, y 10 % por encima gasta 5 % más. Fuera de 60–120 % se queda en
 * el extremo: ahí el problema ya no es el desgaste sino la carcasa.
 */
export const CURVA_PRESION_VIDA: [number, number][] = [
  [0.6, 0.34],
  [0.8, 0.7],
  [0.9, 0.88],
  [1, 1],
  [1.1, 1 / 1.05],
  [1.2, 1 / 1.1],
]

/**
 * Combustible de más por cada 10 % de baja presión promedio del activo.
 * Las fuentes van de 0,2 % a 1 %; se toma 0,5 %, conservador.
 */
export const COMBUSTIBLE_POR_10_BAJO = 0.005

/** Fracción de la vida de la banda que se logra rodando a esa proporción de la presión ideal. */
export function vidaPorPresion(proporcion: number): number {
  const c = CURVA_PRESION_VIDA
  if (proporcion <= c[0][0]) return c[0][1]
  if (proporcion >= c[c.length - 1][0]) return c[c.length - 1][1]
  for (let i = 1; i < c.length; i++) {
    const [x1, y1] = c[i]
    const [x0, y0] = c[i - 1]
    if (proporcion <= x1) return y0 + ((proporcion - x0) / (x1 - x0)) * (y1 - y0)
  }
  return 1
}

export interface TramoPresion {
  neumaticoId: string
  activoId: string
  posicion: string
  /** Fecha de la inspección que cierra el tramo */
  fecha: string
  unidad: Unidad
  uso: number
  /** Presión con que se estima que rodó: el promedio entre la dejada en la inspección anterior y la encontrada en esta */
  presionRodada: number
  ideal: number
  proporcion: number
  /** Desgaste de más, en fracción (0,25 = 25 % más rápido) */
  desgasteExtra: number
  /** Dinero perdido por el desgaste de más; null si el neumático no tiene costo por km */
  dinero: number | null
}

export interface PerdidaActivo {
  activoId: string
  unidad: Unidad
  desgaste: number
  combustible: number
  total: number
  /** Km u horas cubiertos por las inspecciones */
  uso: number
  tramos: TramoPresion[]
  /** Tramos con presión fuera de la ideal cuyo neumático no tiene costo */
  sinCosto: number
}

/**
 * Dinero perdido por presión fuera de la ideal, entre inspecciones:
 *  * Desgaste: cada neumático rodó el tramo a una presión estimada; según
 *    la curva TMC gastó (1 ÷ vida − 1) de más, a su costo por km.
 *  * Combustible: la baja presión promedio del activo en cada inspección
 *    sube el consumo 0,5 % por cada 10 %, a su costo de combustible por km.
 * El primer tramo de cada neumático empieza en su montaje o en su
 * primera inspección; desmontarlo corta el tramo.
 */
export function perdidaPorPresion(d: Datos, desde: string | null, hasta: string): Map<string, PerdidaActivo> {
  const hastaD = hasta.slice(0, 10)
  const neumaticos = new Map(d.neumaticos.map((n) => [n.id, n]))
  // Costo por km de cada neumático: el medido, o su costo por mm al ritmo promedio de la flota
  const proyecciones = new Map(d.neumaticos.map((n) => [n.id, proyeccionNeumatico(n, d, hastaD).proyeccion]))
  const promedioPorMm = (u: Unidad) => {
    const v = [...proyecciones.values()].filter((p): p is ProyeccionNeumatico => p != null && p.unidad === u && !p.preliminar).map((p) => p.porMm)
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
  }
  const ritmo = { km: promedioPorMm('km'), horas: promedioPorMm('horas') }
  const costoPorUso = (id: string, u: Unidad): number | null => {
    const p = proyecciones.get(id)
    if (p?.costoPorUnidad != null && p.unidad === u) return p.costoPorUnidad
    const n = neumaticos.get(id)
    const porMm = n && (n.renovaciones ?? 0) === 0 ? costoPorMm(n) : null
    return porMm != null && ritmo[u] ? porMm / ritmo[u]! : null
  }

  const resultado = new Map<string, PerdidaActivo>()
  for (const activo of d.activos) {
    const u = unidadPrincipal(activo.medidor)
    const combustibleKm = costoOperacion(activo, d, null, hastaD)?.partes.find((p) => p.rubro === 'combustible')?.porUnidad ?? 0
    type Evento = { fecha: string; orden: number; fin?: string; inicio?: string; lectura: number | null; inspeccionId?: string }
    const eventos: Evento[] = []
    for (const m of d.movimientos) {
      if (m.activo_id !== activo.id) continue
      if (m.tipo === 'montaje') eventos.push({ fecha: m.fecha.slice(0, 10), orden: 0, inicio: m.neumatico_id, lectura: lectura(m, u) })
      else if (m.tipo !== 'rotacion') eventos.push({ fecha: m.fecha.slice(0, 10), orden: 2, fin: m.neumatico_id, lectura: null })
    }
    for (const i of d.inspecciones) if (i.activo_id === activo.id) eventos.push({ fecha: i.fecha.slice(0, 10), orden: 1, lectura: lectura(i, u), inspeccionId: i.id })
    eventos.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.orden - b.orden)

    const previo = new Map<string, { lectura: number; dejada: number | null }>()
    let previaInspeccion: number | null = null
    const r: PerdidaActivo = { activoId: activo.id, unidad: u, desgaste: 0, combustible: 0, total: 0, uso: 0, tramos: [], sinCosto: 0 }
    for (const ev of eventos) {
      if (ev.inicio) {
        if (ev.lectura != null) previo.set(ev.inicio, { lectura: ev.lectura, dejada: null })
        continue
      }
      if (ev.fin) {
        previo.delete(ev.fin)
        continue
      }
      if (ev.lectura == null) continue
      const enPeriodo = (!desde || ev.fecha >= desde) && ev.fecha <= hastaD
      const bajos: number[] = []
      for (const x of d.inspeccionNeumaticos) {
        if (x.inspeccion_id !== ev.inspeccionId || !x.neumatico_id) continue
        const p = previo.get(x.neumatico_id)
        const dejada = x.presion_dejada_psi ?? x.presion_psi
        if (x.presion_psi != null && x.presion_ideal_psi) {
          const rodada = p?.dejada != null ? (p.dejada + x.presion_psi) / 2 : x.presion_psi
          const proporcion = rodada / x.presion_ideal_psi
          bajos.push(Math.max(0, 1 - proporcion))
          if (p && enPeriodo && ev.lectura > p.lectura) {
            const uso = ev.lectura - p.lectura
            const desgasteExtra = 1 / vidaPorPresion(proporcion) - 1
            const costo = costoPorUso(x.neumatico_id, u)
            const dinero = costo != null ? costo * uso * desgasteExtra : null
            if (dinero == null && desgasteExtra > 0) r.sinCosto++
            r.tramos.push({ neumaticoId: x.neumatico_id, activoId: activo.id, posicion: x.posicion, fecha: ev.fecha, unidad: u, uso, presionRodada: rodada, ideal: x.presion_ideal_psi, proporcion, desgasteExtra, dinero })
            r.desgaste += dinero ?? 0
          }
        }
        previo.set(x.neumatico_id, { lectura: ev.lectura, dejada })
      }
      if (previaInspeccion != null && enPeriodo && ev.lectura > previaInspeccion && bajos.length) {
        const uso = ev.lectura - previaInspeccion
        const bajoPromedio = bajos.reduce((a, b) => a + b, 0) / bajos.length
        r.combustible += combustibleKm * uso * (bajoPromedio / 0.1) * COMBUSTIBLE_POR_10_BAJO
        r.uso += uso
      }
      previaInspeccion = ev.lectura
    }
    r.total = r.desgaste + r.combustible
    if (r.tramos.length || r.total) resultado.set(activo.id, r)
  }
  return resultado
}

// ------------------------------------------------------------
// Evaluación de la medición en la inspección
// ------------------------------------------------------------
/** Rendimiento (km/mm) por debajo de este % del promedio o de su propio historial: revisar. */
export const RENDIMIENTO_MINIMO = 0.75
/** Diferencia entre ranuras de un mismo neumático que ya es desgaste irregular (mm). */
export const DIFERENCIA_RANURAS_MM = 2
/** Diferencia máxima de profundidad entre duales (mm). */
export const DIFERENCIA_DUALES_MM = 3

export type TipoAlertaMedida = 'sube' | 'acelerado' | 'bajo_promedio' | 'irregular' | 'duales' | 'remanente'

export interface AlertaMedida {
  tipo: TipoAlertaMedida
  texto: string
}

export interface EvaluacionMedida {
  /** Última profundidad conocida antes de esta inspección */
  previa: { mm: number; fecha: string; lectura: number | null } | null
  /** Rendimiento de este tramo (desde la medición anterior del mismo montaje) */
  tramo: { uso: number; mm: number; porMm: number | null } | null
  antes: ProyeccionNeumatico | null
  /** Proyección contando esta medición */
  ahora: ProyeccionNeumatico | null
  /** Rendimiento promedio de la flota (misma medida si hay, si no todas) */
  promedio: { porMm: number; neumaticos: number; deMedida: boolean } | null
  alertas: AlertaMedida[]
}

/** Pareja dual de una posición ("2IE" ↔ "2II", "2DI" ↔ "2DE"); null si es sencilla. */
/** Número con hasta 1 decimal, con coma. */
const mm1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('es-VE')

export function parejaDual(pos: string): string | null {
  const m = /^(\d+)(IE|II|DI|DE)$/.exec(pos)
  if (!m) return null
  const otra: Record<string, string> = { IE: 'II', II: 'IE', DI: 'DE', DE: 'DI' }
  return m[1] + otra[m[2]]
}

/**
 * Evalúa la profundidad que se está anotando: la compara con la última,
 * calcula la proyección con esta medida (regla de tres km/mm) y la
 * compara con su propio historial y con el promedio de la flota. Las
 * alertas piden revisar en el momento, con el vehículo al frente: volver
 * a medir y mirar si hay desgaste irregular o arrastre lateral.
 */
export function evaluarMedida(p: {
  n: Neumatico
  activo: Activo
  d: Datos
  /** Lectura del activo en esta inspección (km u h) */
  lectura: number | null
  ranuras: (number | null)[]
  /** Profundidad mínima del par dual en esta inspección */
  mmPareja?: number | null
  hoy?: string
}): EvaluacionMedida {
  const { n, activo, d } = p
  const u = unidadPrincipal(activo.medidor)
  const hoy = p.hoy ?? new Date().toISOString().slice(0, 10)
  const valores = p.ranuras.filter((x): x is number => x != null && !isNaN(x))
  const mm = valores.length ? Math.min(...valores) : null
  const alertas: AlertaMedida[] = []
  const h = historialBanda(n, d)
  const ultima = h[h.length - 1]
  const previa = ultima ? { mm: ultima.mm, fecha: ultima.fecha, lectura: lectura(ultima, u) } : null
  const antes = proyeccionNeumatico(n, d, hoy).proyeccion

  // Promedio de la flota (sin este neumático), con proyecciones firmes
  const firmes = d.neumaticos
    .filter((x) => x.id !== n.id)
    .map((x) => ({ x, pr: proyeccionNeumatico(x, d, hoy).proyeccion }))
    .filter((y): y is { x: Neumatico; pr: ProyeccionNeumatico } => y.pr != null && !y.pr.preliminar && y.pr.unidad === u)
  const deMedida = firmes.filter((y) => n.medida && y.x.medida?.toUpperCase() === n.medida.toUpperCase())
  const base = deMedida.length >= 2 ? deMedida : firmes.length >= 2 ? firmes : []
  const promedio = base.length ? { porMm: base.reduce((t, y) => t + y.pr.porMm, 0) / base.length, neumaticos: base.length, deMedida: base === deMedida } : null

  let tramo: EvaluacionMedida['tramo'] = null
  let ahora: ProyeccionNeumatico | null = null
  if (mm != null) {
    if (valores.length >= 2 && Math.max(...valores) - mm >= DIFERENCIA_RANURAS_MM) {
      alertas.push({ tipo: 'irregular', texto: `Las ranuras difieren ${mm1(Math.max(...valores) - mm)} mm: desgaste irregular. Mira si un hombro está más gastado o si hay arrastre lateral (plumas).` })
    }
    if (p.mmPareja != null && Math.abs(p.mmPareja - mm) > DIFERENCIA_DUALES_MM) {
      alertas.push({ tipo: 'duales', texto: `Difiere ${mm1(Math.abs(p.mmPareja - mm))} mm de su pareja dual (máximo ${DIFERENCIA_DUALES_MM} mm): el más gastado arrastra y se gasta más rápido.` })
    }
    // Un neumático no recupera banda: cualquier valor mayor que la lectura
    // anterior es ilógico y hay que chequearlo o confirmarlo (Andrea, 28/nov/2026)
    if (previa && mm > previa.mm) {
      alertas.push({ tipo: 'sube', texto: `Ilógico: ${mm1(mm)} mm es más que la lectura anterior (${mm1(previa.mm)} mm, ${previa.fecha.split('-').reverse().join('/')}) y un neumático no recupera banda. Chequea la medida (fuera de los testigos de desgaste, sin piedras, profundímetro en cero) o confírmala.` })
    }
    if (mm <= REMANENTE_MM) {
      alertas.push({ tipo: 'remanente', texto: `Llegó al remanente de ${mm1(REMANENTE_MM)} mm: sustituirlo, o mandarlo a renovar si la carcasa está buena (sin cortes, bultos ni separaciones).` })
    }
    // Tramo desde la medición anterior del mismo montaje
    if (ultima && !ultima.fin && ultima.activoId === activo.id && p.lectura != null) {
      const la = lectura(ultima, u)
      if (la != null && p.lectura >= la) {
        const gasto = ultima.mm - mm
        tramo = { uso: p.lectura - la, mm: gasto, porMm: gasto > 0 ? (p.lectura - la) / gasto : null }
      }
    }
    // Proyección con esta medición: se agrega como una inspección más
    if (p.lectura != null && n.estado === 'montado' && n.activo_id === activo.id) {
      const idI = '__nueva__'
      const d2: Datos = {
        ...d,
        inspecciones: [...d.inspecciones, { id: idI, empresa_id: n.empresa_id, activo_id: activo.id, fecha: hoy + 'T23:59:59Z', km: u === 'km' ? p.lectura : null, horas: u === 'horas' ? p.lectura : null, notas: null }],
        inspeccionNeumaticos: [...d.inspeccionNeumaticos, { id: idI, empresa_id: n.empresa_id, inspeccion_id: idI, neumatico_id: n.id, posicion: n.posicion ?? '', presion_psi: null, presion_ideal_psi: null, profundidades_mm: valores, profundidad_min_mm: mm, valvula: null, observacion: null }],
      }
      ahora = proyeccionNeumatico(n, d2, hoy).proyeccion
    }
    const pct = (x: number) => Math.round((1 - x) * 100)
    if (tramo?.porMm != null && tramo.mm >= 1 && antes && tramo.porMm < antes.porMm * RENDIMIENTO_MINIMO) {
      alertas.push({ tipo: 'acelerado', texto: `En este tramo rindió ${Math.round(tramo.porMm).toLocaleString('es-VE')} ${u === 'km' ? 'km' : 'h'}/mm, ${pct(tramo.porMm / antes.porMm)} % menos que su historial: se aceleró el desgaste.` })
    }
    if (ahora && promedio && ahora.porMm < promedio.porMm * RENDIMIENTO_MINIMO) {
      alertas.push({ tipo: 'bajo_promedio', texto: `Rinde ${Math.round(ahora.porMm).toLocaleString('es-VE')} ${u === 'km' ? 'km' : 'h'}/mm, ${pct(ahora.porMm / promedio.porMm)} % menos que el promedio de ${promedio.deMedida ? `la medida ${n.medida}` : 'la flota'} (${Math.round(promedio.porMm).toLocaleString('es-VE')}).` })
    }
  }
  return { previa, tramo, antes, ahora, promedio, alertas }
}

/**
 * Alarma de profundidad ilógica (Andrea, 28/nov/2026): la última medida
 * del neumático es mayor que la anterior de la misma banda. Un neumático
 * no recupera banda; queda en alarma hasta que una inspección nueva dé
 * un valor coherente. La banda renovada empieza de nuevo y no cuenta.
 */
export function profundidadIlogica(n: { id: string }, d: Pick<Datos, 'movimientos' | 'inspecciones' | 'inspeccionNeumaticos'>): { mm: number; anterior: number; fecha: string; fechaAnterior: string; activoId: string | null } | null {
  const h = historialBanda(n, d)
  if (h.length < 2) return null
  const ultima = h[h.length - 1]
  const anterior = h[h.length - 2]
  if (ultima.renovacion || ultima.mm <= anterior.mm) return null
  return { mm: ultima.mm, anterior: anterior.mm, fecha: ultima.fecha, fechaAnterior: anterior.fecha, activoId: ultima.activoId }
}

// ------------------------------------------------------------
// Costo por km (u hora) proyectado de cada activo
// ------------------------------------------------------------
export type RubroKm = 'neumaticos' | 'aceites' | 'rellenos' | 'combustible' | 'mantenimiento' | 'fijos' | 'depreciacion' | 'indirectos'

export interface LineaKm {
  rubro: RubroKm
  /** Qué es: posición del neumático, compartimiento, etc. */
  detalle: string
  porUnidad: number
  /** Cómo se calculó, en palabras */
  base: string
  /** Proyectado (estructural) o real (lo gastado ÷ lo trabajado) */
  tipo: 'proyectado' | 'real'
  /** Estimado con el promedio de la flota (sin datos propios) */
  estimado?: boolean
}

export interface CostoKmActivo {
  unidad: Unidad
  porUnidad: number
  lineas: LineaKm[]
  /** Lo que no se pudo pasar a costo por km, y por qué */
  faltan: { rubro: RubroKm; detalle: string; motivo: string }[]
  /** De todo lo anterior, lo que se pierde por presión fuera de la ideal */
  perdidaPresion: number | null
  /** Gastos fortuitos de los últimos 12 meses (choque, robo…): reales, pero fuera del costo por km */
  fortuitos: Costo[]
  /** Km (u horas) que trabaja al mes, al ritmo de sus lecturas */
  usoMes: number | null
  /** Costo por km cargado, si tiene el % de retorno vacío */
  porUnidadCargado: number | null
  /** Con costos fijos, depreciación e indirectos (versión paga) */
  completo: boolean
}

/**
 * Costo por km (u hora) de un activo, para decirle al dueño cuánto le
 * cuesta cada km (Andrea, 29/nov/2026). Lo que se gasta a saltos se
 * proyecta para que no dependa del mes:
 *  * Neumáticos: por cada neumático montado, su costo ÷ su vida
 *    proyectada (regla de tres km/mm hasta 1,5 mm). Si aún no tiene
 *    desgaste medido, con el rendimiento promedio de su medida o de la
 *    flota (estimado).
 *  * Aceites: por compartimiento, lo que costó el último cambio ÷ el
 *    intervalo (el real entre los dos últimos cambios, si no el que usa
 *    el cliente, o los días del intervalo al ritmo del activo).
 * Lo que se gasta seguido va como real: combustible (6 meses), rellenos y
 * engrase y mantenimiento (12 meses), lo gastado ÷ lo trabajado.
 */
export function costoKmActivo(activo: Activo, d: Datos, hoy = new Date().toISOString().slice(0, 10), opciones: { completo?: boolean } = {}): CostoKmActivo {
  const u = unidadPrincipal(activo.medidor)
  const un = u === 'km' ? 'km' : 'h'
  const fmt = (v: number) => Math.round(v).toLocaleString('es-VE')
  const lineas: LineaKm[] = []
  const faltan: CostoKmActivo['faltan'] = []

  // Neumáticos montados
  const proy = new Map(d.neumaticos.map((n) => [n.id, proyeccionNeumatico(n, d, hoy).proyeccion]))
  const firmes = d.neumaticos
    .map((n) => ({ n, p: proy.get(n.id) }))
    .filter((y): y is { n: Neumatico; p: ProyeccionNeumatico } => y.p != null && !y.p.preliminar && y.p.unidad === u)
  const promedio = (medida: string | null) => {
    const deMedida = firmes.filter((y) => medida && y.n.medida?.toUpperCase() === medida.toUpperCase())
    const base = deMedida.length >= 2 ? deMedida : firmes.length >= 2 ? firmes : []
    return base.length ? { porMm: base.reduce((t, y) => t + y.p.porMm, 0) / base.length, deMedida: base === deMedida } : null
  }
  const montados = d.neumaticos.filter((n) => n.estado === 'montado' && n.activo_id === activo.id).sort((a, b) => (a.posicion ?? '').localeCompare(b.posicion ?? '', 'es', { numeric: true }))
  for (const n of montados) {
    const detalle = `${n.posicion ?? ''} · ${n.marca_fuego || (n.numero != null ? `N-${String(n.numero).padStart(4, '0')}` : 'sin serial')}`
    const p = proy.get(n.id)
    if (p?.costoPorUnidad != null && p.unidad === u && p.vidaTotal) {
      lineas.push({ rubro: 'neumaticos', detalle, porUnidad: p.costoPorUnidad, tipo: 'proyectado', base: `US$ ${n.costo} ÷ ${fmt(p.vidaTotal)} ${un} de vida proyectada${p.preliminar ? ' (preliminar)' : ''}` })
      continue
    }
    if ((n.renovaciones ?? 0) > 0) {
      faltan.push({ rubro: 'neumaticos', detalle, motivo: 'renovado: falta el costo de la renovación' })
      continue
    }
    const porMm = costoPorMm(n)
    const prom = promedio(n.medida)
    if (porMm != null && prom) {
      const vida = (n.profundidad_inicial_mm! - REMANENTE_MM) * prom.porMm
      lineas.push({ rubro: 'neumaticos', detalle, porUnidad: porMm / prom.porMm, tipo: 'proyectado', estimado: true, base: `US$ ${n.costo} ÷ ${fmt(vida)} ${un} (rendimiento promedio de ${prom.deMedida ? 'su medida' : 'la flota'}; aún sin desgaste propio medido)` })
    } else {
      faltan.push({ rubro: 'neumaticos', detalle, motivo: porMm == null ? 'sin costo o sin profundidad de nuevo' : 'sin desgaste medido ni promedio de la flota todavía' })
    }
  }

  // Aceites: último cambio ÷ intervalo
  const puntos = lecturasActivo(activo, d, u)
  const diario = usoPorDia(puntos, u)
  for (const c of d.compartimientos.filter((x) => x.activo_id === activo.id)) {
    const cambios = d.servicios
      .filter((s) => s.compartimiento_id === c.id && s.tipo === 'cambio')
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (lectura(b, u) ?? 0) - (lectura(a, u) ?? 0))
    const ultimo = cambios.find((s) => totalServicio(s) > 0)
    if (!ultimo) {
      faltan.push({ rubro: 'aceites', detalle: c.componente, motivo: 'sin un cambio con costo registrado' })
      continue
    }
    const costo = totalServicio(ultimo)
    const l0 = lectura(ultimo, u)
    const anterior = cambios.find((s) => s !== ultimo && lectura(s, u) != null && l0 != null && lectura(s, u)! < l0)
    let intervalo: number | null = null
    let deDonde = ''
    if (anterior && l0 != null) {
      intervalo = l0 - lectura(anterior, u)!
      deDonde = 'entre los dos últimos cambios'
    } else if ((u === 'km' ? c.intervalo_km : c.intervalo_horas) != null) {
      intervalo = (u === 'km' ? c.intervalo_km : c.intervalo_horas)!
      deDonde = 'intervalo del compartimiento'
    } else if (c.intervalo_dias && diario) {
      intervalo = c.intervalo_dias * diario
      deDonde = `${c.intervalo_dias} días al ritmo del activo`
    }
    if (!intervalo || intervalo <= 0) {
      faltan.push({ rubro: 'aceites', detalle: c.componente, motivo: 'sin intervalo de cambio' })
      continue
    }
    lineas.push({ rubro: 'aceites', detalle: c.componente, porUnidad: costo / intervalo, tipo: 'proyectado', base: `US$ ${costo.toLocaleString('es-VE', { maximumFractionDigits: 2 })} cada ${fmt(intervalo)} ${un} (${deDonde})` })
  }

  // Reales: lo gastado ÷ lo trabajado
  const mesesAtras = (m: number) => {
    const f = new Date(hoy + 'T12:00:00')
    f.setMonth(f.getMonth() - m)
    return f.toISOString().slice(0, 10)
  }
  const real = (rubro: RubroKm, detalle: string, meses: number, monto: (desde: string) => number) => {
    const desde = mesesAtras(meses)
    const periodo = usoEnPeriodo(puntos, desde, hoy)
    const m = monto(desde)
    if (periodo && m > 0) lineas.push({ rubro, detalle, porUnidad: m / periodo.uso, tipo: 'real', base: `US$ ${m.toLocaleString('es-VE', { maximumFractionDigits: 2 })} en ${fmt(periodo.uso)} ${un} (últimos ${meses} meses)` })
  }
  const enRango = (f: string, desde: string) => f.slice(0, 10) >= desde && f.slice(0, 10) <= hoy
  real('combustible', 'Combustible', 6, (desde) => d.combustible.filter((c) => c.activo_id === activo.id && enRango(c.fecha, desde)).reduce((t, c) => t + (c.costo_total ?? 0), 0))
  real('rellenos', 'Rellenos, filtros sueltos y engrase', 12, (desde) => d.servicios.filter((s) => s.activo_id === activo.id && s.tipo !== 'cambio' && enRango(s.fecha, desde)).reduce((t, s) => t + totalServicio(s), 0))
  const deUso = d.costos.filter((c) => c.activo_id === activo.id && !esFortuito(c))
  real('mantenimiento', 'Mantenimiento y reparaciones por uso', 12, (desde) => deUso.filter((c) => c.cuenta !== 'neumaticos_rines' && enRango(c.fecha, desde)).reduce((t, c) => t + c.monto, 0))
  // La compra de los neumáticos ya está en su línea; aquí van reparaciones, renovaciones y rines
  real('neumaticos', 'Reparaciones, renovaciones y rines', 12, (desde) => deUso.filter((c) => c.cuenta === 'neumaticos_rines' && enRango(c.fecha, desde)).reduce((t, c) => t + c.monto, 0))
  // Fortuitos de los últimos 12 meses: aparte
  const desde12 = mesesAtras(12)
  const fortuitos = d.costos.filter((c) => c.activo_id === activo.id && esFortuito(c) && enRango(c.fecha, desde12)).sort((a, b) => b.fecha.localeCompare(a.fecha))

  // Fijos, depreciación e indirectos (versión paga): mensuales ÷ lo que trabaja al mes
  const usoMes = diario ? diario * DIAS_MES : null
  if (opciones.completo) {
    const fijos = fijosDelActivo(activo, d, hoy)
    const porMes = (rubro: RubroKm, detalle: string, mensual: number, base: string) => {
      if (usoMes) lineas.push({ rubro, detalle, porUnidad: mensual / usoMes, tipo: 'proyectado', base: `${base} ÷ ${fmt(usoMes)} ${un} al mes` })
      else faltan.push({ rubro, detalle, motivo: 'faltan lecturas para saber cuánto trabaja al mes' })
    }
    for (const f of fijos.fijos) porMes('fijos', f.detalle, f.mensual, `US$ ${fmt(f.mensual)} al mes`)
    if (fijos.depreciacion) porMes('depreciacion', 'Depreciación', fijos.depreciacion.mensual, fijos.depreciacion.base)
    else faltan.push({ rubro: 'depreciacion', detalle: 'Depreciación', motivo: 'falta el valor de reposición y la vida útil del activo' })
    if (fijos.indirecto) porMes('indirectos', 'Costos indirectos de la empresa', fijos.indirecto.mensual, fijos.indirecto.base)
    if (!fijos.fijos.some((f) => f.concepto === 'chofer')) faltan.push({ rubro: 'fijos', detalle: 'Operador', motivo: 'falta el sueldo del operador con prestaciones' })
    if (!fijos.fijos.some((f) => f.concepto === 'seguro')) faltan.push({ rubro: 'fijos', detalle: 'Seguro', motivo: 'falta la póliza (si no tiene, ignóralo)' })
  }

  // Lo perdido por presión, en los últimos 6 meses, por km
  const perd = perdidaPorPresion(d, mesesAtras(6), hoy).get(activo.id)
  const periodo6 = usoEnPeriodo(puntos, mesesAtras(6), hoy)
  const total = lineas.reduce((t, l) => t + l.porUnidad, 0)
  const vacio = activo.pct_retorno_vacio
  return {
    usoMes,
    completo: !!opciones.completo,
    porUnidadCargado: vacio != null && vacio >= 0 && vacio < 100 && total > 0 ? total / (1 - vacio / 100) : null,
    unidad: u,
    porUnidad: total,
    lineas,
    faltan,
    perdidaPresion: perd && periodo6 && perd.total > 0 ? perd.total / periodo6.uso : null,
    fortuitos,
  }
}

// ------------------------------------------------------------
// Gasto por uso o fortuito
// ------------------------------------------------------------
export type Naturaleza = 'uso' | 'fortuito'

/**
 * Palabras que delatan un gasto fortuito (Andrea, 29/nov/2026): le pasaría
 * igual a un camión nuevo o usado, no viene del uso. Se buscan en la
 * descripción, sin acentos.
 */
const FORTUITOS: [RegExp, string][] = [
  [/\b(choque|chocad|choco|colision|accidente|siniestro|percance)/, 'choque o accidente'],
  [/\b(volcad|volcamiento|volco|vuelco)/, 'volcamiento'],
  [/\b(vandal|robo|robad|robaron|hurto|hurtad|sustraj|desvalij)/, 'robo o vandalismo'],
  [/\b(espejo|retrovisor)/, 'espejo'],
  [/\bparabrisas/, 'parabrisas'],
  [/\b(vidrio|cristal|faro|stop|mica|luna)\b.*\b(rot|quebr|partid|rajad|estallad)/, 'vidrio o luz rota'],
  [/\b(rot|quebr|partid|rajad|estallad)\w*\b.*\b(vidrio|cristal|faro|stop|mica|luna)\b/, 'vidrio o luz rota'],
  [/\b(latoneria|abolladur|abollad|desabollad|golpe|golpead|impacto|rayon|rayad)/, 'golpe o carrocería dañada'],
  [/\bdeducible/, 'deducible del seguro'],
  [/\b(incendio|incendi|inundacion|inundad)/, 'incendio o inundación'],
  [/\bmulta/, 'multa'],
]

export function sinAcentos(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/**
 * Lo que sigue siendo fortuito aunque sea de un neumático: que lo roben o
 * que se dañe en un choque, un volcamiento o un incendio.
 */
const FORTUITOS_NEUMATICO = new Set(['choque o accidente', 'volcamiento', 'robo o vandalismo', 'incendio o inundación'])

/**
 * Reconoce por la descripción (y la cuenta) si un gasto es fortuito; si
 * no, es por uso. Los daños de neumáticos y rines rodando (corte,
 * impacto, reventón, rin golpeado) son una realidad de la operación, no
 * un accidente (Andrea, 29/nov/2026): son por uso.
 */
export function reconocerNaturaleza(descripcion: string, cuenta?: string | null): { naturaleza: Naturaleza; motivo: string | null } {
  const t = sinAcentos(descripcion)
  const deNeumatico = cuenta === 'neumaticos_rines' || /\b(caucho|neumatic|llanta|cubierta|rin|rines|banda|reencauch|vulcaniz)/.test(t)
  for (const [re, motivo] of FORTUITOS) {
    if (!re.test(t)) continue
    if (deNeumatico && !FORTUITOS_NEUMATICO.has(motivo)) return { naturaleza: 'uso', motivo: 'daño de neumático o rin rodando: es de la operación' }
    return { naturaleza: 'fortuito', motivo }
  }
  return { naturaleza: 'uso', motivo: null }
}

/** La naturaleza guardada o, si no tiene, la reconocida. */
export function naturalezaDe(c: Pick<Costo, 'descripcion' | 'naturaleza' | 'naturaleza_motivo'> & { cuenta?: string | null }): { naturaleza: Naturaleza; motivo: string | null; reconocida: boolean } {
  if (c.naturaleza) return { naturaleza: c.naturaleza, motivo: c.naturaleza_motivo ?? null, reconocida: false }
  return { ...reconocerNaturaleza(c.descripcion, c.cuenta), reconocida: true }
}

export const esFortuito = (c: Pick<Costo, 'descripcion' | 'naturaleza' | 'naturaleza_motivo'> & { cuenta?: string | null }) => naturalezaDe(c).naturaleza === 'fortuito'

// ------------------------------------------------------------
// Costos fijos, depreciación e indirectos (versión paga, 0144)
// ------------------------------------------------------------
/** Días promedio de un mes. */
export const DIAS_MES = 30.4

/** Un monto en Bs a US$ con la tasa BCV del día de la factura. */
export function aDolares(montoBs: number, tasaBcv: number): number | null {
  if (!(montoBs >= 0) || !(tasaBcv > 0)) return null
  return Math.round((montoBs / tasaBcv) * 100) / 100
}

/** La última tasa BCV anotada para esa fecha (o la más cercana anterior), para no volver a escribirla. */
export function tasaConocida(d: Pick<Datos, 'costos' | 'combustible' | 'servicios' | 'costosFijos'>, fecha: string): { tasa: number; fecha: string } | null {
  const todas = [
    ...d.costos.map((x) => ({ f: x.fecha, t: x.tasa_bcv })),
    ...d.combustible.map((x) => ({ f: x.fecha, t: x.tasa_bcv })),
    ...d.servicios.map((x) => ({ f: x.fecha, t: x.tasa_bcv })),
    ...d.costosFijos.map((x) => ({ f: x.desde, t: x.tasa_bcv })),
  ]
    .filter((x): x is { f: string; t: number } => x.t != null && x.t > 0 && x.f.slice(0, 10) <= fecha)
    .sort((a, b) => b.f.localeCompare(a.f))
  return todas[0] ? { tasa: todas[0].t, fecha: todas[0].f.slice(0, 10) } : null
}

export function vigente(c: { desde: string; hasta: string | null }, fecha: string): boolean {
  return c.desde <= fecha && (!c.hasta || c.hasta >= fecha)
}

export const CONCEPTOS_FIJOS: Record<CostoFijo['concepto'], string> = {
  chofer: 'Operador (sueldo, prestaciones, viáticos)',
  seguro: 'Seguro',
  permisos: 'Permisos, impuestos y trámites',
  gps: 'GPS y monitoreo',
  financiamiento: 'Financiamiento (cuota o costo del capital)',
  estacionamiento: 'Estacionamiento y vigilancia',
  administracion: 'Administración',
  oficina: 'Oficina',
  otro: 'Otro',
}

/** Uso al mes de un activo (km u horas), al ritmo de sus lecturas. */
export function usoMensual(a: Activo, d: Datos): number | null {
  const v = usoPorDia(lecturasActivo(a, d), unidadPrincipal(a.medidor))
  return v ? v * DIAS_MES : null
}

/**
 * Costos fijos mensuales de un activo: los suyos vigentes, su depreciación
 * ((reposición − residual) ÷ vida útil) y su parte de los indirectos de
 * la empresa. Los indirectos se reparten según lo que trabaja cada activo
 * entre los de su misma unidad (km con km, horas con horas); entre
 * unidades, según cuántos activos hay de cada una.
 */
export function fijosDelActivo(a: Activo, d: Datos, hoy: string): {
  fijos: { concepto: CostoFijo['concepto']; detalle: string; mensual: number }[]
  depreciacion: { mensual: number; base: string } | null
  indirecto: { mensual: number; base: string } | null
} {
  const fmt = (v: number) => Math.round(v).toLocaleString('es-VE')
  const fijos = d.costosFijos
    .filter((c) => c.activo_id === a.id && vigente(c, hoy))
    .map((c) => ({ concepto: c.concepto, detalle: c.descripcion || CONCEPTOS_FIJOS[c.concepto], mensual: c.monto_mensual }))
  const rep = a.valor_reposicion_usd
  const vida = a.vida_util_anios
  const depreciacion =
    rep != null && rep > 0 && vida != null && vida > 0
      ? {
          mensual: (rep - (a.valor_residual_usd ?? 0)) / (vida * 12),
          base: `(US$ ${fmt(rep)} de reposición − US$ ${fmt(a.valor_residual_usd ?? 0)} residual) ÷ ${vida} años = US$ ${fmt((rep - (a.valor_residual_usd ?? 0)) / (vida * 12))} al mes`,
        }
      : null
  const totalIndirecto = d.costosFijos.filter((c) => c.activo_id == null && vigente(c, hoy)).reduce((t, c) => t + c.monto_mensual, 0)
  let indirecto: { mensual: number; base: string } | null = null
  if (totalIndirecto > 0) {
    const activos = d.activos.filter((x) => x.activo && !x.en_inactividad)
    const u = unidadPrincipal(a.medidor)
    const mismos = activos.filter((x) => unidadPrincipal(x.medidor) === u)
    const usos = new Map(mismos.map((x) => [x.id, usoMensual(x, d) ?? 0]))
    const suma = [...usos.values()].reduce((t, v) => t + v, 0)
    const deUnidad = activos.length ? totalIndirecto * (mismos.length / activos.length) : 0
    const parte = suma > 0 ? (usos.get(a.id) ?? 0) / suma : mismos.length ? 1 / mismos.length : 0
    if (parte > 0) indirecto = { mensual: deUnidad * parte, base: `US$ ${fmt(totalIndirecto)} de indirectos al mes × ${Math.round(parte * (mismos.length / Math.max(1, activos.length)) * 100)} % que le toca por lo que trabaja` }
  }
  return { fijos, depreciacion, indirecto }
}

export interface ItemCompletitud {
  clave: string
  texto: string
  listo: boolean
}

/** Qué tanto del costo por km está calculado con datos reales: lo que falta, en palabras. */
export function completitud(a: Activo, d: Datos): { pct: number; items: ItemCompletitud[] } {
  const u = unidadPrincipal(a.medidor)
  const suyos = <T extends { activo_id: string | null }>(xs: T[]) => xs.filter((x) => x.activo_id === a.id)
  const comps = d.compartimientos.filter((c) => c.activo_id === a.id)
  const montados = d.neumaticos.filter((n) => n.estado === 'montado' && n.activo_id === a.id)
  const fijos = d.costosFijos.filter((c) => c.activo_id === a.id)
  const items: ItemCompletitud[] = [
    { clave: 'lecturas', texto: `Lecturas de ${u === 'km' ? 'odómetro' : 'horómetro'} de al menos una semana`, listo: usoMensual(a, d) != null },
    { clave: 'combustible', texto: 'Cargas de combustible con su costo', listo: suyos(d.combustible).some((c) => c.costo_total != null) },
    { clave: 'aceites', texto: 'Cambios de aceite con su costo', listo: comps.length > 0 && comps.every((c) => d.servicios.some((s) => s.compartimiento_id === c.id && s.tipo === 'cambio' && totalServicio(s) > 0)) },
    { clave: 'neumaticos', texto: 'Neumáticos montados con su costo', listo: montados.length > 0 && montados.every((n) => n.costo != null && n.costo > 0) },
    { clave: 'chofer', texto: 'Sueldo del operador con prestaciones', listo: fijos.some((c) => c.concepto === 'chofer') },
    { clave: 'seguro', texto: 'Seguro, permisos y demás fijos', listo: fijos.some((c) => c.concepto !== 'chofer') },
    { clave: 'depreciacion', texto: 'Valor de reposición y vida útil (depreciación)', listo: (a.valor_reposicion_usd ?? 0) > 0 && (a.vida_util_anios ?? 0) > 0 },
    { clave: 'indirectos', texto: 'Costos indirectos de la empresa (oficina, administración)', listo: d.costosFijos.some((c) => c.activo_id == null) },
    { clave: 'vacio', texto: '% de retorno vacío', listo: a.pct_retorno_vacio != null },
  ]
  return { pct: Math.round((items.filter((i) => i.listo).length / items.length) * 100), items }
}

export interface Flete {
  kmIda: number
  /** Km de regreso que van vacíos (0 si regresa cargado) */
  kmVacio: number
  peajes: number
  viaticos: number
  /** Días de espera (carga, descarga, aduana): los fijos siguen corriendo */
  diasEspera: number
  /** Margen sobre el precio (0,2 = 20 %) */
  margen: number
}

/**
 * Precio de un flete: lo que cuesta rodar (km de ida + km vacíos) al
 * costo por km del activo, más peajes, viáticos y los fijos de los días
 * de espera; el precio con margen es costo ÷ (1 − margen).
 */
export function calcularFlete(costoKm: number, fijosMensuales: number, f: Flete): { rodar: number; espera: number; costo: number; precio: number; porKmCargado: number | null } {
  const rodar = (f.kmIda + f.kmVacio) * costoKm
  const espera = (fijosMensuales / DIAS_MES) * f.diasEspera
  const costo = rodar + f.peajes + f.viaticos + espera
  const precio = f.margen < 1 ? costo / (1 - f.margen) : costo
  return { rodar, espera, costo, precio, porKmCargado: f.kmIda > 0 ? precio / f.kmIda : null }
}

// ------------------------------------------------------------
// Informe mensual al dueño de la flota (Andrea, 30/nov/2026)
// ------------------------------------------------------------
export type RubroInforme = 'combustible' | 'aceites' | 'neumaticos' | 'mantenimiento' | 'fijos'

export interface FilaInforme {
  activo: Activo
  unidad: Unidad
  /** Km u horas del mes */
  uso: number | null
  rubros: Record<RubroInforme, number>
  /** Gasto del mes por uso (sin fortuitos), con los fijos si es versión paga */
  total: number
  /** Gasto del mes ÷ lo trabajado en el mes */
  porUnidad: number | null
  /** Costo por km estructural (neumáticos y aceites proyectados) al cierre del mes */
  estructural: number | null
  cargado: number | null
  completitud: number
  fortuito: number
  perdidaPresion: number
}

export interface AlertaInforme {
  tono: 'critico' | 'alerta' | 'info'
  texto: string
}

export interface InformeMensual {
  mes: string
  desde: string
  hasta: string
  filas: FilaInforme[]
  /** Solo los activos por km: la flota en US$ por km */
  flota: { km: number; total: number; porKm: number | null; rubros: Record<RubroInforme, number>; fortuito: number; perdidaPresion: number }
  /** El mismo cálculo del mes anterior, para comparar */
  anterior: { km: number; total: number; porKm: number | null }
  alertas: AlertaInforme[]
  completo: boolean
}

const rubrosVacios = (): Record<RubroInforme, number> => ({ combustible: 0, aceites: 0, neumaticos: 0, mantenimiento: 0, fijos: 0 })

/** Primer y último día del mes 'AAAA-MM'. */
export function limitesMes(mes: string): { desde: string; hasta: string } {
  const [a, m] = mes.split('-').map(Number)
  const fin = new Date(Date.UTC(a, m, 0)).getUTCDate()
  return { desde: `${mes}-01`, hasta: `${mes}-${String(fin).padStart(2, '0')}` }
}

function filaDelMes(a: Activo, d: Datos, desde: string, hasta: string, completo: boolean, perdidas: Map<string, PerdidaActivo>): FilaInforme {
  const u = unidadPrincipal(a.medidor)
  const en = (f: string) => f.slice(0, 10) >= desde && f.slice(0, 10) <= hasta
  const rubros = rubrosVacios()
  rubros.combustible = d.combustible.filter((c) => c.activo_id === a.id && en(c.fecha)).reduce((t, c) => t + (c.costo_total ?? 0), 0)
  rubros.aceites = d.servicios.filter((s) => s.activo_id === a.id && en(s.fecha)).reduce((t, s) => t + totalServicio(s), 0)
  const costos = d.costos.filter((c) => c.activo_id === a.id && en(c.fecha))
  const fortuito = costos.filter(esFortuito).reduce((t, c) => t + c.monto, 0)
  for (const c of costos.filter((x) => !esFortuito(x))) rubros[c.cuenta === 'neumaticos_rines' ? 'neumaticos' : 'mantenimiento'] += c.monto
  // Neumáticos: el desgaste medido en el mes, a su costo por mm
  for (const n of d.neumaticos) {
    const mm = desgasteEnActivo(historialBanda(n, d), a.id, u, desde, hasta)
    const porMm = mm > 0 ? costoPorMm(n) : null
    if (porMm != null) rubros.neumaticos += mm * porMm
  }
  if (completo) {
    const f = fijosDelActivo(a, d, hasta)
    rubros.fijos = f.fijos.reduce((t, x) => t + x.mensual, 0) + (f.depreciacion?.mensual ?? 0) + (f.indirecto?.mensual ?? 0)
  }
  const uso = usoEnPeriodo(lecturasActivo(a, d, u), desde, hasta)?.uso ?? null
  const total = Object.values(rubros).reduce((t, v) => t + v, 0)
  const ck = costoKmActivo(a, d, hasta, { completo })
  return {
    activo: a,
    unidad: u,
    uso,
    rubros,
    total,
    porUnidad: uso ? total / uso : null,
    estructural: ck.lineas.length ? ck.porUnidad : null,
    cargado: ck.porUnidadCargado,
    completitud: completitud(a, d).pct,
    fortuito,
    perdidaPresion: perdidas.get(a.id)?.total ?? 0,
  }
}

function sumarFlota(filas: FilaInforme[]) {
  const km = filas.filter((f) => f.unidad === 'km')
  const rubros = rubrosVacios()
  for (const f of km) for (const k of Object.keys(rubros) as RubroInforme[]) rubros[k] += f.rubros[k]
  const usoKm = km.reduce((t, f) => t + (f.uso ?? 0), 0)
  const total = km.reduce((t, f) => t + f.total, 0)
  // Por km solo con los activos que tienen km en el mes
  const conUso = km.filter((f) => f.uso)
  const totalConUso = conUso.reduce((t, f) => t + f.total, 0)
  return { km: usoKm, total, porKm: usoKm > 0 ? totalConUso / usoKm : null, rubros }
}

/**
 * Informe del mes para el dueño: cuánto gastó cada activo por uso, su
 * costo por km del mes y el estructural, lo fortuito aparte, lo perdido
 * por presión, la comparación con el mes anterior y lo que hay que
 * atender. Todo en US$. La productividad (ingresos) queda para después.
 */
export function informeMensual(d: Datos, mes: string, opciones: { completo?: boolean; hoy?: string } = {}): InformeMensual {
  const completo = !!opciones.completo
  const hoy = opciones.hoy ?? new Date().toISOString().slice(0, 10)
  const { desde, hasta: finMes } = limitesMes(mes)
  const hasta = finMes < hoy ? finMes : hoy
  const activos = d.activos.filter((a) => a.activo)
  const perdidas = perdidaPorPresion(d, desde, hasta)
  const filas = activos.map((a) => filaDelMes(a, d, desde, hasta, completo, perdidas)).sort((x, y) => (y.porUnidad ?? -1) - (x.porUnidad ?? -1))
  const flota = { ...sumarFlota(filas), fortuito: filas.reduce((t, f) => t + f.fortuito, 0), perdidaPresion: filas.reduce((t, f) => t + f.perdidaPresion, 0) }

  const [a, m] = mes.split('-').map(Number)
  const mesAnt = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
  const lAnt = limitesMes(mesAnt)
  const perdAnt = perdidaPorPresion(d, lAnt.desde, lAnt.hasta)
  const anterior = sumarFlota(activos.map((x) => filaDelMes(x, d, lAnt.desde, lAnt.hasta, completo, perdAnt)))

  // Lo que hay que atender
  const alertas: AlertaInforme[] = []
  const fmt = (v: number) => `US$ ${v.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const nombres: Record<RubroInforme, string> = { combustible: 'el combustible', aceites: 'los aceites', neumaticos: 'los neumáticos', mantenimiento: 'el mantenimiento', fijos: 'los costos fijos' }
  if (flota.porKm != null && anterior.porKm != null && anterior.porKm > 0) {
    const v = flota.porKm / anterior.porKm - 1
    if (Math.abs(v) >= 0.1) alertas.push({ tono: v > 0 ? 'alerta' : 'info', texto: `El costo por km de la flota ${v > 0 ? 'subió' : 'bajó'} ${Math.round(Math.abs(v) * 100)} % frente al mes anterior.` })
  }
  for (const f of filas.filter((x) => x.unidad === 'km' && x.porUnidad != null && flota.porKm != null && x.porUnidad > flota.porKm * 1.2)) {
    const mayor = (Object.keys(f.rubros) as RubroInforme[]).sort((p, q) => f.rubros[q] - f.rubros[p])[0]
    alertas.push({ tono: 'alerta', texto: `${f.activo.codigo} cuesta ${Math.round((f.porUnidad! / flota.porKm! - 1) * 100)} % más por km que el promedio de la flota; lo que más pesa es ${nombres[mayor]}.` })
  }
  if (flota.perdidaPresion > 0) alertas.push({ tono: 'alerta', texto: `Se perdieron ${fmt(flota.perdidaPresion)} por rodar con presión fuera de la ideal (neumáticos gastados de más y combustible).` })
  if (flota.fortuito > 0) alertas.push({ tono: 'info', texto: `Hubo ${fmt(flota.fortuito)} en gastos fortuitos (choques, daños, robos): son reales, pero no entran en el costo por km.` })
  for (const ac of activos) {
    for (const c of d.compartimientos.filter((x) => x.activo_id === ac.id)) {
      if (proximoCambio(c, ac, d.servicios, new Date(hasta + 'T12:00:00').getTime()).estado === 'vencido') alertas.push({ tono: 'critico', texto: `${ac.codigo}: cambio de aceite vencido (${c.componente.replace(/_/g, ' ')}).` })
    }
    const montados = d.neumaticos.filter((n) => n.estado === 'montado' && n.activo_id === ac.id)
    const remanente = montados.filter((n) => proyeccionNeumatico(n, d, hasta).proyeccion?.llego).length
    if (remanente) alertas.push({ tono: 'critico', texto: `${ac.codigo}: ${remanente} ${remanente === 1 ? 'neumático llegó' : 'neumáticos llegaron'} a ${REMANENTE_MM.toLocaleString('es-VE')} mm: sustituir o renovar.` })
    const ilogicos = montados.filter((n) => profundidadIlogica(n, d)).length
    if (ilogicos) alertas.push({ tono: 'alerta', texto: `${ac.codigo}: ${ilogicos} ${ilogicos === 1 ? 'neumático tiene' : 'neumáticos tienen'} una profundidad ilógica por revisar.` })
  }
  for (const x of (d.analisis ?? []).filter((y) => y.semaforo === 'critico' && (y.fecha_resultado ?? '').slice(0, 10) >= desde && (y.fecha_resultado ?? '').slice(0, 10) <= hasta)) {
    const ac = activos.find((y) => y.id === x.activo_id)
    alertas.push({ tono: 'critico', texto: `${ac?.codigo ?? 'Un activo'}: análisis de aceite crítico (${x.componente.replace(/_/g, ' ')})${x.recomendacion ? `: ${x.recomendacion}` : ''}.` })
  }
  const incompletos = filas.filter((f) => f.completitud < 70).length
  if (incompletos) alertas.push({ tono: 'info', texto: `${incompletos} ${incompletos === 1 ? 'activo tiene' : 'activos tienen'} el costo por km incompleto (menos del 70 % de los datos): su costo real es mayor.` })

  const orden = { critico: 0, alerta: 1, info: 2 }
  return { mes, desde, hasta, filas, flota, anterior: { km: anterior.km, total: anterior.total, porKm: anterior.porKm }, alertas: alertas.sort((p, q) => orden[p.tono] - orden[q.tono]), completo }
}

/**
 * Una lectura nueva (km u horas en una fecha) tiene que cuadrar con las
 * que ya están: no puede ser menor que una anterior ni mayor que una
 * posterior. Devuelve el problema en palabras, o null.
 */
export function coherenciaLectura(puntos: PuntoUso[], fecha: string, valor: number, unidad: Unidad): string | null {
  const f = fecha.slice(0, 10)
  const un = unidad === 'km' ? 'km' : 'h'
  const fmtF = (x: string) => x.split('-').reverse().join('/')
  const antes = puntos.filter((p) => p.fecha <= f && p.valor > valor).sort((a, b) => b.valor - a.valor)[0]
  if (antes) return `No cuadra: el ${fmtF(antes.fecha)} ya marcaba ${antes.valor.toLocaleString('es-VE')} ${un} y aquí anotas ${valor.toLocaleString('es-VE')} ${un} al ${fmtF(f)}. Revisa el tablero o la fecha.`
  const despues = puntos.filter((p) => p.fecha > f && p.valor < valor).sort((a, b) => a.valor - b.valor)[0]
  if (despues) return `No cuadra: el ${fmtF(despues.fecha)} marcaba ${despues.valor.toLocaleString('es-VE')} ${un}, menos que los ${valor.toLocaleString('es-VE')} ${un} que anotas al ${fmtF(f)}. Revisa el tablero o la fecha.`
  return null
}

// ------------------------------------------------------------
// Operaciones en los campos numéricos (Andrea, 30/nov/2026)
// ------------------------------------------------------------
/** ¿El texto es una operación (y no solo un número)? */
export function esOperacion(texto: string): boolean {
  const t = texto.trim().replace(/^[=+]/, '')
  return /[-+*/x×÷()]/.test(t.replace(/^-/, ''))
}

/**
 * Evalúa una operación escrita en un campo, como en una hoja de cálculo:
 * "+350/1.16*.4" o "=350/1,16*0,4". Admite + - * / (también x, × y ÷),
 * paréntesis, signo negativo y decimales con punto o coma. No ejecuta
 * código: es un analizador propio. Devuelve null si no se entiende o si
 * divide entre cero.
 */
export function evaluarExpresion(texto: string): number | null {
  const s = texto.trim().replace(/^[=+](?=.)/, '').replace(/,/g, '.').replace(/[x×]/gi, '*').replace(/÷/g, '/').replace(/\s+/g, '')
  if (!s) return null
  let i = 0
  const ver = () => s[i]
  const numero = (): number | null => {
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i))
    if (!m) return null
    i += m[0].length
    return Number(m[0])
  }
  const factor = (): number | null => {
    if (ver() === '-') { i++; const f = factor(); return f == null ? null : -f }
    if (ver() === '+') { i++; return factor() }
    if (ver() === '(') {
      i++
      const v = suma()
      if (v == null || ver() !== ')') return null
      i++
      return v
    }
    return numero()
  }
  const producto = (): number | null => {
    let v = factor()
    while (v != null && (ver() === '*' || ver() === '/')) {
      const op = s[i++]
      const d = factor()
      if (d == null) return null
      if (op === '/' && d === 0) return null
      v = op === '*' ? v * d : v / d
    }
    return v
  }
  const suma = (): number | null => {
    let v = producto()
    while (v != null && (ver() === '+' || ver() === '-')) {
      const op = s[i++]
      const d = producto()
      if (d == null) return null
      v = op === '+' ? v + d : v - d
    }
    return v
  }
  const r = suma()
  return r != null && i === s.length && isFinite(r) ? r : null
}

// ------------------------------------------------------------
// Acumulado de lubricantes y grasa (Andrea, 6/dic/2026, versión pago)
// ------------------------------------------------------------
/** Tipo de lubricante según el compartimiento donde se usó. */
export const TIPO_DE_COMPONENTE: Record<string, string> = {
  motor: 'Motor',
  transmision: 'Transmisión',
  caja_transferencia: 'Transmisión',
  convertidor_par: 'Transmisión',
  diferencial: 'Engranajes (diferencial y mandos)',
  mando_final: 'Engranajes (diferencial y mandos)',
  mando_final_delantero: 'Engranajes (diferencial y mandos)',
  mando_final_trasero: 'Engranajes (diferencial y mandos)',
  sistema_giro: 'Engranajes (diferencial y mandos)',
  motor_traslacion: 'Hidráulico',
  hidraulico: 'Hidráulico',
  direccion: 'Dirección',
  frenos: 'Frenos',
  refrigerante: 'Refrigerante',
  engrase: 'Grasa',
}

/**
 * Viscosidad o grado del producto, leída del nombre: SAE 15W-40, 80W-90,
 * SAE 50, ISO VG 68 (también "AW 68", "HM 68"), NLGI 2 (también "EP2"),
 * ATF, DOT 4. Null si el nombre no la dice.
 */
export function viscosidadDe(nombre: string | null | undefined): string | null {
  const t = (nombre ?? '').toUpperCase()
  let m = /\b(\d{1,2})W[\s-]?(\d{2,3})\b/.exec(t)
  if (m) return `SAE ${m[1]}W-${m[2]}`
  m = /\bNLGI\s*(\d{1,3})\b/.exec(t) ?? /\bEP\s?-?(\d)\b/.exec(t)
  if (m) return `NLGI ${m[1]}`
  m = /\b(?:ISO\s*)?(?:VG|AW|HM|HLP|HV)\s?-?(\d{2,3})\b/.exec(t)
  if (m) return `ISO VG ${m[1]}`
  m = /\bSAE\s*(\d{2,3})\b/.exec(t)
  if (m) return `SAE ${m[1]}`
  if (/\bATF\b/.test(t)) return 'ATF'
  m = /\bDOT\s*(\d(?:\.\d)?)\b/.exec(t)
  if (m) return `DOT ${m[1]}`
  return null
}

export interface ProductoCatalogo {
  codigo: string
  marca: string
  nombre: string
  categoria: string | null
}

export interface UsoFluido {
  servicio: Servicio
  activo: Activo | null
  componente: string | null
  tipo: string
  marca: string
  producto: string
  viscosidad: string
  /** Lt o Kg (grasa) */
  cantidad: number
  unidad: 'Lt' | 'Kg'
  /** Solo el lubricante o la grasa: sin filtros ni mano de obra */
  costo: number
  sarego: boolean
}

/**
 * Cada uso de lubricante o grasa en el periodo, con su tipo (según el
 * compartimiento), marca, producto, viscosidad, cantidad y costo. La
 * marca viene del catálogo de SAREGO; si es de otro proveedor, la
 * primera palabra de lo que se escribió.
 */
export function usosDeFluidos(d: Pick<Datos, 'servicios' | 'activos' | 'compartimientos'>, desde: string | null, hasta: string, catalogo: ProductoCatalogo[] = []): UsoFluido[] {
  const cat = new Map(catalogo.map((c) => [c.codigo, c]))
  const activos = new Map(d.activos.map((a) => [a.id, a]))
  const comps = new Map(d.compartimientos.map((c) => [c.id, c]))
  return d.servicios
    .filter((s) => (s.tipo === 'cambio' || s.tipo === 'relleno' || s.tipo === 'engrase') && (!desde || s.fecha.slice(0, 10) >= desde) && s.fecha.slice(0, 10) <= hasta)
    .filter((s) => s.producto || s.litros || s.costo_lubricante)
    .map((s) => {
      const componente = s.compartimiento_id ? comps.get(s.compartimiento_id)?.componente ?? null : null
      const grasa = componente === 'engrase' || s.tipo === 'engrase'
      const c = s.producto_codigo ? cat.get(s.producto_codigo) : undefined
      const producto = (s.producto ?? '').trim() || 'Sin indicar'
      const marca = (c?.marca ?? (s.producto ?? '').trim().split(/\s+/)[0] ?? '').toUpperCase() || 'Sin indicar'
      return {
        servicio: s,
        activo: activos.get(s.activo_id) ?? null,
        componente,
        tipo: grasa ? 'Grasa' : TIPO_DE_COMPONENTE[componente ?? ''] ?? 'Otro',
        marca,
        producto: producto.toUpperCase(),
        viscosidad: viscosidadDe(c?.nombre ?? s.producto) ?? 'Sin indicar',
        cantidad: s.litros ?? 0,
        unidad: grasa ? ('Kg' as const) : ('Lt' as const),
        costo: s.costo_lubricante || 0,
        sarego: !!s.producto_codigo,
      }
    })
    .sort((a, b) => b.servicio.fecha.localeCompare(a.servicio.fecha))
}

export type AgruparFluidos = 'tipo' | 'marca' | 'producto' | 'viscosidad'

export interface GrupoFluido {
  clave: string
  /** Litros y kilos por separado: no se suman entre sí */
  litros: number
  kilos: number
  costo: number
  usos: UsoFluido[]
}

/** Acumulado por tipo, marca, producto o viscosidad, de mayor a menor costo. */
export function agruparFluidos(usos: UsoFluido[], por: AgruparFluidos): GrupoFluido[] {
  const m = new Map<string, GrupoFluido>()
  for (const u of usos) {
    const k = u[por]
    const g = m.get(k) ?? { clave: k, litros: 0, kilos: 0, costo: 0, usos: [] }
    if (u.unidad === 'Kg') g.kilos += u.cantidad
    else g.litros += u.cantidad
    g.costo += u.costo
    g.usos.push(u)
    m.set(k, g)
  }
  return [...m.values()].sort((a, b) => b.costo - a.costo || a.clave.localeCompare(b.clave))
}

// ------------------------------------------------------------
// Vida útil de cada lubricante y previsión de compras (Andrea, 6/dic/2026)
// ------------------------------------------------------------
export interface VidaFluido {
  /** Lo que le queda, de 0 a 1 */
  pct: number
  /** Fecha aproximada del cambio */
  fecha: string | null
  /** Qué manda: la lectura (km u horas) o los días */
  manda: 'lectura' | 'dias'
}

const masDias = (hoy: string, dias: number) => {
  const f = new Date(hoy + 'T12:00:00')
  f.setDate(f.getDate() + Math.round(dias))
  return f.toISOString().slice(0, 10)
}

/**
 * Vida útil restante del lubricante o grasa de un compartimiento: lo que
 * le queda del intervalo (por lectura o por días, el que llegue primero)
 * y la fecha aproximada del cambio, al ritmo de uso del activo. Null si
 * no hay último cambio ni intervalo.
 */
export function vidaFluido(c: Compartimiento, activo: Activo, d: Datos, hoy = new Date().toISOString().slice(0, 10)): VidaFluido | null {
  const p = proximoCambio(c, activo, d.servicios, new Date(hoy + 'T12:00:00').getTime())
  if (!p.ultimo) return null
  const diario = activo.en_inactividad ? 0 : usoPorDia(lecturasActivo(activo, d, p.unidad), p.unidad) ?? 0
  const opciones: VidaFluido[] = []
  if (p.intervalo && p.restante != null) {
    const pct = Math.max(0, Math.min(1, p.restante / p.intervalo))
    opciones.push({ pct, fecha: p.restante <= 0 ? hoy : diario > 0 ? masDias(hoy, p.restante / diario) : null, manda: 'lectura' })
  }
  if (c.intervalo_dias && p.diasRestantes != null) {
    opciones.push({ pct: Math.max(0, Math.min(1, p.diasRestantes / c.intervalo_dias)), fecha: p.diasRestantes <= 0 ? hoy : p.venceFecha, manda: 'dias' })
  }
  if (!opciones.length) return null
  return opciones.sort((a, b) => a.pct - b.pct)[0]
}

export interface NecesidadFluido {
  activo: Activo
  comp: Compartimiento
  producto: string
  codigo: string | null
  tipo: string
  unidad: 'Lt' | 'Kg'
  /** 'cambio' (los que tocan en el periodo) o 'relleno' (consumo estimado) */
  clase: 'cambio' | 'relleno'
  veces: number
  cantidad: number
  costo: number | null
  /** Primer cambio del periodo */
  fecha: string
}

/**
 * Lubricante y grasa que van a hacer falta en los próximos `dias`: los
 * cambios que tocan (al ritmo de uso de cada activo, y si el intervalo es
 * corto, más de uno) y los rellenos, estimados con lo que se rellenó por
 * km u hora en los últimos 6 meses. El costo sale del último precio por
 * Lt o Kg pagado en ese compartimiento.
 */
export interface NecesidadFiltro {
  marca: string
  referencia: string
  tipo: string
  cantidad: number
  /** Activo, compartimiento y fecha del primer cambio */
  usos: { activo: Activo; comp: Compartimiento | null; cantidad: number; fecha: string }[]
}

/** Filtros que piden los cambios previstos: los del compartimiento × las veces que toca. */
export function filtrosDePrevision(necesidades: NecesidadFluido[], filtros: Datos['filtros'], compartimientos: Datos['compartimientos'] = []): NecesidadFiltro[] {
  const m = new Map<string, NecesidadFiltro>()
  for (const n of necesidades.filter((x) => x.clase === 'cambio')) {
    // Los del área del compartimiento; con el lubricante de motor, también
    // los de combustible y el separador de agua del activo
    const propios = filtrosDeCompartimiento(filtros, n.comp)
    const conMotor = n.comp.componente === 'motor' ? otrosFiltrosDelActivo(filtros, compartimientos, n.activo.id).filter((f) => FILTROS_CON_MOTOR.includes(f.tipo)) : []
    // Un filtro con intervalo propio es otro componente: no sigue al lubricante (filtros.ts)
    for (const f of [...propios, ...conMotor].filter((x) => !(x.intervalo_km || x.intervalo_horas || x.intervalo_dias))) {
      const k = `${f.marca.toUpperCase()}|${f.referencia.toUpperCase().replace(/[^A-Z0-9]/g, '')}`
      const g = m.get(k) ?? { marca: f.marca.toUpperCase(), referencia: f.referencia.toUpperCase(), tipo: f.tipo, cantidad: 0, usos: [] }
      g.cantidad += f.cantidad * n.veces
      g.usos.push({ activo: n.activo, comp: n.comp, cantidad: f.cantidad * n.veces, fecha: n.fecha })
      m.set(k, g)
    }
  }
  return [...m.values()].sort((a, b) => b.cantidad - a.cantidad || a.referencia.localeCompare(b.referencia))
}

export function previsionFluidos(d: Datos, dias: number, hoy = new Date().toISOString().slice(0, 10)): { necesidades: NecesidadFluido[]; sinDatos: { activo: Activo; comp: Compartimiento; motivo: string }[] } {
  const necesidades: NecesidadFluido[] = []
  const sinDatos: { activo: Activo; comp: Compartimiento; motivo: string }[] = []
  const hace6 = masDias(hoy, -182)
  for (const a of d.activos.filter((x) => x.activo)) {
    const u = unidadPrincipal(a.medidor)
    const puntosA = lecturasActivo(a, d, u)
    const diario = a.en_inactividad ? 0 : usoPorDia(puntosA, u) ?? 0
    // Lecturas que dan un ritmo imposible: no se proyecta por km/horas
    const bruto = a.en_inactividad ? null : ritmoBruto(puntosA)
    const dudoso = bruto != null && bruto > USO_MAXIMO_DIA[u] ? bruto : null
    for (const c of d.compartimientos.filter((x) => x.activo_id === a.id)) {
      const grasa = esGrasaComp(c.componente)
      const base = { activo: a, comp: c, producto: c.producto?.trim() || 'Sin indicar (anota el que tiene en uso)', codigo: c.producto_codigo ?? null, tipo: grasa ? 'Grasa' : TIPO_DE_COMPONENTE[c.componente] ?? 'Otro', unidad: (grasa ? 'Kg' : 'Lt') as 'Lt' | 'Kg' }
      const suyos = d.servicios.filter((s) => s.compartimiento_id === c.id)
      const conPrecio = suyos.filter((s) => (s.litros ?? 0) > 0 && (s.costo_lubricante ?? 0) > 0).sort((x, y) => y.fecha.localeCompare(x.fecha))[0]
      const precio = conPrecio ? conPrecio.costo_lubricante / conPrecio.litros! : null
      const p = proximoCambio(c, a, d.servicios, new Date(hoy + 'T12:00:00').getTime())
      const intervalo = p.intervalo
      if (!p.ultimo || (!intervalo && !c.intervalo_dias)) {
        sinDatos.push({ activo: a, comp: c, motivo: !p.ultimo ? 'sin cambios registrados' : 'sin intervalo de cambio' })
      } else if (dudoso && !c.intervalo_dias && !(p.restante != null && p.restante <= 0)) {
        sinDatos.push({ activo: a, comp: c, motivo: `sus lecturas dan ${Math.round(dudoso).toLocaleString('es-VE')} ${u === 'km' ? 'km' : 'h'} por día, que no es creíble: revisa el registro de lecturas` })
      } else {
        // Días hasta el primer cambio y cada cuántos días se repite
        const porLectura = intervalo && p.restante != null && diario > 0 ? { primero: Math.max(0, p.restante / diario), cada: intervalo / diario } : intervalo && p.restante != null && p.restante <= 0 ? { primero: 0, cada: Infinity } : null
        const porDias = c.intervalo_dias && p.diasRestantes != null ? { primero: Math.max(0, p.diasRestantes), cada: c.intervalo_dias } : null
        const primero = Math.min(porLectura?.primero ?? Infinity, porDias?.primero ?? Infinity)
        const cada = Math.min(porLectura?.cada ?? Infinity, porDias?.cada ?? Infinity)
        if (primero <= dias) {
          const veces = cada === Infinity || cada <= 0 ? 1 : 1 + Math.floor((dias - primero) / cada)
          const cap = c.capacidad_l ?? conPrecio?.litros ?? 0
          necesidades.push({ ...base, clase: 'cambio', veces, cantidad: cap * veces, costo: precio != null && cap ? precio * cap * veces : null, fecha: masDias(hoy, primero) })
        }
      }
      // Rellenos: lo rellenado por unidad de uso en 6 meses, por lo que se va a usar
      if (diario > 0) {
        const rellenos = suyos.filter((s) => s.tipo === 'relleno' && s.fecha.slice(0, 10) >= hace6 && (s.litros ?? 0) > 0)
        const uso = usoEnPeriodo(lecturasActivo(a, d, u), hace6, hoy)?.uso
        if (rellenos.length && uso) {
          const porUso = rellenos.reduce((t, s) => t + s.litros!, 0) / uso
          const cantidad = porUso * diario * dias
          if (cantidad > 0) necesidades.push({ ...base, clase: 'relleno', veces: 0, cantidad, costo: precio != null ? precio * cantidad : null, fecha: hoy })
        }
      }
    }
  }
  return { necesidades: necesidades.sort((x, y) => x.fecha.localeCompare(y.fecha)), sinDatos }
}

const esGrasaComp = (componente: string) => componente === 'engrase'

export interface NecesidadNeumatico {
  activo: Activo
  posicion: string
  /** El que se va a sacar (null si la posición está vacía) */
  neumatico: Neumatico | null
  medida: string
  motivo: 'remanente' | 'vacia'
  fecha: string
}

export interface StockMedida {
  medida: string
  necesarios: number
  /** En inventario: nuevos o renovados, y usados con banda útil */
  nuevos: number
  usados: number
  faltan: number
}

/**
 * Neumáticos que van a hacer falta en los próximos `dias`: los montados
 * que llegan al remanente de 1,5 mm al ritmo de uso del activo, y las
 * posiciones vacías. Se comparan con el inventario por medida: lo que
 * falta es lo que hay que comprar. Los montados sin desgaste medido no se
 * pueden prever (`sinProyeccion`).
 */
export function previsionNeumaticos(d: Datos, dias: number, hoy = new Date().toISOString().slice(0, 10), posicionesDeActivo: (a: Activo) => string[] = () => []): { necesidades: NecesidadNeumatico[]; stock: StockMedida[]; sinProyeccion: number; sinNeumaticos: Activo[] } {
  const necesidades: NecesidadNeumatico[] = []
  let sinProyeccion = 0
  // Activos con posiciones pero ningún neumático registrado: lo más
  // probable es que no se cargaron, no que rueden sin ellos
  const sinNeumaticos: Activo[] = []
  const norm = (m: string | null | undefined) => (m ?? '').trim().toUpperCase() || 'Sin medida'
  for (const a of d.activos.filter((x) => x.activo)) {
    const montados = d.neumaticos.filter((n) => n.estado === 'montado' && n.activo_id === a.id)
    const diario = a.en_inactividad ? 0 : usoPorDia(lecturasActivo(a, d, unidadPrincipal(a.medidor)), unidadPrincipal(a.medidor)) ?? 0
    for (const n of montados) {
      const p = proyeccionNeumatico(n, d, hoy).proyeccion
      if (!p) {
        sinProyeccion++
        continue
      }
      const queda = p.restanteHoy ?? p.restante
      if (p.llego || queda <= 0) necesidades.push({ activo: a, posicion: n.posicion ?? '', neumatico: n, medida: norm(n.medida), motivo: 'remanente', fecha: hoy })
      else if (diario > 0 && queda <= diario * dias) necesidades.push({ activo: a, posicion: n.posicion ?? '', neumatico: n, medida: norm(n.medida), motivo: 'remanente', fecha: masDias(hoy, queda / diario) })
    }
    if (!montados.length) {
      if (posicionesDeActivo(a).length) sinNeumaticos.push(a)
      continue
    }
    // Posiciones vacías: la medida más usada en el activo
    const medidas = montados.map((n) => norm(n.medida)).filter((m) => m !== 'Sin medida')
    const comun = medidas.sort((x, y) => medidas.filter((m) => m === y).length - medidas.filter((m) => m === x).length)[0] ?? 'Sin medida'
    for (const pos of posicionesDeActivo(a)) {
      // La medida del eje que se definió en el activo; si no, la más usada en él
      const eje = /^(\d+)/.exec(pos)?.[1] ?? pos
      const medida = a.medidas_eje?.[eje] ? norm(a.medidas_eje[eje]) : comun
      if (pos !== 'R' && !montados.some((n) => n.posicion === pos)) necesidades.push({ activo: a, posicion: pos, neumatico: null, medida, motivo: 'vacia', fecha: hoy })
    }
  }
  const porMedida = new Map<string, StockMedida>()
  const fila = (m: string) => porMedida.get(m) ?? porMedida.set(m, { medida: m, necesarios: 0, nuevos: 0, usados: 0, faltan: 0 }).get(m)!
  for (const x of necesidades) fila(x.medida).necesarios++
  const medidasEn = new Set(necesidades.map((x) => x.medida))
  const conds = new Map(d.neumaticos.map((n) => [n.id, condicionNeumatico(n, d.movimientos, [])]))
  for (const n of d.neumaticos.filter((x) => x.estado === 'inventario' && medidasEn.has(norm(x.medida)))) {
    const c = conds.get(n.id)!
    if (c.nuevo || (n.renovaciones ?? 0) > 0) fila(norm(n.medida)).nuevos++
    else if (c.mm == null || c.mm > REMANENTE_MM + 2) fila(norm(n.medida)).usados++
  }
  for (const s of porMedida.values()) s.faltan = Math.max(0, s.necesarios - s.nuevos - s.usados)
  return {
    necesidades: necesidades.sort((x, y) => x.fecha.localeCompare(y.fecha)),
    stock: [...porMedida.values()].sort((x, y) => y.faltan - x.faltan || x.medida.localeCompare(y.medida)),
    sinProyeccion,
    sinNeumaticos,
  }
}

// ------------------------------------------------------------
// Filtros por área (Andrea, 7/dic/2026)
// ------------------------------------------------------------
/** Los filtros de un compartimiento: solo los de su área. */
export function filtrosDeCompartimiento(filtros: Datos['filtros'], comp: Pick<Compartimiento, 'id' | 'componente'>): Datos['filtros'] {
  return filtros.filter((f) => f.compartimiento_id === comp.id && filtroPermitido(comp.componente, f.tipo))
}

/**
 * "Otros filtros" del activo: los que no son de un compartimiento de
 * lubricante (combustible, aire, cabina…), y los que se anotaron en un
 * compartimiento que no es su área (se muestran aquí sin tocar la base).
 */
export function otrosFiltrosDelActivo(filtros: Datos['filtros'], compartimientos: Datos['compartimientos'], activoId: string): Datos['filtros'] {
  const comps = new Map(compartimientos.map((c) => [c.id, c]))
  return filtros.filter((f) => {
    if (f.activo_id !== activoId) return false
    const c = f.compartimiento_id ? comps.get(f.compartimiento_id) : null
    return !c || !filtroPermitido(c.componente, f.tipo)
  })
}

// ------------------------------------------------------------
// Rastreo GPS (0174, Andrea 31/dic/2026)
// ------------------------------------------------------------

/** Horas de viaje abierto que ya son sospechosas (lo olvidó abierto). */
export const VIAJE_HORAS_MAX = 16
/** Horas sin posiciones en un viaje abierto (Traccar apagado o sin señal). */
export const VIAJE_HORAS_SIN_SENAL = 3

/** Aviso de un viaje abierto: olvidado o sin posiciones. Null si está bien o cerrado. */
export function alertaViaje(v: Pick<Viaje, 'inicio' | 'fin' | 'ultima_posicion_at'>, ahora: Date): string | null {
  if (v.fin) return null
  const horas = (desde: string) => (ahora.getTime() - Date.parse(desde)) / 3_600_000
  if (horas(v.inicio) > VIAJE_HORAS_MAX) return `Abierto hace ${Math.floor(horas(v.inicio))} h: ¿lo olvidó?`
  const ultima = v.ultima_posicion_at ?? v.inicio
  if (horas(ultima) > VIAJE_HORAS_SIN_SENAL) return v.ultima_posicion_at ? `Sin posiciones hace ${Math.floor(horas(ultima))} h` : 'No llegan posiciones'
  return null
}

/** Minutos sin posiciones en un viaje abierto para dar Traccar por apagado en el portal
 *  (Traccar manda al menos cada 5 min parado; se deja margen). */
export const TRACCAR_MIN_SIN_POSICION = 8
/** Minutos desde el inicio del viaje para esperar la primera posición. */
export const TRACCAR_MIN_PRIMERA = 3

/**
 * ¿Traccar está apagado? (Andrea, 31/dic/2026). Solo con un viaje abierto y si el portal
 * acaba de hablar con la base (`consultado`, hace menos de 3 min): sin internet no se sabe
 * nada y no se acusa al chofer. 'sin_inicio' = no llegó ninguna; 'sin_senal' = dejó de llegar.
 */
export function traccarApagado(
  v: { inicio: string; ultima_posicion_at: string | null } | null,
  consultado: Date | null,
  ahora: Date,
): null | 'sin_inicio' | 'sin_senal' {
  if (!v || !consultado || ahora.getTime() - consultado.getTime() > 3 * 60_000) return null
  const min = (iso: string) => (ahora.getTime() - Date.parse(iso)) / 60_000
  if (!v.ultima_posicion_at) return min(v.inicio) > TRACCAR_MIN_PRIMERA ? 'sin_inicio' : null
  return min(v.ultima_posicion_at) > TRACCAR_MIN_SIN_POSICION ? 'sin_senal' : null
}

export interface FixGps { lat: number; lng: number; precision_m: number; velocidad_kmh: number | null }

/**
 * ¿El teléfono se está moviendo? (Andrea, 31/dic/2026: en iPhone Traccar se pausa
 * con el vehículo parado y deja huecos de 10–20 min; eso no es "Traccar apagado").
 * Se mueve si el GPS da más de 8 km/h con buena precisión o si se alejó del primer
 * punto más que la suma de las precisiones (y al menos 150 m).
 */
export function seMueve(primero: FixGps, ultimo: FixGps): boolean {
  if (ultimo.velocidad_kmh != null && ultimo.velocidad_kmh > 8 && ultimo.precision_m <= 50) return true
  const m = distanciaKm(primero.lat, primero.lng, ultimo.lat, ultimo.lng) * 1000
  return m > Math.max(150, primero.precision_m + ultimo.precision_m)
}

/**
 * Qué tanto avisar que Traccar no manda (Andrea, 31/dic/2026: "no debe ser tan
 * sensible"). Solo cuenta si el teléfono lleva un rato moviéndose sin que llegue
 * ninguna ubicación desde que arrancó: al arrancar, el iPhone tarda en despertar a
 * Traccar y las ubicaciones llegan con 20–40 s de atraso.
 * - 'suave' (franja amarilla, no tapa nada) a los AVISO_TRACCAR_SUAVE_MIN de marcha.
 * - 'fuerte' (pantalla roja) a los AVISO_TRACCAR_FUERTE_MIN.
 */
export const AVISO_TRACCAR_SUAVE_MIN = 4
export const AVISO_TRACCAR_FUERTE_MIN = 12
export function nivelAvisoTraccar(
  apagado: null | 'sin_inicio' | 'sin_senal',
  ultimaPosicion: string | null,
  moviendoDesde: number | null,
  ahora: number,
): null | 'suave' | 'fuerte' {
  if (!apagado || moviendoDesde == null) return null
  // Llegó algo de cuando ya se movía (con 1 min de margen): Traccar está mandando
  if (ultimaPosicion && Date.parse(ultimaPosicion) >= moviendoDesde - 60_000) return null
  const min = (ahora - moviendoDesde) / 60_000
  if (min >= AVISO_TRACCAR_FUERTE_MIN) return 'fuerte'
  if (min >= AVISO_TRACCAR_SUAVE_MIN) return 'suave'
  return null
}

// ------------------------------------------------------------
// Emergencias y conducción (0178, Andrea 31/dic/2026)
// ------------------------------------------------------------

export const TIPOS_ALERTA: Record<string, { nombre: string; icono: string; emergencia: boolean }> = {
  accidente: { nombre: 'Accidente', icono: '🚑', emergencia: true },
  medica: { nombre: 'Emergencia médica', icono: '🩺', emergencia: true },
  robo: { nombre: 'Robo o asalto', icono: '🚨', emergencia: true },
  sos: { nombre: 'SOS', icono: '🆘', emergencia: true },
  choque: { nombre: 'Posible choque', icono: '💥', emergencia: true },
  averia: { nombre: 'Avería', icono: '🔧', emergencia: false },
  neumatico: { nombre: 'Neumático', icono: '🛞', emergencia: false },
  velocidad: { nombre: 'Exceso de velocidad', icono: '⚡', emergencia: false },
}

/** Golpe que dispara la pregunta "¿Estás bien?" (aceleración sin gravedad, en g). */
export const CHOQUE_G = 3.5
/** Velocidad mínima reciente para tomar en serio un golpe (un teléfono que se cae en el patio no es un choque). */
export const CHOQUE_VEL_MIN = 20
export const G = 9.81

/**
 * ¿Posible choque? Golpe de al menos 3,5 g con el vehículo andando hace poco
 * (más de 20 km/h en los últimos 15 s). Solo funciona con el portal abierto.
 */
export function esPosibleChoque(g: number, velRecienteKmh: number | null): boolean {
  return g >= CHOQUE_G && velRecienteKmh != null && velRecienteKmh >= CHOQUE_VEL_MIN
}

/** Magnitud de una aceleración (m/s²) en g. */
export function enG(x: number | null, y: number | null, z: number | null): number {
  return Math.sqrt((x ?? 0) ** 2 + (y ?? 0) ** 2 + (z ?? 0) ** 2) / G
}

export interface ResumenConductor {
  viajes: number
  km: number
  calificacion: number | null
  minExceso: number
  bruscas: number
  maxKmh: number
  /** % del tiempo de los viajes con el tablero encendido (null si ningún viaje lo mide) */
  tableroPct: number | null
}

/** Conducción de un conductor en un período: calificación ponderada por km. */
export function resumenConduccion(viajes: (Pick<Viaje, 'km_gps' | 'conduccion'> & { inicio?: string; fin?: string | null })[]): ResumenConductor {
  const con = viajes.filter((v) => v.conduccion)
  const km = viajes.reduce((s, v) => s + (Number(v.km_gps) || 0), 0)
  const peso = con.reduce((s, v) => s + Math.max(Number(v.km_gps) || 0, 1), 0)
  return {
    viajes: viajes.length,
    km,
    calificacion: con.length ? Math.round(con.reduce((s, v) => s + v.conduccion!.calificacion * Math.max(Number(v.km_gps) || 0, 1), 0) / peso) : null,
    minExceso: con.reduce((s, v) => s + Number(v.conduccion!.min_exceso || 0), 0),
    bruscas: con.reduce((s, v) => s + Number(v.conduccion!.frenadas || 0) + Number(v.conduccion!.aceleraciones || 0) + Number(v.conduccion!.curvas || 0), 0),
    maxKmh: con.reduce((m, v) => Math.max(m, Number(v.conduccion!.max_kmh || 0)), 0),
    tableroPct: (() => {
      const med = viajes.filter((v) => v.conduccion?.tablero_pct != null && v.inicio && v.fin)
      const total = med.reduce((s, v) => s + (Date.parse(v.fin!) - Date.parse(v.inicio!)), 0)
      if (!total) return null
      return Math.round(med.reduce((s, v) => s + v.conduccion!.tablero_pct! * (Date.parse(v.fin!) - Date.parse(v.inicio!)), 0) / total)
    })(),
  }
}

// ------------------------------------------------------------
// Recorrido y comparación odómetro / GPS (Andrea, 31/dic/2026)
// ------------------------------------------------------------

/** Distancia en km entre dos puntos (haversine). */
export function distanciaKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = (g: number) => (g * Math.PI) / 180
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(a))
}

/**
 * Km de un recorrido con la misma regla que la base (flota_km_gps): sin
 * puntos de más de 100 m de imprecisión, sin el ruido de menos de 20 m y
 * sin saltos de más de 180 km/h. Los puntos de viajes distintos no se unen.
 */
export function kmDeRuta(pos: { ts: string; lat: number; lng: number; precision_m: number | null; viaje_id?: string }[]): number {
  const p = pos.filter((x) => (x.precision_m ?? 0) <= 100).sort((a, b) => a.ts.localeCompare(b.ts))
  let km = 0
  for (let i = 1; i < p.length; i++) {
    if (p[i].viaje_id !== p[i - 1].viaje_id) continue
    const d = distanciaKm(p[i - 1].lat, p[i - 1].lng, p[i].lat, p[i].lng)
    const h = (Date.parse(p[i].ts) - Date.parse(p[i - 1].ts)) / 3_600_000
    if (d < 0.02) continue
    if (h > 0 && d / h > 180) continue
    km += d
  }
  return Math.round(km * 100) / 100
}

export interface ComparaKm {
  odometro: number
  gps: number
  /** (GPS − odómetro) ÷ odómetro, en %; null si no hay con qué comparar */
  diferenciaPct: number | null
  viajes: number
  estado: 'ok' | 'revisar' | 'mal' | 'sin_datos'
}

/**
 * Odómetro contra GPS de viajes cerrados de un vehículo con km. Lo normal es
 * que el GPS dé un poco menos (corta las curvas entre puntos): hasta 5 % está
 * bien; hasta 15 %, revisar; más, el odómetro o el rastreo tienen un problema.
 */
export function compararOdometroGps(viajes: { fin: string | null; lectura_inicio: number | null; lectura_fin: number | null; km_gps: number }[]): ComparaKm {
  const v = viajes.filter((x) => x.fin && x.lectura_inicio != null && x.lectura_fin != null)
  const odometro = v.reduce((s, x) => s + (Number(x.lectura_fin) - Number(x.lectura_inicio)), 0)
  const gps = v.reduce((s, x) => s + (Number(x.km_gps) || 0), 0)
  if (!v.length || odometro <= 0) return { odometro, gps, diferenciaPct: null, viajes: v.length, estado: 'sin_datos' }
  const pct = ((gps - odometro) / odometro) * 100
  const abs = Math.abs(pct)
  return { odometro, gps, diferenciaPct: Math.round(pct * 10) / 10, viajes: v.length, estado: abs <= 5 ? 'ok' : abs <= 15 ? 'revisar' : 'mal' }
}

// ------------------------------------------------------------
// Inventario de lubricantes, fluidos y grasas (0186, Andrea 31/dic/2026)
// ------------------------------------------------------------

/** Llave de un producto en el inventario: el código del catálogo o, si es de otro proveedor, el nombre. */
export function claveFluido(m: { producto: string; producto_codigo?: string | null }): string {
  return m.producto_codigo || m.producto.trim().replace(/\s+/g, ' ').toLowerCase()
}

export interface ExistenciaFluido {
  clave: string
  sitio_id: string | null
  producto: string
  producto_codigo: string | null
  unidad: 'l' | 'kg' | 'und'
  cantidad: number
  /** Costo promedio ponderado por Lt o Kg (US$); null si nunca entró con costo */
  costo_promedio: number | null
  valor: number
  ultimo: string | null
}

/**
 * Existencia y costo promedio ponderado por sitio y producto. Lo que entra con
 * costo (compra, traslado) mueve el promedio; lo que sale (consumo, ajuste
 * negativo, traslado) sale al promedio y no lo cambia. Lo por recibir no cuenta.
 */
export function existenciasFluidos(movs: (Pick<FluidoMovimiento, 'sitio_id' | 'producto' | 'producto_codigo' | 'unidad' | 'cantidad' | 'costo_unitario' | 'estado' | 'fecha' | 'tipo'> & { created_at?: string })[]): ExistenciaFluido[] {
  const orden = [...movs].filter((m) => m.estado !== 'por_recibir')
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.created_at ?? '').localeCompare(b.created_at ?? '') || b.cantidad - a.cantidad)
  const mapa = new Map<string, ExistenciaFluido>()
  for (const m of orden) {
    const clave = claveFluido(m)
    const k = `${m.sitio_id ?? ''}|${clave}`
    let e = mapa.get(k)
    if (!e) {
      e = { clave, sitio_id: m.sitio_id, producto: m.producto, producto_codigo: m.producto_codigo, unidad: m.unidad, cantidad: 0, costo_promedio: null, valor: 0, ultimo: null }
      mapa.set(k, e)
    }
    if (m.cantidad > 0 && m.costo_unitario != null) {
      const antes = Math.max(0, e.cantidad)
      e.costo_promedio = antes <= 0 || e.costo_promedio == null ? m.costo_unitario : (antes * e.costo_promedio + m.cantidad * m.costo_unitario) / (antes + m.cantidad)
    }
    if (m.tipo === 'compra') e.producto = m.producto
    e.cantidad = Math.round((e.cantidad + m.cantidad) * 1000) / 1000
    e.ultimo = m.fecha
  }
  for (const e of mapa.values()) e.valor = Math.max(0, e.cantidad) * (e.costo_promedio ?? 0)
  return [...mapa.values()].sort((a, b) => a.producto.localeCompare(b.producto, 'es'))
}

/** Presentaciones habituales para cargar una compra rápido (Lt o Kg por unidad). */
export const PRESENTACIONES_FLUIDO: Record<'l' | 'kg', { nombre: string; cantidad: number }[]> = {
  l: [
    { nombre: 'Tambor 208 L', cantidad: 208.2 },
    { nombre: 'Paila 18,9 L', cantidad: 18.9 },
    { nombre: 'Galón 3,785 L', cantidad: 3.785 },
    { nombre: 'Cuarto 0,946 L', cantidad: 0.946 },
    { nombre: 'Litro', cantidad: 1 },
  ],
  kg: [
    { nombre: 'Tambor 180 Kg', cantidad: 180 },
    { nombre: 'Cuñete 15,9 Kg', cantidad: 15.9 },
    { nombre: 'Cartucho 0,4 Kg', cantidad: 0.397 },
    { nombre: 'Kilo', cantidad: 1 },
  ],
}

// ------------------------------------------------------------
// Maniobras bruscas detectadas en el teléfono (0187, Andrea 31/dic/2026)
// ------------------------------------------------------------

/** Frenada o aceleración brusca: más de 12 km/h por segundo (≈ 0,34 g); severa, más de 18 (≈ 0,5 g). */
export const MANIOBRA_BRUSCA = 12
export const MANIOBRA_SEVERA = 18
/** Curva brusca: aceleración lateral de 0,4 g; severa, 0,55 g. */
export const CURVA_G = 0.4
export const CURVA_SEVERA_G = 0.55

export interface MuestraGps {
  ts: number
  lat: number
  lng: number
  kmh: number
  /** Rumbo en grados (0 = norte); si el teléfono no lo da, se calcula entre posiciones */
  rumbo: number | null
  precision_m: number
  /** Lo más alto que marcó el acelerómetro desde la muestra anterior (g, sin la gravedad); null si no hay */
  gAcel?: number | null
}

export interface EventoConduccion {
  tipo: 'frenada' | 'aceleracion' | 'curva'
  severa: boolean
  ts: string
  lat: number
  lng: number
  vel_ini: number
  vel_fin: number
  segundos: number
  /** km/h por segundo (frenada y aceleración) o g lateral (curva) */
  intensidad: number
  g_acel: number | null
}

function rumboEntre(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (g: number) => (g * Math.PI) / 180
  const y = Math.sin(r(b.lng - a.lng)) * Math.cos(r(b.lat))
  const x = Math.cos(r(a.lat)) * Math.sin(r(b.lat)) - Math.sin(r(a.lat)) * Math.cos(r(b.lat)) * Math.cos(r(b.lng - a.lng))
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

interface Maniobra { tipo: EventoConduccion['tipo']; ini: MuestraGps; fin: MuestraGps; max: number; g: number | null; n: number }

/**
 * Detecta frenadas, aceleraciones y curvas bruscas con el GPS del teléfono una vez por
 * segundo (no depende de cómo esté puesto el teléfono en el soporte). El acelerómetro
 * solo confirma: si dice que no hubo movimiento brusco, era un salto del GPS. Una
 * maniobra da un solo evento, al terminar, con su punto más fuerte.
 */
export class DetectorConduccion {
  private muestras: MuestraGps[] = []
  private curso: Partial<Record<'long' | 'curva', Maniobra>> = {}

  agregar(m: MuestraGps): EventoConduccion[] {
    const salida: EventoConduccion[] = []
    if (m.precision_m > 25) { this.muestras = []; return this.cerrarTodo() }
    const prev = this.muestras[this.muestras.length - 1]
    if (prev && (m.ts - prev.ts > 4000 || m.ts <= prev.ts)) { this.muestras = []; salida.push(...this.cerrarTodo()) }
    this.muestras = [...this.muestras.filter((x) => m.ts - x.ts <= 6000), m]

    // Frenada / aceleración: cambio de velocidad en 1,5 a 3,5 s
    const base = [...this.muestras].reverse().find((x) => m.ts - x.ts >= 1500 && m.ts - x.ts <= 3500)
    let long: { tipo: 'frenada' | 'aceleracion'; tasa: number } | null = null
    if (base) {
      const tasa = (m.kmh - base.kmh) / ((m.ts - base.ts) / 1000)
      if (Math.abs(tasa) >= MANIOBRA_BRUSCA && Math.abs(tasa) <= 40 && Math.max(m.kmh, base.kmh) >= 15) long = { tipo: tasa < 0 ? 'frenada' : 'aceleracion', tasa: Math.abs(tasa) }
    }
    salida.push(...this.seguir('long', long && { tipo: long.tipo, valor: long.tasa, ini: base!, m }))

    // Curva: velocidad × giro por segundo
    let curva: number | null = null
    if (prev && m.ts - prev.ts <= 3000 && m.precision_m <= 15 && prev.precision_m <= 15) {
      const r1 = prev.rumbo ?? null
      const r2 = m.rumbo ?? (distanciaKm(prev.lat, prev.lng, m.lat, m.lng) * 1000 >= 5 ? rumboEntre(prev, m) : null)
      const vel = (m.kmh + prev.kmh) / 2
      if (r1 != null && r2 != null && vel >= 25) {
        const giro = Math.abs(((r2 - r1 + 540) % 360) - 180)
        const g = ((vel / 3.6) * ((giro * Math.PI) / 180) / ((m.ts - prev.ts) / 1000)) / G
        if (g >= CURVA_G && g <= 1.2) curva = g
      }
      if (m.rumbo == null && r2 != null) m.rumbo = r2
    }
    salida.push(...this.seguir('curva', curva != null ? { tipo: 'curva', valor: curva, ini: prev!, m } : null))
    return salida
  }

  /** Al apagar el tablero: lo que estaba en curso se cierra. */
  cerrarTodo(): EventoConduccion[] {
    return (['long', 'curva'] as const).flatMap((k) => this.seguir(k, null))
  }

  private seguir(k: 'long' | 'curva', v: { tipo: EventoConduccion['tipo']; valor: number; ini: MuestraGps; m: MuestraGps } | null): EventoConduccion[] {
    const c = this.curso[k]
    if (v && c && c.tipo === v.tipo) {
      c.fin = v.m; c.n++
      c.max = Math.max(c.max, v.valor)
      if (v.m.gAcel != null) c.g = Math.max(c.g ?? 0, v.m.gAcel)
      return []
    }
    const out: EventoConduccion[] = []
    if (c) {
      delete this.curso[k]
      // La curva tiene que durar al menos 2 lecturas; el acelerómetro, si lo hay, confirma
      const confirmada = c.g == null || c.g >= 0.15
      if ((c.tipo !== 'curva' || c.n >= 2) && confirmada) {
        out.push({
          tipo: c.tipo,
          severa: c.max >= (c.tipo === 'curva' ? CURVA_SEVERA_G : MANIOBRA_SEVERA),
          ts: new Date(c.ini.ts).toISOString(),
          lat: c.ini.lat, lng: c.ini.lng,
          vel_ini: Math.round(c.ini.kmh), vel_fin: Math.round(c.fin.kmh),
          segundos: Math.round((c.fin.ts - c.ini.ts) / 100) / 10,
          intensidad: Math.round(c.max * 100) / 100,
          g_acel: c.g != null ? Math.round(c.g * 100) / 100 : null,
        })
      }
    }
    if (v) this.curso[k] = { tipo: v.tipo, ini: v.ini, fin: v.m, max: v.valor, g: v.m.gAcel ?? null, n: 1 }
    return out
  }
}
