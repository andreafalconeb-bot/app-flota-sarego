// Hoja de servicio impresa (Andrea, 2/ene/2027): una por activo, con sus datos
// completos, para anotar a mano cauchos, lubricación y filtros cuando no se usa
// la tablet. Está pensada para que después la lea la IA: números en casillas,
// opciones para encerrar, número de hoja y QR con el activo.
import type { Activo, Compartimiento, Datos, Filtro, Neumatico, Sitio } from './tipos'
import { PLANTILLAS, ejeDe, posicionesDe } from './ejes'
import { presionIdeal, proximoCambio } from './calculos'
import { GRUPOS_TIPO } from './catalogos'

export interface PosicionHoja {
  pos: string
  neumatico: Neumatico | null
  ideal: number | null
  /** Última profundidad mínima medida (mm) */
  anterior: number | null
}

export interface CompartimientoHoja {
  c: Compartimiento
  /** Lectura del próximo cambio (km u horas) y fecha, si se saben */
  vence: number | null
  venceFecha: string | null
  filtros: Filtro[]
}

export interface DatosHoja {
  activo: Activo
  sitio: Sitio | null
  unidad: 'km' | 'h'
  lectura: number | null
  posiciones: PosicionHoja[]
  compartimientos: CompartimientoHoja[]
  /** Filtros del activo que no son de un compartimiento (combustible, aire, cabina…) */
  otrosFiltros: Filtro[]
  configuracion: string | null
  /** "Eje 1: 295/80R22.5 · Eje 2: 11R22.5" */
  medidas: string
}

/** Código visible del número de hoja: HS-000124. */
export function codigoHoja(numero: number | null | undefined): string {
  return numero ? `HS-${String(numero).padStart(6, '0')}` : ''
}

/** Lo que va en el QR: el número de hoja y el activo, para ubicarla al cargarla. */
export function contenidoQR(numero: number | null | undefined, activoId: string): string {
  return `cuidaloia:hoja:${codigoHoja(numero) || 'sin-numero'}:${activoId}`
}

/** Lee el QR de una hoja; null si no es de Cuídalo IA. */
export function leerQR(texto: string): { codigo: string | null; activoId: string } | null {
  const m = /^cuidaloia:hoja:([^:]+):([0-9a-f-]{36})$/i.exec(texto.trim())
  if (!m) return null
  return { codigo: m[1] === 'sin-numero' ? null : m[1], activoId: m[2] }
}

export function ultimaProfundidad(neumaticoId: string, d: Pick<Datos, 'inspecciones' | 'inspeccionNeumaticos'>): number | null {
  const fechas = new Map(d.inspecciones.map((i) => [i.id, i.fecha]))
  const l = d.inspeccionNeumaticos
    .filter((x) => x.neumatico_id === neumaticoId && x.profundidad_min_mm != null)
    .sort((a, b) => (fechas.get(a.inspeccion_id) ?? '').localeCompare(fechas.get(b.inspeccion_id) ?? ''))
  return l.length ? l[l.length - 1].profundidad_min_mm : null
}

export function datosHoja(activo: Activo, d: Datos): DatosHoja {
  const porHoras = activo.medidor === 'horas'
  const montados = new Map(d.neumaticos.filter((n) => n.activo_id === activo.id && n.estado === 'montado' && n.posicion).map((n) => [n.posicion!, n]))
  const codigos = posicionesDe(activo.configuracion)
  const posiciones = codigos.map((pos) => {
    const n = montados.get(pos) ?? null
    return { pos, neumatico: n, ideal: presionIdeal(activo, ejeDe(pos), n).psi, anterior: n ? ultimaProfundidad(n.id, d) : null }
  })
  const filtros = d.filtros.filter((f) => f.activo_id === activo.id)
  const compartimientos = d.compartimientos
    .filter((c) => c.activo_id === activo.id)
    .map((c) => {
      const p = proximoCambio(c, activo, d.servicios)
      return { c, vence: p.vence, venceFecha: p.venceFecha, filtros: filtros.filter((f) => f.compartimiento_id === c.id) }
    })
  const ids = new Set(compartimientos.map((x) => x.c.id))
  const ejes = new Set(codigos.map(ejeDe))
  const medidas = Object.entries(activo.medidas_eje ?? {})
    .filter(([e, m]) => m && ejes.has(e))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([e, m]) => `Eje ${e}: ${m}`)
    .join(' · ')
  return {
    activo,
    sitio: d.sitios.find((s) => s.id === activo.sitio_id) ?? null,
    unidad: porHoras ? 'h' : 'km',
    lectura: porHoras ? activo.horas_actual : activo.km_actual,
    posiciones,
    compartimientos,
    otrosFiltros: filtros.filter((f) => !f.compartimiento_id || !ids.has(f.compartimiento_id)),
    configuracion: PLANTILLAS[activo.configuracion ?? '']?.nombre.replace(/ \(.*\)/, '') ?? null,
    medidas,
  }
}

/**
 * Lecturas que pide la hoja. La maquinaria pesada lleva siempre horómetro y odómetro (Andrea,
 * 2/ene/2027: un roquero puede trabajar por horas o por km; un cargador casi siempre por horas,
 * pero se deja la opción): el del medidor del equipo es obligatorio y el otro, "si lo tiene".
 */
export function lecturasDeHoja(a: Activo): { unidad: 'km' | 'h'; obligatorio: boolean; ultima: number | null; fecha: string | null }[] {
  const km = { unidad: 'km' as const, ultima: a.km_actual ?? null }
  const h = { unidad: 'h' as const, ultima: a.horas_actual ?? null }
  const pesada = GRUPOS_TIPO.find((g) => g.grupo === 'Maquinaria pesada')!.tipos[a.tipo] != null
  const principal = a.medidor === 'horas' ? h : km
  const otra = a.medidor === 'horas' ? km : h
  const lista = [{ ...principal, obligatorio: true, fecha: a.lectura_at ?? null }]
  if (a.medidor === 'km_horas') lista.push({ ...otra, obligatorio: true, fecha: null })
  else if (pesada) lista.push({ ...otra, obligatorio: false, fecha: null })
  return lista
}

