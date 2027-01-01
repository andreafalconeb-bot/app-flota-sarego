// Edge Function: alerta de emergencia desde el portal del chofer de
// EnMarcha (botones de emergencia y posible choque). Ver la migración 0178.
//
// Sin verificar JWT (--no-verify-jwt): el chofer no tiene cuenta; lo
// identifica su token_portal. Crea la alerta con su ubicación y avisa por
// correo a los administradores de la empresa.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { avisarPorCorreo, TIPOS_ALERTA } from '../_shared/flotaAlerta.ts'

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405)
  try {
    const b = await req.json()
    const token = String(b.token ?? '')
    const tipo = String(b.tipo ?? '')
    if (!token || !TIPOS_ALERTA[tipo] || tipo === 'velocidad') return responder({ error: 'Datos incompletos.' }, 400)
    const estado = b.estado === 'descartada' ? 'descartada' : 'abierta'
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: c } = await db.from('flota_conductores').select('id').eq('token_portal', token).eq('activo', true).maybeSingle()
    if (!c) return responder({ error: 'Enlace no válido.' }, 403)
    const lat = numero(b.lat)
    const lng = numero(b.lng)
    const detalle: Record<string, unknown> = {}
    for (const k of ['precision_m', 'velocidad_kmh', 'g_max', 'nota']) if (b[k] != null) detalle[k] = typeof b[k] === 'string' ? String(b[k]).slice(0, 300) : numero(b[k])
    const { data: id, error } = await db.rpc('flota_crear_alerta_conductor', {
      p_conductor: c.id, p_tipo: tipo, p_origen: tipo === 'choque' ? 'acelerometro' : 'chofer',
      p_lat: lat, p_lng: lng, p_detalle: detalle, p_estado: estado,
    })
    if (error) return responder({ error: error.message }, 400)
    if (estado === 'abierta') await avisarPorCorreo(db, id as string)
    return responder({ id })
  } catch (e) {
    console.error(e)
    return responder({ error: 'No se pudo enviar la alerta.' }, 500)
  }
})
