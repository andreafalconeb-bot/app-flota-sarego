// Km por hora de operación y palabras del portal según el medidor (Andrea, 31/dic/2026).
//
// La maquinaria pesada se lleva por horas: quien la maneja es el "operador" y
// lo que hace es una jornada, no un viaje. Un equipo con los dos medidores
// (km_horas) anota odómetro y horómetro; con eso se sabe cuántos km hace por
// hora de operación, un dato útil por equipo y por flota.
//
// De dónde salen las horas importa, y no se mezcla:
// - "motor": horas del horómetro (equipo con los dos medidores, o máquina por
//   horas con los km del GPS).
// - "viaje": duración de los viajes de un vehículo por km, que no tiene
//   horómetro. Incluye paradas, carga y espera: no es lo mismo que horas de motor.
import type { Activo, Lectura, Viaje } from './tipos'

export interface Vocabulario {
  persona: string
  viaje: string
  Viaje: string
  equipo: string
}

const CONDUCTOR: Vocabulario = { persona: 'conductor', viaje: 'viaje', Viaje: 'Viaje', equipo: 'vehículo' }
const OPERADOR: Vocabulario = { persona: 'operador', viaje: 'jornada', Viaje: 'Jornada', equipo: 'equipo' }

/** Palabras para un equipo: por horas habla el operador de su jornada. */
export function vocabulario(medidor: string | null | undefined): Vocabulario {
  return medidor === 'horas' ? OPERADOR : CONDUCTOR
}

/** Para el portal antes de elegir: operador solo si todo lo asignado hoy es por horas. */
export function vocabularioDe(medidores: (string | null | undefined)[]): Vocabulario {
  return medidores.length > 0 && medidores.every((m) => m === 'horas') ? OPERADOR : CONDUCTOR
}

/** Qué lecturas pide el portal al iniciar y al terminar. */
export function lecturasQuePide(medidor: string | null | undefined): { principal: 'km' | 'horas'; horometro: boolean } {
  if (medidor === 'horas') return { principal: 'horas', horometro: false }
  return { principal: 'km', horometro: medidor === 'km_horas' }
}

export type FuenteHoras = 'motor' | 'viaje'

export interface KmPorHora {
  kmh: number
  km: number
  horas: number
  fuente: FuenteHoras
  /** Cómo se midió, para mostrarlo */
  detalle: string
}

export const DIAS_KMH = 90
/** Con menos de esto, el número no dice nada */
export const HORAS_MINIMAS_KMH = 2

const restarDias = (hoy: string, dias: number) => {
  const d = new Date(hoy.slice(0, 10) + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

/**
 * Km por hora de un equipo en los últimos `dias`.
 * - Dos medidores: primera y última lectura con km y horas juntos.
 * - Por horas: km del GPS de sus jornadas ÷ horas del horómetro.
 * - Por km: km de sus viajes (odómetro, o GPS si falta) ÷ duración de los viajes.
 */
export function kmPorHora(
  activo: Pick<Activo, 'id' | 'medidor'>,
  d: { lecturas: Lectura[]; viajes: Viaje[] },
  hoy = new Date().toISOString(),
  dias = DIAS_KMH,
): KmPorHora | null {
  const desde = restarDias(hoy, dias)
  if (activo.medidor === 'km_horas') {
    const ls = d.lecturas
      .filter((l) => l.activo_id === activo.id && l.km != null && l.horas != null && l.fecha.slice(0, 10) >= desde)
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
    if (ls.length >= 2) {
      const km = Number(ls[ls.length - 1].km) - Number(ls[0].km)
      const horas = Number(ls[ls.length - 1].horas) - Number(ls[0].horas)
      if (horas >= HORAS_MINIMAS_KMH && km >= 0) return { kmh: km / horas, km, horas, fuente: 'motor', detalle: `odómetro y horómetro, ${ls.length} lecturas` }
    }
  }
  const vs = d.viajes.filter((v) => v.activo_id === activo.id && v.fin && v.fin.slice(0, 10) >= desde)
  let km = 0
  let horas = 0
  let n = 0
  for (const v of vs) {
    const dif = v.lectura_inicio != null && v.lectura_fin != null ? Number(v.lectura_fin) - Number(v.lectura_inicio) : null
    const duracion = (Date.parse(v.fin!) - Date.parse(v.inicio)) / 3_600_000
    let k: number | null
    let h: number | null
    if (activo.medidor === 'horas') {
      k = Number(v.km_gps) || 0
      h = dif
    } else if (activo.medidor === 'km_horas' && v.horas_inicio != null && v.horas_fin != null) {
      k = dif ?? (Number(v.km_gps) || 0)
      h = Number(v.horas_fin) - Number(v.horas_inicio)
    } else {
      k = dif ?? (Number(v.km_gps) || 0)
      h = duracion
    }
    // Una lectura mal escrita (negativa o absurda) no entra
    if (h == null || !(h > 0) || k < 0 || h > 24 * 3 || k / h > 150) continue
    km += k
    horas += h
    n++
  }
  if (horas < HORAS_MINIMAS_KMH) return null
  const motor = activo.medidor === 'horas' || activo.medidor === 'km_horas'
  const quien = activo.medidor === 'horas' ? (n === 1 ? 'jornada' : 'jornadas') : n === 1 ? 'viaje' : 'viajes'
  return {
    kmh: km / horas,
    km,
    horas,
    fuente: motor ? 'motor' : 'viaje',
    detalle: activo.medidor === 'horas' ? `km del GPS ÷ horómetro, ${n} ${quien}` : motor ? `odómetro y horómetro, ${n} ${quien}` : `duración de ${n} ${quien}, con paradas`,
  }
}

export interface KmPorHoraFlota {
  fuente: FuenteHoras
  kmh: number
  km: number
  horas: number
  equipos: number
}

/** De la flota: suma de km ÷ suma de horas, aparte horas de motor y horas de viaje. */
export function kmPorHoraFlota(
  activos: Pick<Activo, 'id' | 'medidor' | 'activo'>[],
  d: { lecturas: Lectura[]; viajes: Viaje[] },
  hoy = new Date().toISOString(),
  dias = DIAS_KMH,
): KmPorHoraFlota[] {
  const suma = new Map<FuenteHoras, KmPorHoraFlota>()
  for (const a of activos) {
    if (!a.activo) continue
    const r = kmPorHora(a, d, hoy, dias)
    if (!r) continue
    const s = suma.get(r.fuente) ?? { fuente: r.fuente, kmh: 0, km: 0, horas: 0, equipos: 0 }
    s.km += r.km
    s.horas += r.horas
    s.equipos++
    s.kmh = s.km / s.horas
    suma.set(r.fuente, s)
  }
  return (['motor', 'viaje'] as const).map((f) => suma.get(f)).filter((x): x is KmPorHoraFlota => !!x)
}

export const TEXTO_FUENTE: Record<FuenteHoras, string> = {
  motor: 'por hora de motor',
  viaje: 'por hora de viaje',
}
