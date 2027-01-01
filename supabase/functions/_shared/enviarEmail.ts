// Envío de correo genérico vía Resend — extraído de send-visit-email para
// reusarlo también en las invitaciones de Usuarios.tsx (crear-usuario-vendedor
// / configurar-usuario-vendedor). Mismas variables de entorno:
//   RESEND_API_KEY  - API key de Resend
//   REMITENTE_EMAIL - dirección "from" verificada en Resend
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const REMITENTE_EMAIL = Deno.env.get('REMITENTE_EMAIL') ?? 'reposicion@example.com'

export type ResultadoEnvio = { ok: true } | { ok: false; error: string }

export async function enviarEmail(params: { to: string; subject: string; html: string; from?: string }): Promise<ResultadoEnvio> {
  if (!RESEND_API_KEY) {
    return { ok: false, error: 'RESEND_API_KEY no configurada en las variables de entorno de la función.' }
  }
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: params.from ?? REMITENTE_EMAIL, to: params.to, subject: params.subject, html: params.html }),
    })
    if (!resp.ok) {
      return { ok: false, error: `Resend respondió ${resp.status}: ${await resp.text()}` }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
