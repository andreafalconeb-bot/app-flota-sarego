// Resumen semanal con IA de Cuídalo IA (Andrea, 31/dic/2026): cada lunes a las 6 a. m.
// (Venezuela, cron "0 10 * * 1" en wrangler.toml). Para cada empresa de la versión
// completa con el resumen encendido: baja sus datos como la app (Edge Function
// flota-resumen-ia, acción 'datos'), arma los hechos con los mismos cálculos de la app
// (web/src/lib/resumenSemanal.ts) y le pide a la Edge Function el resumen con IA y el
// correo. La IA no ve los datos crudos: solo los hechos.
// POST /api/resumen-semanal (clave CORREO_CLAVE) hace lo mismo a pedido, para probar:
// con "solo_a" el correo le llega solo a esa dirección.
import { hayDeQueHablar, hechosSemana } from '../web/src/lib/resumenSemanal'
import { datosVacios, ORDEN_COLECCIONES, TABLAS, type Coleccion, type Datos } from '../web/src/lib/tipos'

export interface EnvResumen { CORREO_CLAVE?: string; CORREO_CLAVE_2?: string; SUPABASE_URL?: string }

// La base de Cuídalo IA guarda la clave nueva (CORREO_CLAVE_2 aquí, `correo_clave` en su Vault)
const claveBase = (env: EnvResumen) => ((env.CORREO_CLAVE_2 ?? '').length >= 32 ? env.CORREO_CLAVE_2! : env.CORREO_CLAVE ?? '')

const hoyVzla = () => new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10)

async function llamar(env: EnvResumen, cuerpo: unknown): Promise<any> {
  const r = await fetch(`${env.SUPABASE_URL}/functions/v1/flota-resumen-ia`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${claveBase(env)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`flota-resumen-ia ${r.status}: ${(j as { error?: string }).error ?? ''}`)
  return j
}

export interface Resultado { empresa: string; ok: boolean; ia_error?: string | null; enviados?: number; omitida?: string; error?: string }

export async function correrResumen(env: EnvResumen, p: { empresa?: string | null; soloA?: string | null } = {}): Promise<Resultado[]> {
  if (!env.SUPABASE_URL || claveBase(env).length < 32) throw new Error('Falta SUPABASE_URL o CORREO_CLAVE')
  const { empresas } = await llamar(env, { accion: 'empresas', todas: !!p.soloA }) as { empresas: { id: string; nombre: string }[] }
  const lista = p.empresa ? empresas.filter((e) => e.id === p.empresa) : empresas
  const hoy = hoyVzla()
  const tablas = ORDEN_COLECCIONES.map((c) => TABLAS[c])
  const out: Resultado[] = []
  // Una por una: son pocas y así no se pisan los límites de la IA
  for (const e of lista) {
    try {
      const { filas } = await llamar(env, { accion: 'datos', empresa: e.id, tablas }) as { filas: Record<string, unknown[]> }
      const d = datosVacios() as unknown as Record<Coleccion, unknown[]>
      for (const c of ORDEN_COLECCIONES) d[c] = filas[TABLAS[c]] ?? []
      const hechos = hechosSemana(d as unknown as Datos, e.nombre, hoy)
      if (!hayDeQueHablar(hechos)) {
        out.push({ empresa: e.id, ok: true, omitida: 'sin activos' })
        continue
      }
      const r = await llamar(env, { accion: 'resumir', empresa: e.id, hechos, solo_a: p.soloA ?? null })
      out.push({ empresa: e.id, ok: true, ia_error: r.ia_error ?? null, enviados: r.enviados ?? 0, omitida: r.repetido ? 'ya se mandó esta semana' : undefined })
    } catch (err) {
      console.error('resumen semanal', e.id, err)
      out.push({ empresa: e.id, ok: false, error: err instanceof Error ? err.message : String(err) })
    }
  }
  return out
}

function igual(a: string, b: string) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

/** POST /api/resumen-semanal, con la clave: la corrida a pedido (para probar). */
export async function resumenAPedido(req: Request, env: EnvResumen): Promise<Response> {
  const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } })
  if (req.method !== 'POST') return json({ error: 'Solo POST' }, 405)
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const valida = [env.CORREO_CLAVE ?? '', env.CORREO_CLAVE_2 ?? ''].some((c) => c.length >= 32 && igual(token, c))
  if (!valida) return json({ error: 'No autorizado' }, 401)
  const b = (await req.json().catch(() => ({}))) as { empresa?: string | null; solo_a?: string | null }
  if (!b.solo_a || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(b.solo_a)) return json({ error: 'Falta solo_a: a pedido, el correo va a una sola dirección' }, 400)
  try {
    return json({ resultados: await correrResumen(env, { empresa: b.empresa ?? null, soloA: b.solo_a }) })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
}
