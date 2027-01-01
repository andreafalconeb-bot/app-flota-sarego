// Marca de la app de flotas: Cuídalo IA (Andrea, 31/dic/2026): panel en cuidaloia.app,
// presentación y correo en cuidaloia.com.
// Reemplaza a EnMarcha y a flota.distribuidorasarego.com: nada que vea el cliente
// o el chofer queda en el dominio del distribuidor.
import { enviarEmail, type ResultadoEnvio } from './enviarEmail.ts'
import { claveCorreo } from './claveCorreo.ts'

export const FLOTA_NOMBRE = 'Cuídalo IA'
// El panel vive en cuidaloia.app; cuidaloia.com es la presentación y el correo
export const FLOTA_URL = 'https://cuidaloia.app'
// Sin Resend para cuidaloia.com (Andrea, 31/dic/2026): los correos salen por Cloudflare
// Email Service desde el Worker del panel (worker/correo.ts del repo app-flota-sarego),
// con la clave compartida CORREO_CLAVE. Si Cloudflare todavía no lo acepta, sale por
// Resend con la dirección que ya está verificada: el nombre sigue siendo Cuídalo IA.
const REMITENTE_RESPALDO = `${FLOTA_NOMBRE} <notificaciones@distribuidorasarego.com>`

async function porCloudflare(p: { to: string; subject: string; html: string }): Promise<ResultadoEnvio> {
  let CORREO_CLAVE = ''
  try { CORREO_CLAVE = await claveCorreo() } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) } }
  if (CORREO_CLAVE.length < 32) return { ok: false, error: 'CORREO_CLAVE no configurada' }
  try {
    const r = await fetch(`${FLOTA_URL}/api/correo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${CORREO_CLAVE}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(p),
      signal: AbortSignal.timeout(10_000),
    })
    if (r.ok) return { ok: true }
    return { ok: false, error: `Cloudflare respondió ${r.status}: ${(await r.text()).slice(0, 300)}` }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// Segunda vía: una cuenta de Resend aparte, solo para Cuídalo IA (la gratis admite un
// dominio y el de la cuenta de siempre ya es distribuidorasarego.com). Se activa sola
// cuando existe el secreto RESEND_API_KEY_FLOTA y cuidaloia.com está verificado allá.
const RESEND_FLOTA = Deno.env.get('RESEND_API_KEY_FLOTA') ?? ''
async function porResendFlota(p: { to: string; subject: string; html: string }): Promise<ResultadoEnvio> {
  if (!RESEND_FLOTA) return { ok: false, error: 'RESEND_API_KEY_FLOTA no configurada' }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_FLOTA}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: `${FLOTA_NOMBRE} <notificaciones@cuidaloia.com>`, ...p }),
      signal: AbortSignal.timeout(10_000),
    })
    if (r.ok) return { ok: true }
    return { ok: false, error: `Resend (Cuídalo IA) respondió ${r.status}: ${(await r.text()).slice(0, 300)}` }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function enviarCorreoFlota(p: { to: string; subject: string; html: string }): Promise<ResultadoEnvio> {
  const cf = await porCloudflare(p)
  if (cf.ok) return cf
  const rf = await porResendFlota(p)
  if (rf.ok) return rf
  console.warn('Correo de Cuídalo IA por la vía vieja:', cf.error, '|', rf.error)
  return enviarEmail({ ...p, from: REMITENTE_RESPALDO })
}
