// CuidaloIA · solicitud de demo técnica desde cuidaloia.com (Andrea, 1/ene/2027).
// La llama el Worker (POST cuidaloia.com/api/demo) con la IP del visitante. Guarda la
// solicitud en `demo_solicitudes` y avisa por correo a los administradores de la app.
// Sin JWT: es un formulario público. Defensas: campo trampa, tope por conexión y por
// correo, largo máximo de cada campo.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { enviarCorreoFlota } from '../_shared/flotaMarca.ts'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const corto = (v: unknown, max: number) => {
  const t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''
  return t ? t.slice(0, max) : null
}
const escapar = (t: string | null) => (t ?? '—').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

async function huella(ip: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cuidaloia-demo:' + ip))
  return Array.from(new Uint8Array(b).slice(0, 12)).map((x) => x.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return responder({ error: 'Solo POST' }, 405)
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!b) return responder({ error: 'Formulario no válido' }, 400)
  // Campo trampa: una persona no lo ve; un robot lo llena. Se responde igual que si nada.
  if (corto(b.sitio_web, 200)) return responder({ ok: true })

  const f = {
    nombre: corto(b.nombre, 120), empresa: corto(b.empresa, 160), cargo: corto(b.cargo, 120),
    correo: corto(b.correo, 160)?.toLowerCase() ?? null, telefono: corto(b.telefono, 40), ubicacion: corto(b.ubicacion, 120),
    activos: corto(b.activos, 40), tipo_operacion: corto(b.tipo_operacion, 80), interes: corto(b.interes, 80),
    mensaje: typeof b.mensaje === 'string' ? b.mensaje.trim().slice(0, 2000) || null : null,
  }
  if (!f.nombre || !f.empresa) return responder({ error: 'Escribe tu nombre y el de tu empresa.' }, 400)
  if (!f.correo || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(f.correo)) return responder({ error: 'Escribe un correo válido.' }, 400)

  const ip = String(b.ip ?? req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
  const ip_hash = ip ? await huella(ip) : null
  const hace = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
  if (ip_hash) {
    const { count } = await db.from('demo_solicitudes').select('id', { count: 'exact', head: true }).eq('ip_hash', ip_hash).gte('created_at', hace(1))
    if ((count ?? 0) >= 5) return responder({ error: 'Recibimos varias solicitudes desde tu conexión. Intenta más tarde.' }, 429)
  }
  const { count: porCorreo } = await db.from('demo_solicitudes').select('id', { count: 'exact', head: true }).ilike('correo', f.correo).gte('created_at', hace(24))
  if ((porCorreo ?? 0) >= 3) return responder({ ok: true, repetida: true })

  const origen = typeof b.origen === 'object' && b.origen ? Object.fromEntries(
    Object.entries(b.origen as Record<string, unknown>).slice(0, 10).map(([k, v]) => [k.slice(0, 40), String(v ?? '').slice(0, 200)]),
  ) : {}
  const { data: fila, error } = await db.from('demo_solicitudes').insert({ ...f, origen, ip_hash }).select('id, created_at').single()
  if (error) {
    console.error('demo-solicitud', error)
    return responder({ error: 'No pudimos guardar tu solicitud. Intenta de nuevo en un rato.' }, 500)
  }

  const { data: destinos } = await db.rpc('demo_destinos')
  const html = `<h2>Solicitud de demo técnica</h2><table cellpadding="4">${[
    ['Nombre', f.nombre], ['Empresa', f.empresa], ['Cargo', f.cargo], ['Correo', f.correo], ['Teléfono', f.telefono],
    ['Ubicación', f.ubicacion], ['Activos', f.activos], ['Operación', f.tipo_operacion], ['Interés', f.interes], ['Mensaje', f.mensaje],
  ].map(([k, v]) => `<tr><td><b>${k}</b></td><td>${escapar(v)}</td></tr>`).join('')}</table><p style="color:#666">Llegó desde cuidaloia.com el ${new Date(fila.created_at).toLocaleString('es-VE', { timeZone: 'America/Caracas' })}.</p>`
  let enviado = false
  for (const d of (destinos ?? []) as { email: string }[]) {
    const r = await enviarCorreoFlota({ to: d.email, subject: `Demo técnica: ${f.empresa}`, html })
    enviado ||= r.ok
  }
  if (enviado) await db.from('demo_solicitudes').update({ aviso_enviado: true }).eq('id', fila.id)
  return responder({ ok: true })
})
