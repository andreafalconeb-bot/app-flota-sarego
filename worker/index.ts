// Worker de Cuídalo IA (Andrea, 31/dic/2026). Atiende varios dominios:
//   · cuidaloia.app            → el panel (la PWA de web/dist).
//   · cuidaloia.com            → la página de presentación (landing.ts); cualquier otra
//                                ruta (/login, /chofer/…) va al panel.
//   · cuidalo-ia.com, www.*    → 301 a cuidaloia.com (o al panel si era www.cuidaloia.app).
// Además, /chofer-manifest/<token>: el manifiesto de la app del chofer arranca en SU
// enlace, para que "Agregar a inicio" en el iPhone abra directo su pantalla.
// Y POST /api/correo: los correos de la app (invitaciones, claves, emergencias) salen
// por Cloudflare desde notificaciones@cuidaloia.com (correo.ts).
// Y cada lunes a las 6 a. m. (cron), el resumen semanal con IA (resumen.ts).
import { aliados, gracias, landing, privacidad } from './landing'
import { enviarCorreo, type EnvCorreo } from './correo'
import { correrResumen, resumenAPedido, type EnvResumen } from './resumen'

interface Env extends EnvCorreo, EnvResumen { ASSETS: { fetch: (r: Request) => Promise<Response> } }

const PANEL = 'cuidaloia.app'
const PRESENTACION = 'cuidaloia.com'
const A_PRESENTACION = new Set(['www.cuidaloia.com', 'cuidalo-ia.com', 'www.cuidalo-ia.com'])
const A_PANEL = new Set(['www.cuidaloia.app'])

// Cabeceras de seguridad de todo lo que sale de este Worker (Andrea, 1/ene/2027)
const SEGURIDAD: Record<string, string> = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'permissions-policy': 'camera=(self), geolocation=(self), microphone=()',
}
function conSeguridad(r: Response): Response {
  const h = new Headers(r.headers)
  for (const [k, v] of Object.entries(SEGURIDAD)) if (!h.has(k)) h.set(k, v)
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h })
}
// cuidaloia.com se puede indexar; el panel no (es privado y su portada es el login)
const ROBOTS_PRESENTACION = 'User-agent: *\nAllow: /\nSitemap: https://cuidaloia.com/sitemap.xml\n'
const ROBOTS_PANEL = 'User-agent: *\nDisallow: /\n'
const SITEMAP = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
  ['/', '/aliados', '/privacidad'].map((r) => `<url><loc>https://cuidaloia.com${r}</loc></url>`).join('') + '</urlset>\n'
const texto = (t: string, tipo: string) => new Response(t, { headers: { 'content-type': tipo, 'cache-control': 'public, max-age=3600' } })

const mover = (host: string, url: URL, status = 301) =>
  Response.redirect(`https://${host}${url.pathname}${url.search}`, status)

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    return conSeguridad(await atender(req, env))
  },

  // Lunes 10:00 UTC = 6 a. m. en Venezuela: resumen semanal con IA
  async scheduled(_ev: unknown, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }): Promise<void> {
    ctx.waitUntil(correrResumen(env).then((r) => console.log('resumen semanal', JSON.stringify(r))))
  },
}

async function atender(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    const host = url.hostname

    // Siempre por HTTPS
    if (url.protocol === 'http:') return mover(host, url)
    if (url.pathname === '/api/correo') return enviarCorreo(req, env)
    if (url.pathname === '/api/resumen-semanal') return resumenAPedido(req, env)
    if (A_PRESENTACION.has(host)) return mover(PRESENTACION, url)
    if (A_PANEL.has(host)) return mover(PANEL, url)
    if (host === PRESENTACION) {
      const html = (h: string, status = 200, cache = 'public, max-age=300') => new Response(h, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache } })
      if (url.pathname === '/' || url.pathname === '/index.html') return html(landing())
      if (url.pathname === '/aliados' || url.pathname === '/aliados/') return html(aliados())
      if (url.pathname === '/privacidad' || url.pathname === '/privacidad/') return html(privacidad())
      if (url.pathname === '/api/demo') return pedirDemo(req, env, html)
      if (['/favicon.svg', '/compartir.png', '/isotipo.svg', '/logo-cuidaloia.svg', '/cuidaloia-brochure.pdf'].includes(url.pathname) || /^\/capturas\/[a-z0-9-]+\.webp$/.test(url.pathname)) return env.ASSETS.fetch(req)
      if (url.pathname === '/robots.txt') return texto(ROBOTS_PRESENTACION, 'text/plain; charset=utf-8')
      if (url.pathname === '/sitemap.xml') return texto(SITEMAP, 'application/xml; charset=utf-8')
      return mover(PANEL, url, 302)
    }
    // App de inicio del operador. /chofer-manifest/ queda para las que ya se instalaron con el nombre viejo
    if (url.pathname === '/robots.txt') return texto(ROBOTS_PANEL, 'text/plain; charset=utf-8')
    const m = url.pathname.match(/^\/(operador|chofer)-manifest\/([a-f0-9]{32,128})$/i)
    if (!m) return env.ASSETS.fetch(req)
    const ruta = m[1].toLowerCase()
    const manifiesto = {
      name: 'Cuídalo IA · Operador',
      short_name: 'Cuídalo IA',
      id: `/${ruta}/${m[2]}`,
      start_url: `/${ruta}/${m[2]}`,
      scope: `/${ruta}/`,
      display: 'standalone',
      theme_color: '#123a4a',
      background_color: '#f3f5f6',
      icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
    }
    return new Response(JSON.stringify(manifiesto), {
      headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'no-store' },
    })
}

// Formulario de demo técnica (cuidaloia.com/#demo). Con JavaScript llega en JSON y se
// responde JSON; sin JavaScript llega como formulario y se responde con /gracias.
async function pedirDemo(req: Request, env: Env, html: (h: string, s?: number, c?: string) => Response): Promise<Response> {
  if (req.method !== 'POST') return Response.redirect('https://cuidaloia.com/#demo', 302)
  const esJson = (req.headers.get('content-type') ?? '').includes('json')
  let datos: Record<string, unknown> = {}
  try {
    datos = esJson ? await req.json() : Object.fromEntries((await req.formData()).entries())
  } catch { /* cuerpo vacío */ }
  let status = 502
  let j: { ok?: boolean; error?: string } = { error: 'No se pudo enviar. Intenta de nuevo en un rato.' }
  try {
    const r = await fetch(`${env.SUPABASE_URL}/functions/v1/demo-solicitud`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...datos, ip: req.headers.get('cf-connecting-ip') ?? '' }),
    })
    status = r.status
    j = await r.json().catch(() => j)
  } catch { /* sin respuesta */ }
  if (esJson) return new Response(JSON.stringify(j), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  return html(gracias(!!j.ok, j.error), j.ok ? 200 : status, 'no-store')
}
