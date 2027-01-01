// Correos de Cuídalo IA por Cloudflare Email Service (Andrea, 31/dic/2026: sin Resend).
// Las Edge Functions de Supabase llaman POST /api/correo con la clave compartida
// CORREO_CLAVE (secreto del Worker y de Supabase, no está en el código) y este Worker
// manda el correo con el binding CORREO desde notificaciones@cuidaloia.com.
// Si Cloudflare no lo acepta (dominio sin activar en Email Sending o plan que solo
// deja mandar a direcciones verificadas), responde 502 con el código y la función
// lo manda por la vía vieja: ningún correo se pierde.
export interface EnvCorreo {
  CORREO?: { send: (m: Record<string, unknown>) => Promise<{ messageId: string }> }
  CORREO_CLAVE?: string
  // La de la base propia de Cuídalo IA (Andrea, 1/ene/2027); las dos sirven mientras se muda
  CORREO_CLAVE_2?: string
}

const REMITENTE = { email: 'notificaciones@cuidaloia.com', name: 'Cuídalo IA' }

const json = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } })

function iguales(a: string, b: string) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

export async function enviarCorreo(req: Request, env: EnvCorreo): Promise<Response> {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'Solo POST' })
  const dada = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const valida = [env.CORREO_CLAVE ?? '', env.CORREO_CLAVE_2 ?? ''].some((c) => c.length >= 32 && iguales(dada, c))
  if (!valida) return json(401, { ok: false, error: 'No autorizado' })
  if (!env.CORREO) return json(503, { ok: false, error: 'Sin binding CORREO' })
  let p: { to?: unknown; subject?: unknown; html?: unknown }
  try { p = await req.json() } catch { return json(400, { ok: false, error: 'JSON inválido' }) }
  const to = typeof p.to === 'string' ? p.to.trim() : ''
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to) || typeof p.subject !== 'string' || typeof p.html !== 'string') {
    return json(400, { ok: false, error: 'Faltan to, subject o html' })
  }
  try {
    const r = await env.CORREO.send({ from: REMITENTE, to, subject: p.subject.slice(0, 900), html: p.html })
    return json(200, { ok: true, id: r.messageId })
  } catch (e) {
    const codigo = e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : ''
    return json(502, { ok: false, codigo, error: e instanceof Error ? e.message : String(e) })
  }
}
