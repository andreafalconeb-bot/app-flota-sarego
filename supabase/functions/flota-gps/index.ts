// Edge Function: recibe las posiciones de Traccar Client (Flota SAREGO,
// rastreo GPS del chofer, versión paga). Ver la migración 0174_flota_gps.sql.
//
// Andrea (31/dic/2026): solo se guardan posiciones de un viaje abierto, o
// tomadas durante un viaje que ya se cerró (llegaron tarde por falta de
// señal). Lo de fuera de un viaje (el chofer volviendo a su casa con
// Traccar encendido) se descarta: no suma km al vehículo.
//
// Se despliega sin verificar JWT (--no-verify-jwt): Traccar no manda
// sesión. Lo que identifica al chofer es su codigo_gps, que solo conoce él.
// Siempre responde 200 a Traccar (aunque descarte el punto) para que no
// reintente sin fin y llene la memoria del teléfono.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { leerClasico, leerJson, type Posicion } from './leer.ts'
import { avisarPorCorreo } from '../_shared/flotaAlerta.ts'

const ok = (texto = 'ok') => new Response(texto, { status: 200 })

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url)
    let posiciones: Posicion[] = []
    if (url.searchParams.has('lat')) posiciones = leerClasico(url.searchParams)
    else if (req.method === 'POST') {
      const tipo = req.headers.get('content-type') ?? ''
      const texto = await req.text()
      if (tipo.includes('json') || texto.trim().startsWith('{')) posiciones = leerJson(JSON.parse(texto))
      else posiciones = leerClasico(new URLSearchParams(texto))
    }
    if (!posiciones.length) return ok('sin posición')

    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const codigo = posiciones[0].codigo
    const { data: c } = await db.from('flota_conductores').select('id, empresa_id, activo').eq('codigo_gps', codigo).maybeSingle()
    if (!c || !c.activo) return ok('código desconocido')
    const { data: pago } = await db.rpc('flota_es_pago', { p_empresa: c.empresa_id })
    if (!pago) return ok('no es versión paga')

    // SOS de Traccar (0178): alerta de emergencia con o sin viaje abierto
    const sos = posiciones.find((p) => p.alarma === 'sos')
    if (sos) {
      const { data: id } = await db.rpc('flota_crear_alerta_conductor', {
        p_conductor: c.id, p_tipo: 'sos', p_origen: 'traccar', p_lat: sos.lat, p_lng: sos.lng,
        p_detalle: { precision_m: sos.precision_m, bateria: sos.bateria }, p_estado: 'abierta',
      })
      if (id) await avisarPorCorreo(db, id as string)
    }

    // Viajes del chofer que pueden contener estos puntos (abierto o cerrado hace poco)
    const desde = new Date(Math.min(...posiciones.map((p) => Date.parse(p.ts))) - 60_000).toISOString()
    const { data: viajes } = await db.from('flota_viajes').select('id, activo_id, inicio, fin')
      .eq('conductor_id', c.id).or(`fin.is.null,fin.gte.${desde}`)
    const filas = []
    const tocados = new Map<string, { cerrado: boolean; ultima: string }>()
    for (const p of posiciones) {
      const t = Date.parse(p.ts)
      const v = (viajes ?? []).find((x) => t >= Date.parse(x.inicio) - 60_000 && (x.fin == null || t <= Date.parse(x.fin) + 60_000))
      if (!v) continue
      filas.push({ empresa_id: c.empresa_id, viaje_id: v.id, activo_id: v.activo_id, ...p, codigo: undefined, alarma: undefined })
      const previo = tocados.get(v.id)
      tocados.set(v.id, { cerrado: v.fin != null, ultima: !previo || p.ts > previo.ultima ? p.ts : previo.ultima })
    }
    if (!filas.length) return ok('fuera de viaje')
    // Traccar reenvía lo guardado sin señal: la misma posición se ignora (0183)
    const { error } = await db.from('flota_posiciones')
      .upsert(filas.map(({ codigo: _c, alarma: _a, ...f }) => f), { onConflict: 'viaje_id,ts', ignoreDuplicates: true })
    if (error) throw error
    for (const [id, x] of tocados) {
      const { count } = await db.from('flota_posiciones').select('id', { count: 'exact', head: true }).eq('viaje_id', id)
      const cambio: Record<string, unknown> = { puntos: count ?? 0, ultima_posicion_at: x.ultima }
      // Puntos que llegaron tarde a un viaje cerrado: se recalculan sus km
      if (x.cerrado) {
        const { data: km } = await db.rpc('flota_km_gps', { p_viaje: id })
        cambio.km_gps = km ?? 0
      }
      await db.from('flota_viajes').update(cambio).eq('id', id)
      // Conducción (0178): exceso de velocidad en vivo; al viaje cerrado se le recalcula el resumen
      if (x.cerrado) await db.rpc('flota_conduccion_viaje', { p_viaje: id })
      else {
        const { data: alerta } = await db.rpc('flota_revisar_velocidad', { p_viaje: id })
        if (alerta) await avisarPorCorreo(db, alerta as string)
      }
    }
    return ok()
  } catch (e) {
    console.error(e)
    // 200 igual: un error nuestro no debe trancar la cola del teléfono
    return ok('error')
  }
})
