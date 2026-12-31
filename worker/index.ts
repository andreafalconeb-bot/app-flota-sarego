// Worker de EnMarcha: casi todo son los archivos de la PWA (web/dist).
// Solo /chofer-manifest/<token> pasa por aquí: el manifiesto de la app del
// chofer arranca en SU enlace, para que "Agregar a inicio" en el iPhone abra
// directo su pantalla (la app instalada no comparte memoria con Safari).
interface Env { ASSETS: { fetch: (r: Request) => Promise<Response> } }

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    const m = url.pathname.match(/^\/chofer-manifest\/([a-f0-9]{32,128})$/i)
    if (!m) return env.ASSETS.fetch(req)
    const manifiesto = {
      name: 'EnMarcha · Chofer',
      short_name: 'EnMarcha',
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
