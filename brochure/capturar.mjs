import pw from '/opt/node-tools/node_modules/playwright/index.js'
const { chromium } = pw
import { readFileSync, existsSync } from 'node:fs'
import { join, extname } from 'node:path'
import { datos, empresa, usuario } from './demo.mjs'
const DIST = new URL('../web/dist', import.meta.url).pathname
const TABLA = { flota_sitios: 'sitios', flota_activos: 'activos', flota_lecturas: 'lecturas', flota_compartimientos: 'compartimientos', flota_documentos: 'documentos', flota_filtros: 'filtros', flota_conductores: 'conductores', flota_turnos: 'turnos', flota_viajes: 'viajes', flota_analisis: 'analisis', flota_servicios: 'servicios', flota_combustible: 'combustible', flota_costos: 'costos', flota_costos_fijos: 'costosFijos', flota_facturas: 'facturas', flota_neumaticos: 'neumaticos', flota_neumatico_movimientos: 'movimientos', flota_inspecciones: 'inspecciones', flota_inspeccion_neumaticos: 'inspeccionNeumaticos', flota_fluido_movimientos: 'fluidoMovimientos', flota_ordenes: 'ordenes' }
const RPC = {
  cuenta_de_app: true, flota_es_sarego: false, flota_es_gestion: false, flota_terminos_vigentes: 4,
  flota_registrar_sincronizacion: new Date().toISOString(), flota_mis_empresas: [{ ...empresa, activos: 8, usuarios: 3, dias_sin_sincronizar: 0, estado_sincronizacion: 'ok' }],
  flota_reservar_hojas: datos.activos.map((a, i) => ({ activo_id: a.id, numero: 124 + i, codigo: 'HS-' + String(124 + i).padStart(6, '0') })),
}
const tipos = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' }
const desconocidos = new Set()
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: usuario.id, role: 'authenticated', exp: 4102444800, email: usuario.email })}.x`
const user = { id: usuario.id, aud: 'authenticated', role: 'authenticated', email: usuario.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const sesion = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: 4102444800, user }

export async function abrir({ ancho = 1440, alto = 900, escala = 2 } = {}) {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: escala, serviceWorkers: 'block', locale: 'es-VE', timezoneId: 'America/Caracas' })
  await ctx.addInitScript(([s, id]) => {
    localStorage.setItem('sb-odtyyqspedrukvbkmisb-auth-token', s)
  }, [JSON.stringify(sesion), empresa.id])
  await ctx.route('https://odtyyqspedrukvbkmisb.supabase.co/**', async (r) => {
    const u = new URL(r.request().url())
    const uno = (r.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const json = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) })
    if (u.pathname.startsWith('/auth/v1/user')) return json(user)
    if (u.pathname.startsWith('/auth/v1/')) return json(sesion)
    if (u.pathname.startsWith('/functions/v1/')) return json({ datos: [] })
    const m = /^\/rest\/v1\/(rpc\/)?(\w+)/.exec(u.pathname)
    if (!m) return json({})
    if (m[1]) { if (!(m[2] in RPC)) desconocidos.add('rpc ' + m[2]); return json(RPC[m[2]] ?? []) }
    const t = m[2]
    let filas
    if (t === 'profiles') filas = [{ nombre_completo: usuario.nombre, role: 'cliente_externo', debe_cambiar_password: false }]
    else if (t === 'flota_usuarios') filas = [{ empresa_id: empresa.id, rol: process.env.ROL || 'admin', activo: true, terminos_version: 4, flota_empresas: { nombre: empresa.nombre }, user_id: usuario.id }]
    else if (t === 'flota_empresas') filas = [empresa]
    else if (TABLA[t]) filas = datos[TABLA[t]]
    else { desconocidos.add('tabla ' + t); filas = [] }
    if (uno) return json(filas[0] ?? null)
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': `0-${Math.max(0, filas.length - 1)}/${filas.length}` }, body: JSON.stringify(filas) })
  })
  await ctx.route('https://cuidaloia.app/**', (r) => {
    const p = new URL(r.request().url()).pathname
    let f = join(DIST, p)
    if (p === '/' || !existsSync(f) || !extname(p)) f = join(DIST, 'index.html')
    return r.fulfill({ status: 200, contentType: tipos[extname(f)] ?? 'application/octet-stream', body: readFileSync(f) })
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.log('ERR', e.message))
  return { b, page, desconocidos, E: empresa.id, datos }
}
if (process.argv[2] && import.meta.url.endsWith('capturar.mjs') && process.argv[1].endsWith('capturar.mjs')) {
  const { b, page, desconocidos, E } = await abrir()
  await page.goto(`https://cuidaloia.app/e/${E}/${process.argv[2]}`)
  await page.waitForTimeout(4000)
  await page.screenshot({ path: `prueba.png` })
  console.log([...desconocidos])
  console.log((await page.innerText('body')).slice(0, 600))
  await b.close()
}
