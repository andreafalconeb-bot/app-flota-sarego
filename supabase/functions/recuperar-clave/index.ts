// Recuperar la contraseña de Cuídalo IA por correo (Andrea, 31/dic/2026; en su base propia desde 1/ene/2027).
//  * No pide sesión. Responde siempre lo mismo: no dice si el correo existe.
//  * El enlace lo genera Supabase (sirve una vez y vence) y lo manda Resend.
//    Lleva a /nueva-clave de la app. El código va después de "#" para que no
//    quede en registros, y se usa al guardar: abrir el enlace no lo gasta.
//  * Cada app tiene su cuenta y su clave (0184): cambia solo la de esa app y
//    nunca manda el enlace de otra (si no tiene cuenta ahí, se le dice).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { buscarCuentaApp } from '../_shared/cuentaApp.ts'
import { enviarCorreoFlota, FLOTA_NOMBRE, FLOTA_URL } from '../_shared/flotaMarca.ts'

// Esta base es solo de Cuídalo IA (Andrea, 1/ene/2027: las tres apps, cada una en su base)
const APPS = {
  flota: { nombre: FLOTA_NOMBRE, url: FLOTA_URL },
} as const
type App = keyof typeof APPS

function responder(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

function escapar(t: string) {
  return t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

async function huella(t: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
}

function plantilla(nombre: string, app: string, enlace: string) {
  return `
    <h2>Hola, ${escapar(nombre)}</h2>
    <p>Pediste recuperar tu contraseña de <strong>${escapar(app)}</strong>.</p>
    <p style="margin:24px 0">
      <a href="${escapar(enlace)}" style="background:#123a4a;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">Crear una contraseña nueva</a>
    </p>
    <p>El enlace sirve una sola vez y vence pronto. Si pediste varios, usa el más reciente.</p>
    <p style="color:#666;font-size:13px">Si no fuiste tú, ignora este correo: tu contraseña sigue igual. Nunca le pases este enlace a nadie.</p>
  `
}

async function procesar(email: string, pedida: App, ip: string) {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: pasa, error: errorTope } = await admin.rpc('registrar_recuperacion', {
    p_correo_h: await huella(email),
    p_ip_h: await huella(ip),
  })
  if (errorTope) throw new Error(errorTope.message)
  if (!pasa) return

  // Solo la cuenta de la app donde lo pide (Andrea, 31/dic/2026: las tres apps
  // son totalmente independientes). Nunca se busca ni se nombra otra app.
  const app = APPS[pedida]
  const cuenta = await buscarCuentaApp(admin, pedida, email)
  if (!cuenta) {
    // Esta base no conoce las cuentas de otras apps: a un correo sin cuenta no se le
    // escribe (no sirve para mandar correos a cualquiera)
    return
  }
  if (!cuenta.activo) return

  const { data: link, error: errorLink } = await admin.auth.admin.generateLink({ type: 'recovery', email: cuenta.email })
  if (errorLink) throw new Error(errorLink.message)
  const enlace = `${app.url.replace(/\/$/, '')}/nueva-clave#c=${encodeURIComponent(link.properties.hashed_token)}`
  const correo = { to: email, subject: `Recupera tu contraseña de ${app.nombre}`, html: plantilla(cuenta.nombre ?? '', app.nombre, enlace) }
  await mandar(pedida, correo)
}

async function mandar(_app: App, correo: { to: string; subject: string; html: string }) {
  const envio = await enviarCorreoFlota(correo)
  if (!envio.ok) throw new Error(envio.error)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return responder({ error: 'method not allowed' }, 405)
  const cuerpo = await req.json().catch(() => ({}))
  const email = String(cuerpo.email ?? '').trim().toLowerCase()
  const app: App = 'flota'
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return responder({ error: 'Escribe un correo válido.' }, 400)
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'sin-ip'

  // Se responde antes de buscar la cuenta: ni el texto ni la demora dicen
  // si el correo existe. Un fallo queda en el registro de la función.
  const tarea = procesar(email, app, ip).catch((e) => console.error('recuperar-clave:', e instanceof Error ? e.message : e))
  // deno-lint-ignore no-explicit-any
  const entorno = (globalThis as any).EdgeRuntime
  if (entorno?.waitUntil) entorno.waitUntil(tarea)
  else await tarea
  return responder({ ok: true })
})
