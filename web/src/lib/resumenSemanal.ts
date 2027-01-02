// Resumen semanal con IA (Andrea, 31/dic/2026): "Prometimos IA y le tenemos que dar IA".
// Aquí se arman los HECHOS de la semana con los mismos cálculos de la app (con pruebas):
// agenda de cambios a 7, 15 y 30 días, neumáticos que llegan a 1,5 mm, compras que
// faltan, lecturas atrasadas, conducción y odómetro contra GPS. La IA solo recibe esto
// (sin los nombres de los conductores) y lo ordena por prioridad; cada número que
// escriba tiene que estar aquí (`numerosDe`, `numerosInventados`), si no, no se manda.
// Lo usan el Worker (cada lunes a las 6 a. m.) y el botón "Generar ahora" de la app.
import { alertaViaje, claveFluido, REMANENTE_MM, compararOdometroGps, estadoLectura, existenciasFluidos, perdidaPorPresion, previsionFluidos, previsionNeumaticos, resumenConduccion } from './calculos'
import { claseFluido, COMPONENTES, nombreFluido } from './catalogos'
import { posicionesDe } from './ejes'
import type { Activo, Datos } from './tipos'

export const HORIZONTES = [7, 15, 30] as const
const DIA = 86_400_000

export interface ItemAgenda {
  activo: string
  que: string
  producto: string
  /** Fecha aproximada (AAAA-MM-DD) */
  fecha: string
  cantidad: number | null
  unidad: string
  costo_usd: number | null
}

export interface Hechos {
  empresa: string
  /** Día del resumen (AAAA-MM-DD) */
  fecha: string
  activos: number
  en_inactividad: number
  /** Cambios de fluidos: vencidos (o para hoy) y los de cada ventana, sin repetir */
  agenda: { vencidos: ItemAgenda[]; d7: ItemAgenda[]; d15: ItemAgenda[]; d30: ItemAgenda[] }
  /** Total de los cambios de los próximos 30 días, en US$ (solo los que tienen precio) */
  costo_cambios_30d_usd: number | null
  rellenos_30d: { producto: string; cantidad: number; unidad: string; costo_usd: number | null }[]
  /** Lo que hace falta comprar para los próximos 30 días: fluidos contra el inventario */
  comprar_fluidos: { producto: string; hace_falta: number; hay: number; comprar: number; unidad: string }[]
  neumaticos: {
    /** El remanente al que se sustituye o renueva (regla de la app) */
    remanente_mm: number
    al_remanente: { activo: string; posicion: string; fecha: string; medida: string }[]
    posiciones_vacias: number
    comprar: { medida: string; necesarios: number; en_inventario: number; faltan: number }[]
    sin_proyeccion: number
  }
  /** Dinero perdido por presión fuera de la ideal, últimos 30 días */
  perdida_presion_30d: { activo: string; usd: number }[]
  lecturas_atrasadas: { activo: string; dias_sin_lectura: number | null }[]
  /** Compartimientos sin datos para prever (sin cambio anotado o sin intervalo) */
  sin_datos: { activo: string; compartimiento: string; motivo: string }[]
  /** Conducción de los últimos 7 días por conductor (los nombres no van a la IA) */
  conduccion_7d: { conductor: string; viajes: number; km: number; calificacion: number | null; minutos_exceso: number; maniobras_bruscas: number; max_kmh: number; tablero_pct: number | null }[]
  viajes_con_aviso: { activo: string; conductor: string; aviso: string }[]
  odometro_vs_gps_30d: { activo: string; odometro_km: number; gps_km: number; diferencia_pct: number | null; estado: string }[]
  /** Las pone el servidor: emergencias sin atender */
  emergencias_abiertas?: { tipo: string; activo: string; desde: string }[]
}

const r0 = (x: number) => Math.round(x)
const r1 = (x: number) => Math.round(x * 10) / 10
const nombreActivo = (a: Pick<Activo, 'codigo' | 'placa'>) => (a.placa && a.placa.trim().toUpperCase() !== a.codigo.trim().toUpperCase() ? `${a.codigo} (${a.placa})` : a.codigo)
const masDias = (hoy: string, n: number) => new Date(new Date(hoy + 'T12:00:00').getTime() + n * DIA).toISOString().slice(0, 10)

export function hechosSemana(d: Datos, empresa: string, hoy = new Date().toISOString().slice(0, 10)): Hechos {
  const vivos = d.activos.filter((a) => a.activo)
  const activoDe = new Map(d.activos.map((a) => [a.id, a]))
  const nombreDe = (id: string | null | undefined) => {
    const a = id ? activoDe.get(id) : null
    return a ? nombreActivo(a) : 'sin vehículo'
  }

  // ---------- Agenda de fluidos (30 días cubre 7 y 15) ----------
  const pf = previsionFluidos(d, 30, hoy)
  const agenda: Hechos['agenda'] = { vencidos: [], d7: [], d15: [], d30: [] }
  let costoCambios = 0
  let conPrecio = false
  for (const n of pf.necesidades.filter((x) => x.clase === 'cambio').sort((x, y) => x.fecha.localeCompare(y.fecha))) {
    const c = n.comp
    const item: ItemAgenda = {
      activo: nombreActivo(n.activo),
      que: `Cambio de ${nombreFluido(claseFluido(c.componente)).toLowerCase()} · ${COMPONENTES[c.componente] ?? c.componente}`,
      producto: n.producto,
      fecha: n.fecha,
      cantidad: n.cantidad ? r1(n.cantidad) : null,
      unidad: n.unidad,
      costo_usd: n.costo != null ? r0(n.costo) : null,
    }
    if (n.costo != null) {
      costoCambios += n.costo
      conPrecio = true
    }
    if (n.fecha <= hoy) agenda.vencidos.push(item)
    else if (n.fecha <= masDias(hoy, 7)) agenda.d7.push(item)
    else if (n.fecha <= masDias(hoy, 15)) agenda.d15.push(item)
    else agenda.d30.push(item)
  }

  // Rellenos por producto
  const rellenos = new Map<string, Hechos['rellenos_30d'][number]>()
  for (const n of pf.necesidades.filter((x) => x.clase === 'relleno')) {
    const k = `${n.producto}|${n.unidad}`
    const f = rellenos.get(k) ?? rellenos.set(k, { producto: n.producto, cantidad: 0, unidad: n.unidad, costo_usd: null }).get(k)!
    f.cantidad += n.cantidad
    if (n.costo != null) f.costo_usd = (f.costo_usd ?? 0) + n.costo
  }

  // Compras de fluidos: lo que hace falta en 30 días contra lo que hay (todos los sitios)
  const hay = new Map<string, number>()
  for (const x of existenciasFluidos(d.fluidoMovimientos)) hay.set(x.clave, (hay.get(x.clave) ?? 0) + x.cantidad)
  const falta = new Map<string, { producto: string; cantidad: number; unidad: string; clave: string }>()
  for (const n of pf.necesidades) {
    if (n.producto.startsWith('Sin indicar')) continue
    const clave = claveFluido({ producto: n.producto, producto_codigo: n.codigo })
    const f = falta.get(clave) ?? falta.set(clave, { producto: n.producto, cantidad: 0, unidad: n.unidad, clave }).get(clave)!
    f.cantidad += n.cantidad
  }
  // Solo si la empresa lleva inventario: si no lleva, todo saldría "por comprar"
  const llevaInventario = d.fluidoMovimientos.some((m) => m.clase !== 'filtro')
  const comprar = llevaInventario
    ? [...falta.values()]
      .map((f) => ({ producto: f.producto, hace_falta: r1(f.cantidad), hay: r1(Math.max(0, hay.get(f.clave) ?? 0)), comprar: r1(Math.max(0, f.cantidad - Math.max(0, hay.get(f.clave) ?? 0))), unidad: f.unidad }))
      .filter((f) => f.comprar > 0)
      .sort((x, y) => y.comprar - x.comprar)
    : []

  // ---------- Neumáticos ----------
  const pn = previsionNeumaticos(d, 30, hoy, (a) => posicionesDe(a.configuracion))
  const neumaticos: Hechos['neumaticos'] = {
    remanente_mm: REMANENTE_MM,
    al_remanente: pn.necesidades.filter((x) => x.motivo === 'remanente').map((x) => ({ activo: nombreActivo(x.activo), posicion: x.posicion, fecha: x.fecha, medida: x.medida })),
    posiciones_vacias: pn.necesidades.filter((x) => x.motivo === 'vacia').length,
    comprar: pn.stock.filter((s) => s.faltan > 0).map((s) => ({ medida: s.medida, necesarios: s.necesarios, en_inventario: s.nuevos + s.usados, faltan: s.faltan })),
    sin_proyeccion: pn.sinProyeccion,
  }

  // Presión: lo perdido en 30 días
  const perdidas = [...perdidaPorPresion(d, masDias(hoy, -30), hoy).values()]
    .filter((p) => p.total >= 1)
    .sort((x, y) => y.total - x.total)
    .slice(0, 10)
    .map((p) => ({ activo: nombreDe(p.activoId), usd: r0(p.total) }))

  // ---------- Lecturas y datos que faltan ----------
  const ahora = new Date(hoy + 'T12:00:00').getTime()
  const lecturas = vivos
    .map((a) => ({ a, l: estadoLectura(a, ahora) }))
    .filter((x) => x.l.estado === 'pendiente')
    .map((x) => ({ activo: nombreActivo(x.a), dias_sin_lectura: x.l.dias }))
    .sort((x, y) => (y.dias_sin_lectura ?? 9999) - (x.dias_sin_lectura ?? 9999))
  const sinDatos = pf.sinDatos.slice(0, 15).map((x) => ({ activo: nombreActivo(x.activo), compartimiento: COMPONENTES[x.comp.componente] ?? x.comp.componente, motivo: x.motivo }))

  // ---------- Conducción y GPS ----------
  const desde7 = new Date(ahora - 7 * DIA).toISOString()
  const desde30 = new Date(ahora - 30 * DIA).toISOString()
  const conduccion = d.conductores
    .map((c) => {
      const r = resumenConduccion(d.viajes.filter((v) => v.conductor_id === c.id && v.fin && v.inicio >= desde7))
      return { conductor: c.nombre, viajes: r.viajes, km: r0(r.km), calificacion: r.calificacion != null ? r0(r.calificacion) : null, minutos_exceso: r0(r.minExceso), maniobras_bruscas: r.bruscas, max_kmh: r0(r.maxKmh), tablero_pct: r.tableroPct != null ? r0(r.tableroPct) : null }
    })
    .filter((c) => c.viajes > 0)
    .sort((x, y) => (x.calificacion ?? 101) - (y.calificacion ?? 101))
  const conductorDe = new Map(d.conductores.map((c) => [c.id, c.nombre]))
  const conAviso = d.viajes
    .filter((v) => !v.fin)
    .map((v) => ({ v, aviso: alertaViaje(v, new Date(ahora)) }))
    .filter((x) => x.aviso)
    .map((x) => ({ activo: nombreDe(x.v.activo_id), conductor: conductorDe.get(x.v.conductor_id) ?? 'sin nombre', aviso: x.aviso! }))
  const odometro = vivos
    .filter((a) => a.medidor !== 'horas')
    .map((a) => ({ a, c: compararOdometroGps(d.viajes.filter((v) => v.activo_id === a.id && v.inicio >= desde30)) }))
    .filter((x) => x.c.estado === 'revisar' || x.c.estado === 'mal')
    .map((x) => ({ activo: nombreActivo(x.a), odometro_km: r0(x.c.odometro), gps_km: r0(x.c.gps), diferencia_pct: x.c.diferenciaPct != null ? r0(x.c.diferenciaPct) : null, estado: x.c.estado }))

  return {
    empresa,
    fecha: hoy,
    activos: vivos.length,
    en_inactividad: vivos.filter((a) => a.en_inactividad).length,
    agenda,
    costo_cambios_30d_usd: conPrecio ? r0(costoCambios) : null,
    rellenos_30d: [...rellenos.values()].map((f) => ({ ...f, cantidad: r1(f.cantidad), costo_usd: f.costo_usd != null ? r0(f.costo_usd) : null })),
    comprar_fluidos: comprar,
    neumaticos,
    perdida_presion_30d: perdidas,
    lecturas_atrasadas: lecturas,
    sin_datos: sinDatos,
    conduccion_7d: conduccion,
    viajes_con_aviso: conAviso,
    odometro_vs_gps_30d: odometro,
  }
}

/** ¿Hay algo que decir? Sin activos no se gasta en la IA. */
export const hayDeQueHablar = (h: Hechos) => h.activos > 0

// ------------------------------------------------------------
// Control de lo que escribe la IA: ningún número inventado
// ------------------------------------------------------------

/** Números escritos en un texto: "1.250,5" → 1250.5, "3,5" → 3.5, "1,250" → 1250 si va en miles. */
export function numerosEnTexto(t: string): number[] {
  const out: number[] = []
  // Fechas AAAA-MM-DD y DD/MM: se toman por partes
  for (const m of t.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const s = m[0]
    let v: number
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) v = Number(s.replace(/\./g, '').replace(',', '.'))
    else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) v = Number(s.replace(/,/g, ''))
    else if (/^\d+,\d+$/.test(s)) v = Number(s.replace(',', '.'))
    else if (/^\d+\.\d+$/.test(s)) v = Number(s)
    else {
      for (const p of s.split(/[.,]/)) out.push(Number(p))
      continue
    }
    if (Number.isFinite(v)) out.push(v)
  }
  return out
}

/** Todos los números que hay en los hechos (valores y los que van dentro de textos). */
export function numerosDe(x: unknown, acc = new Set<number>()): Set<number> {
  if (typeof x === 'number' && Number.isFinite(x)) {
    acc.add(x)
    acc.add(Math.round(x))
    acc.add(Math.round(x * 10) / 10)
  } else if (typeof x === 'string') {
    for (const n of numerosEnTexto(x)) acc.add(n)
    // Fechas: también el día y el mes sin cero ("2027-01-05" → 5 y 1)
    for (const m of x.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)) {
      acc.add(Number(m[1]))
      acc.add(Number(m[2]))
      acc.add(Number(m[3]))
    }
  } else if (Array.isArray(x)) {
    acc.add(x.length)
    for (const y of x) numerosDe(y, acc)
  } else if (x && typeof x === 'object') {
    for (const y of Object.values(x)) numerosDe(y, acc)
  }
  return acc
}

/** Los que se pueden escribir sin estar en los hechos: los horizontes y lo que numera una lista. */
const LIBRES = new Set<number>([0, 1, 2, 3, 4, 5, 6, 7, 15, 30, 90, 100, 24, 48])

/** Números del texto de la IA que no salen de los hechos. Vacío = todo bien. */
export function numerosInventados(texto: string, hechos: unknown): number[] {
  const validos = numerosDe(hechos)
  const cerca = (n: number) => [...validos].some((v) => Math.abs(v - n) <= Math.max(0.05, Math.abs(v) * 0.005))
  return [...new Set(numerosEnTexto(texto))].filter((n) => !LIBRES.has(n) && !validos.has(n) && !cerca(n))
}
