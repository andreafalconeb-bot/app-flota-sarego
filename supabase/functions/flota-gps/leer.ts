// Lee lo que envía Traccar Client en sus dos formatos (Andrea, 31/dic/2026):
//  * Clásico (OsmAnd): parámetros id, lat, lon, timestamp (segundos unix o
//    fecha), speed (nudos), bearing, accuracy, batt — en la URL o en un
//    formulario.
//  * JSON (versiones nuevas): {device_id, location: {timestamp, coords:
//    {latitude, longitude, speed (m/s), heading, accuracy}, battery:
//    {level 0–1}}}; location puede venir como lista (puntos guardados sin
//    señal).

export type Posicion = {
  codigo: string
  ts: string
  lat: number
  lng: number
  velocidad_kmh: number | null
  rumbo: number | null
  precision_m: number | null
  bateria: number | null
  /** 'sos' cuando el chofer tocó "Enviar SOS" en Traccar Client */
  alarma: string | null
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function fecha(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  // Segundos o milisegundos unix
  const d = Number.isFinite(n) ? new Date(n > 1e12 ? n : n * 1000) : new Date(String(v))
  return isNaN(d.getTime()) ? null : d.toISOString()
}

function valida(p: Posicion): Posicion | null {
  if (!p.codigo || p.lat == null || p.lng == null || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) return null
  if (p.lat === 0 && p.lng === 0) return null
  return p
}

export function leerClasico(params: URLSearchParams): Posicion[] {
  const p = valida({
    codigo: (params.get('id') ?? params.get('deviceid') ?? '').trim().toUpperCase(),
    ts: fecha(params.get('timestamp')) ?? new Date().toISOString(),
    lat: num(params.get('lat')) as number,
    lng: num(params.get('lon')) as number,
    // OsmAnd manda nudos
    velocidad_kmh: num(params.get('speed')) != null ? Number(params.get('speed')) * 1.852 : null,
    rumbo: num(params.get('bearing')),
    precision_m: num(params.get('accuracy')),
    bateria: num(params.get('batt')),
    alarma: (params.get('alarm') ?? '').toLowerCase() || null,
  })
  return p ? [p] : []
}

export function leerJson(cuerpo: Record<string, unknown>): Posicion[] {
  const codigo = String(cuerpo.device_id ?? '').trim().toUpperCase()
  const lista = Array.isArray(cuerpo.location) ? cuerpo.location : [cuerpo.location]
  const res: Posicion[] = []
  for (const l of lista as Record<string, any>[]) {
    if (!l || typeof l !== 'object') continue
    const c = l.coords ?? {}
    const vel = num(c.speed)
    const bat = num(l.battery?.level)
    const p = valida({
      codigo,
      ts: fecha(l.timestamp) ?? new Date().toISOString(),
      lat: num(c.latitude) as number,
      lng: num(c.longitude) as number,
      // m/s; -1 = sin dato
      velocidad_kmh: vel != null && vel >= 0 ? vel * 3.6 : null,
      rumbo: num(c.heading) != null && Number(c.heading) >= 0 ? Number(c.heading) : null,
      precision_m: num(c.accuracy),
      bateria: bat != null && bat >= 0 ? (bat <= 1 ? bat * 100 : bat) : null,
      // Traccar Client nuevo manda el SOS en extras.alarm; se aceptan también otras formas
      alarma: String(l.extras?.alarm ?? l.alarm ?? cuerpo.alarm ?? (String(l.event ?? '').toLowerCase().includes('sos') ? 'sos' : '')).toLowerCase() || null,
    })
    if (p) res.push(p)
  }
  return res
}
