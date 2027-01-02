// Filtros como componente e inventario de filtros (Andrea, 2/ene/2027).
//
// - Cada filtro de un activo (flota_filtros) puede tener su intervalo propio (km, horas o
//   días). Sin intervalo propio acompaña al cambio de lubricante de su compartimiento: en el
//   cambio viene marcado y se puede desmarcar; si no se cambia, sigue contando desde su
//   último cambio.
// - El inventario de filtros usa el mismo libro que los lubricantes
//   (flota_fluido_movimientos, clase 'filtro', unidad 'und'), por MARCA + REFERENCIA: un
//   mismo filtro puede estar asignado a uno o más activos, iguales o distintos.
import type { Activo, Datos, Filtro, Servicio } from './tipos'
import { lectura, lecturaActual, lecturasActivo, unidadPrincipal, usoPorDia, existenciasFluidos, proximoCambio, type Unidad, type ExistenciaFluido } from './calculos'

const DIA = 86_400_000

export const normRef = (r: string) => r.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** Llave del filtro en el inventario (producto_codigo del movimiento) */
export const claveFiltro = (marca: string, referencia: string) => `F:${marca.trim().toUpperCase()}|${normRef(referencia)}`
export const nombreFiltro = (marca: string, referencia: string) => `${marca.trim().toUpperCase()} ${referencia.trim().toUpperCase()}`

export const tieneIntervalo = (f: Pick<Filtro, 'intervalo_km' | 'intervalo_horas' | 'intervalo_dias'>) => !!(f.intervalo_km || f.intervalo_horas || f.intervalo_dias)

/** ¿Este servicio cambió este filtro? Por su id o, si es viejo, por marca y referencia en el mismo activo. */
export function cambioFiltro(s: Servicio, f: Filtro): boolean {
  if (s.activo_id !== f.activo_id || !s.filtros_det?.length) return false
  return s.filtros_det.some((x) => x.filtro_id === f.id || (!x.filtro_id && x.marca.toUpperCase() === f.marca.toUpperCase() && normRef(x.referencia) === normRef(f.referencia)))
}

export function ultimoCambioFiltro(f: Filtro, servicios: Servicio[], u: Unidad): Servicio | null {
  return servicios.filter((s) => cambioFiltro(s, f)).sort((a, b) => b.fecha.localeCompare(a.fecha) || (lectura(b, u) ?? 0) - (lectura(a, u) ?? 0))[0] ?? null
}

export type EstadoFiltro = 'ok' | 'proximo' | 'vencido' | 'sin_datos' | 'con_lubricante'

export interface VidaFiltro {
  estado: EstadoFiltro
  ultimo: Servicio | null
  unidad: Unidad
  /** Lo que le queda, de 0 a 1 (null sin intervalo propio o sin cambio anotado) */
  pct: number | null
  /** km u horas que le quedan por lectura */
  restante: number | null
  diasRestantes: number | null
  /** Fecha aproximada del próximo cambio */
  fecha: string | null
  /** Uso desde el último cambio (km u horas) */
  desde: number | null
}

/**
 * Vida de un filtro. Con intervalo propio se calcula como un componente (lo que llegue
 * primero: lectura o días). Sin intervalo propio sigue al lubricante de su compartimiento:
 * si en el último cambio de lubricante no se cambió, lo dice el uso desde su último cambio.
 */
export function vidaFiltro(f: Filtro, activo: Activo, d: Datos, hoy = new Date().toISOString().slice(0, 10)): VidaFiltro {
  const u = unidadPrincipal(activo.medidor)
  const ultimo = ultimoCambioFiltro(f, d.servicios, u)
  const actual = lecturaActual(activo, u)
  const base = ultimo ? lectura(ultimo, u) : null
  const desde = base != null && actual != null ? Math.max(0, actual - base) : null
  const vacio: VidaFiltro = { estado: 'sin_datos', ultimo, unidad: u, pct: null, restante: null, diasRestantes: null, fecha: null, desde }
  if (!tieneIntervalo(f)) {
    const comp = f.compartimiento_id ? d.compartimientos.find((c) => c.id === f.compartimiento_id) : null
    if (!comp) return vacio
    const p = proximoCambio(comp, activo, d.servicios, new Date(hoy + 'T12:00:00').getTime())
    return { ...vacio, estado: 'con_lubricante', fecha: p.venceFecha }
  }
  if (!ultimo) return vacio
  const intervalo = u === 'km' ? f.intervalo_km ?? null : f.intervalo_horas ?? null
  const diario = activo.en_inactividad ? 0 : usoPorDia(lecturasActivo(activo, d, u), u) ?? 0
  const opciones: { pct: number; fecha: string | null; restante: number | null; dias: number | null }[] = []
  if (intervalo && desde != null) {
    const restante = intervalo - desde
    opciones.push({ pct: Math.max(0, Math.min(1, restante / intervalo)), restante, dias: null, fecha: restante <= 0 ? hoy : diario > 0 ? sumarDias(hoy, restante / diario) : null })
  }
  if (f.intervalo_dias) {
    const vence = sumarDias(ultimo.fecha, f.intervalo_dias)
    const dias = Math.floor((new Date(vence + 'T12:00:00').getTime() - new Date(hoy + 'T12:00:00').getTime()) / DIA)
    opciones.push({ pct: Math.max(0, Math.min(1, dias / f.intervalo_dias)), restante: null, dias, fecha: dias <= 0 ? hoy : vence })
  }
  if (!opciones.length) return vacio
  const peor = opciones.sort((a, b) => a.pct - b.pct)[0]
  const restante = opciones.find((o) => o.restante != null)?.restante ?? null
  const diasRestantes = opciones.find((o) => o.dias != null)?.dias ?? null
  const vencido = (restante != null && restante <= 0) || (diasRestantes != null && diasRestantes <= 0)
  const proximo = (restante != null && intervalo != null && restante <= intervalo * 0.1) || (diasRestantes != null && diasRestantes <= 7)
  return { estado: vencido ? 'vencido' : proximo ? 'proximo' : 'ok', ultimo, unidad: u, pct: peor.pct, restante, diasRestantes, fecha: peor.fecha, desde }
}

function sumarDias(fecha: string, dias: number) {
  const f = new Date(fecha + 'T12:00:00')
  f.setDate(f.getDate() + Math.round(dias))
  return f.toISOString().slice(0, 10)
}

/** Movimientos del inventario de filtros y de fluidos, por separado. */
export const movsFiltros = (d: Pick<Datos, 'fluidoMovimientos'>) => d.fluidoMovimientos.filter((m) => m.clase === 'filtro')
export const movsFluidos = (d: Pick<Datos, 'fluidoMovimientos'>) => d.fluidoMovimientos.filter((m) => m.clase !== 'filtro')

export function existenciasFiltros(d: Pick<Datos, 'fluidoMovimientos'>): ExistenciaFluido[] {
  return existenciasFluidos(movsFiltros(d))
}

export interface ReferenciaFiltro {
  clave: string
  marca: string
  referencia: string
  tipo: string
  /** Dónde está asignado: cada fila de flota_filtros con esa marca y referencia */
  asignados: Filtro[]
  existencia: number
  costo_promedio: number | null
  /** Por sitio */
  stock: ExistenciaFluido[]
}

/** Referencias de filtros de la empresa: las asignadas a activos y las que hay en inventario. */
export function referenciasFiltro(d: Datos): ReferenciaFiltro[] {
  const m = new Map<string, ReferenciaFiltro>()
  const act = new Set(d.activos.filter((a) => a.activo).map((a) => a.id))
  for (const f of d.filtros.filter((x) => act.has(x.activo_id))) {
    const k = claveFiltro(f.marca, f.referencia)
    const r = m.get(k) ?? { clave: k, marca: f.marca.toUpperCase(), referencia: f.referencia.toUpperCase(), tipo: f.tipo, asignados: [], existencia: 0, costo_promedio: null, stock: [] }
    r.asignados.push(f)
    m.set(k, r)
  }
  for (const e of existenciasFiltros(d)) {
    const k = e.producto_codigo ?? e.clave
    let r = m.get(k)
    if (!r) {
      const [marca, ...resto] = e.producto.split(' ')
      r = { clave: k, marca, referencia: resto.join(' '), tipo: 'otro', asignados: [], existencia: 0, costo_promedio: null, stock: [] }
      m.set(k, r)
    }
    r.stock.push(e)
    r.existencia += e.cantidad
    if (e.cantidad > 0 && e.costo_promedio != null) r.costo_promedio = e.costo_promedio
  }
  return [...m.values()].sort((a, b) => a.marca.localeCompare(b.marca) || a.referencia.localeCompare(b.referencia))
}

export interface FiltroPrevisto {
  clave: string
  marca: string
  referencia: string
  tipo: string
  cantidad: number
  usos: { activo: Activo; cantidad: number; fecha: string; propio: boolean }[]
  /** Lo que hay en el inventario (todos los sitios) */
  hay: number
  faltan: number
}

/**
 * Filtros que hacen falta en el periodo: los que acompañan a los cambios de lubricante
 * previstos (`filtrosDePrevision`) y los que tienen intervalo propio y les toca, contra lo que
 * hay en el inventario.
 */
export function previsionFiltros(
  d: Datos,
  conLubricante: { marca: string; referencia: string; tipo: string; cantidad: number; usos: { activo: Activo; cantidad: number; fecha: string }[] }[],
  dias: number,
  hoy = new Date().toISOString().slice(0, 10),
): FiltroPrevisto[] {
  const hasta = sumarDias(hoy, dias)
  const m = new Map<string, FiltroPrevisto>()
  const sumar = (marca: string, referencia: string, tipo: string, uso: FiltroPrevisto['usos'][number]) => {
    const k = claveFiltro(marca, referencia)
    const g = m.get(k) ?? { clave: k, marca: marca.toUpperCase(), referencia: referencia.toUpperCase(), tipo, cantidad: 0, usos: [], hay: 0, faltan: 0 }
    g.cantidad += uso.cantidad
    g.usos.push(uso)
    m.set(k, g)
  }
  for (const n of conLubricante) for (const u of n.usos) sumar(n.marca, n.referencia, n.tipo, { activo: u.activo, cantidad: u.cantidad, fecha: u.fecha, propio: false })
  for (const a of d.activos.filter((x) => x.activo)) {
    for (const f of d.filtros.filter((x) => x.activo_id === a.id && tieneIntervalo(x))) {
      const v = vidaFiltro(f, a, d, hoy)
      const toca = v.estado === 'vencido' || v.estado === 'sin_datos' ? hoy : v.fecha
      if (toca && toca <= hasta) sumar(f.marca, f.referencia, f.tipo, { activo: a, cantidad: f.cantidad, fecha: toca, propio: true })
    }
  }
  const hay = new Map<string, number>()
  for (const e of existenciasFiltros(d)) hay.set(e.producto_codigo ?? e.clave, (hay.get(e.producto_codigo ?? e.clave) ?? 0) + e.cantidad)
  for (const g of m.values()) {
    g.hay = Math.max(0, hay.get(g.clave) ?? 0)
    g.faltan = Math.max(0, g.cantidad - g.hay)
  }
  return [...m.values()].sort((a, b) => b.faltan - a.faltan || b.cantidad - a.cantidad || a.referencia.localeCompare(b.referencia))
}
