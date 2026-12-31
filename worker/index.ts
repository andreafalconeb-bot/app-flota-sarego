// Worker de Cuídalo IA (Andrea, 31/dic/2026). Atiende varios dominios:
//   · cuidaloia.app            → el panel (la PWA de web/dist).
//   · cuidaloia.com            → la página de presentación (landing.ts); cualquier otra
//                                ruta (/login, /chofer/…) va al panel.
//   · cuidalo-ia.com, www.*    → 301 a cuidaloia.com (o al panel si era www.cuidaloia.app).
//   · flota.distribuidorasarego.com (viejo) → quien entra por primera vez va directo al
//     panel nuevo; quien ya tenía la app la abre desde su service worker y la pantalla de
//     mudanza sube lo pendiente antes de pasar (web/src/lib/mudanza.ts).
// Además, /chofer-manifest/<token>: el manifiesto de la app del chofer arranca en SU
// enlace, para que "Agregar a inicio" en el iPhone abra directo su pantalla.
// Y POST /api/correo: los correos de la app (invitaciones, claves, emergencias) salen
// por Cloudflare desde notificaciones@cuidaloia.com (correo.ts).
import { landing } from './landing'
import { enviarCorreo, type EnvCorreo } from './correo'

interface Env extends EnvCorreo { ASSETS: { fetch: (r: Request) => Promise<Response> } }

const PANEL = 'cuidaloia.app'
const PRESENTACION = 'cuidaloia.com'
const VIEJO = 'flota.distribuidorasarego.com'
const A_PRESENTACION = new Set(['www.cuidaloia.com', 'cuidalo-ia.com', 'www.cuidalo-ia.com'])
const A_PANEL = new Set(['www.cuidaloia.app'])

const mover = (host: string, url: URL, status = 301) =>
  Response.redirect(`https://${host}${url.pathname}${url.search}`, status)

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    const host = url.hostname
    const navegacion = req.method === 'GET' && (req.headers.get('sec-fetch-mode') === 'navigate' || (req.headers.get('accept') ?? '').includes('text/html'))

    if (url.pathname === '/api/correo') return enviarCorreo(req, env)
    if (A_PRESENTACION.has(host)) return mover(PRESENTACION, url)
    if (A_PANEL.has(host)) return mover(PANEL, url)
    if (host === PRESENTACION) {
      if (url.pathname === '/' || url.pathname === '/index.html') {
        return new Response(landing(), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } })
      }
      if (url.pathname === '/favicon.svg') return env.ASSETS.fetch(req)
      return mover(PANEL, url, 302)
    }
    // Dominio viejo: una visita nueva (sin service worker) no tiene nada guardado
    // aquí y pasa directo. Los archivos (sw.js, js) se siguen sirviendo para que la
    // app instalada se actualice y muestre la mudanza.
    if (host === VIEJO && navegacion && !url.pathname.startsWith('/chofer-manifest/')) {
      return mover(PANEL, url, 302)
    }

    const m = url.pathname.match(/^\/chofer-manifest\/([a-f0-9]{32,128})$/i)
    if (!m) return env.ASSETS.fetch(req)
    const manifiesto = {
      name: 'Cuídalo IA · Chofer',
      short_name: 'Cuídalo IA',
      id: `/chofer/${m[1]}`,
      start_url: `/chofer/${m[1]}`,
      scope: '/chofer/',
      display: 'standalone',
      theme_color: '#123a4a',
      background_color: '#f3f5f6',
      icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
    }
    return new Response(JSON.stringify(manifiesto), {
      headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'no-store' },
    })
  },
}
