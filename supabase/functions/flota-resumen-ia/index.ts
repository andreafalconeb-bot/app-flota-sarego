// Cuídalo IA: resumen semanal con inteligencia artificial (Andrea, 31/dic/2026; 0189).
//
// Los HECHOS los arma la app con sus cálculos (web/src/lib/resumenSemanal.ts del repo
// app-flota-sarego): el Worker de cuidaloia.app cada lunes a las 6 a. m. o la app con
// "Generar ahora". Aquí se le piden a Claude por prioridad, se revisa que no invente
// números (validar.ts), se guarda en flota_resumenes y se manda por correo.
//
// Quién llama (sin verificación del gateway: se valida aquí):
//   · El Worker, con la clave CORREO_CLAVE: acciones 'empresas', 'datos' y 'resumir'.
//   · Un usuario de la app: 'resumir' de su empresa, si la administra (origen manual,
//     hasta 3 por día; solo se manda por correo a quien lo pide si lo pide).
//   · La service role (workflow flota-resumen-probar.yml): 'disparar', que le pide al
//     Worker la corrida completa de una empresa, con el correo solo a una dirección.
// Privacidad: a la IA no le llegan los nombres de los conductores ("Conductor 1"…).
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { enviarCorreoFlota, FLOTA_NOMBRE, FLOTA_URL } from '../_shared/flotaMarca.ts'
import { cuantas, htmlResumen, type ResumenIA } from './correo.ts'
import { numerosInventados } from './validar.ts'

const MODELO = 'claude-opus-5-6'
const URL_BASE = Deno.env.get('SUPABASE_URL')!
const SERVICIO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
import { claveCorreo } from '../_shared/claveCorreo.ts'
const MANUALES_POR_DIA = 3

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

function igual(a: string, b: string) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

async function esServiceRole(token: string) {
  if (token.split('.').length === 3) {
    try {
      const datos = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
      if (datos.role !== 'service_role') return false
    } catch {
      return false
    }
  }
  const { error } = await createClient(URL_BASE, token).auth.admin.listUsers({ page: 1, perPage: 1 })
  return !error
}

/** Hoy en Venezuela (UTC−4) y el lunes de esa semana. */
function hoyVzla() {
  const hoy = new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10)
  const d = new Date(hoy + 'T12:00:00Z')
  const lunes = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10)
  return { hoy, lunes }
}

const SISTEMA = `Eres el analista de mantenimiento de ${FLOTA_NOMBRE}, una aplicación de mantenimiento de flotas. Cada lunes le escribes al dueño y al gerente de mantenimiento de una empresa un resumen corto de lo que hay que atender, en español de Venezuela y tuteando. Escribe los decimales con coma (0,4 Kg; 1,5 mm).

Recibes los HECHOS de la semana en JSON, calculados por la aplicación. Reglas:
- Usa solo los hechos. No calcules números nuevos (ni sumas, ni promedios, ni ahorros, ni proyecciones): cada cifra que escribas tiene que aparecer tal cual en los hechos. Puedes nombrar fechas como "8 de enero".
- Si un dato falta, no lo supongas: dilo en falta_cargar.
- Ordena por lo que más arriesga la operación o la seguridad: emergencias sin atender y viajes con aviso; cambios vencidos; lo de los próximos 7 días; neumáticos que llegan al remanente y compras que faltan; conducción riesgosa; lecturas atrasadas y odómetro contra GPS; lo demás.
- Agrupa lo repetido (por ejemplo, varios cambios del mismo activo o el mismo producto) en una sola prioridad.
- Los conductores vienen como "Conductor 1", "Conductor 2"…: escríbelos exactamente así.
- No nombres a ningún distribuidor ni proveedor por su nombre de empresa; los productos sí, como vienen.
- No inventes causas; sugiere qué revisar.
- Sé breve: titular de una oración; hasta 6 prioridades, cada detalle en una o dos oraciones y una acción concreta; bien y falta_cargar en una oración cada uno (o vacíos).`

const ESQUEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['titular', 'prioridades', 'bien', 'falta_cargar'],
  properties: {
    titular: { type: 'string', description: 'Una oración con lo más importante de la semana' },
    prioridades: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['cuando', 'titulo', 'detalle', 'accion'],
        properties: {
          cuando: { type: 'string', enum: ['hoy', 'esta_semana', 'proximas_semanas'] },
          titulo: { type: 'string' },
          detalle: { type: 'string' },
          accion: { type: 'string' },
        },
      },
    },
    bien: { type: 'string', description: 'Lo que va bien, o vacío' },
    falta_cargar: { type: 'string', description: 'Datos que faltan para que el resumen sea completo, o vacío' },
  },
}

const textos = (r: ResumenIA) => [r.titular, r.bien, r.falta_cargar, ...r.prioridades.flatMap((p) => [p.titulo, p.detalle, p.accion])].join('\n')

// deno-lint-ignore no-explicit-any
type Hechos = Record<string, any>

/** Cambia los nombres de los conductores por "Conductor N" y devuelve cómo deshacerlo. */
function seudonimos(h: Hechos): { hechos: Hechos; volver: (t: string) => string } {
  const copia: Hechos = structuredClone(h)
  const nombres = new Map<string, string>()
  const alias = (n: string) => nombres.get(n) ?? nombres.set(n, `Conductor ${nombres.size + 1}`).get(n)!
  for (const lista of ['conduccion_7d', 'viajes_con_aviso']) {
    for (const x of copia[lista] ?? []) if (typeof x.conductor === 'string') x.conductor = alias(x.conductor)
  }
  const pares = [...nombres.entries()].sort((a, b) => b[1].length - a[1].length)
  return {
    hechos: copia,
    volver: (t) => pares.reduce((s, [real, a]) => s.replace(new RegExp(`${a}(?!\\d)`, 'g'), real), t),
  }
}

async function pedirResumen(hechos: Hechos): Promise<{ resumen: ResumenIA | null; error: string | null; entrada: number; salida: number }> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) return { resumen: null, error: 'Falta ANTHROPIC_API_KEY', entrada: 0, salida: 0 }
  const anthropic = new Anthropic({ apiKey, timeout: 120_000, maxRetries: 1 })
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: `HECHOS:\n${JSON.stringify(hechos)}` }]
  let entrada = 0
  let salida = 0
  for (let intento = 0; intento < 2; intento++) {
    const r = await anthropic.beta.messages.create({
      model: MODELO,
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SISTEMA,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA } },
      messages,
    })
    entrada += r.usage.input_tokens + (r.usage.cache_read_input_tokens ?? 0) + (r.usage.cache_creation_input_tokens ?? 0)
    salida += r.usage.output_tokens
    if (r.stop_reason !== 'end_turn') {
      if (r.stop_reason === 'schema_enforcement_failed' && intento === 0) continue
      return { resumen: null, error: `La IA terminó con ${r.stop_reason}`, entrada, salida }
    }
    const texto = r.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
    let resumen: ResumenIA
    try {
      resumen = JSON.parse(texto)
    } catch {
      return { resumen: null, error: 'La IA no devolvió JSON', entrada, salida }
    }
    const malos = numerosInventados(textos(resumen), hechos)
    if (!malos.length) return { resumen, error: null, entrada, salida }
    if (intento === 1) return { resumen: null, error: `Números que no están en los hechos: ${malos.join(', ')}`, entrada, salida }
    messages.push({ role: 'assistant', content: r.content })
    messages.push({ role: 'user', content: `Estos números no están en los hechos: ${malos.join(', ')}. Reescribe el resumen usando solo cifras que aparezcan tal cual en los hechos.` })
  }
  return { resumen: null, error: 'Sin resumen', entrada, salida }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return responder({ error: 'Solo POST' }, 405)
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  // deno-lint-ignore no-explicit-any
  let body: any
  try {
    body = await req.json()
  } catch {
    return responder({ error: 'Cuerpo no válido' }, 400)
  }
  const db = createClient(URL_BASE, SERVICIO)
  const CLAVE = await claveCorreo().catch(() => '')
  const esWorker = CLAVE.length >= 32 && igual(token, CLAVE)
  const accion = String(body.accion ?? '')

  try {
    // ---------- Prueba: le pide al Worker la corrida de una empresa ----------
    if (accion === 'disparar') {
      if (!(await esServiceRole(token))) return responder({ error: 'No autorizado' }, 401)
      const r = await fetch(`${FLOTA_URL}/api/resumen-semanal`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${CLAVE}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ empresa: body.empresa ?? null, solo_a: body.solo_a ?? null }),
        signal: AbortSignal.timeout(380_000),
      })
      return responder({ status: r.status, respuesta: await r.json().catch(() => null) }, r.ok ? 200 : 502)
    }

    if (accion === 'empresas') {
      if (!esWorker) return responder({ error: 'No autorizado' }, 401)
      const { lunes } = hoyVzla()
      const [{ data: emp, error }, { data: hechas }] = await Promise.all([
        db.from('flota_empresas').select('id, nombre').eq('activa', true).eq('plan', 'pago').eq('resumen_ia', true),
        db.from('flota_resumenes').select('empresa_id').eq('origen', 'semanal').eq('semana', lunes),
      ])
      if (error) throw error
      const ya = new Set((hechas ?? []).map((x) => x.empresa_id))
      return responder({ empresas: (emp ?? []).filter((e) => body.todas || !ya.has(e.id)) })
    }

    if (accion === 'datos') {
      if (!esWorker) return responder({ error: 'No autorizado' }, 401)
      const tablas: string[] = Array.isArray(body.tablas) ? body.tablas.filter((t: unknown) => typeof t === 'string' && /^flota_[a-z_]+$/.test(t)).slice(0, 40) : []
      const { data: e } = await db.from('flota_empresas').select('id, nombre').eq('id', body.empresa).maybeSingle()
      if (!e) return responder({ error: 'Empresa no encontrada' }, 404)
      const filas: Record<string, unknown[]> = {}
      for (const t of tablas) {
        const todo: unknown[] = []
        for (let desde = 0; ; desde += 1000) {
          const { data, error } = await db.from(t).select('*').eq('empresa_id', e.id).order('id').range(desde, desde + 999)
          if (error) throw new Error(`${t}: ${error.message}`)
          todo.push(...(data ?? []))
          if (!data || data.length < 1000) break
        }
        filas[t] = todo
      }
      return responder({ empresa: e, filas })
    }

    if (accion === 'resumir') {
      const empresaId = String(body.empresa ?? '')
      const hechos: Hechos = body.hechos
      if (!hechos || typeof hechos !== 'object' || JSON.stringify(hechos).length > 300_000) return responder({ error: 'Hechos no válidos' }, 400)
      const { data: e } = await db.from('flota_empresas').select('id, nombre, plan, resumen_ia').eq('id', empresaId).maybeSingle()
      if (!e) return responder({ error: 'Empresa no encontrada' }, 404)
      if (e.plan !== 'pago') return responder({ error: 'El resumen con IA es de la versión completa' }, 403)

      let origen: 'semanal' | 'manual' = 'manual'
      let pedidoPor: string | null = null
      let soloA: string | null = null
      if (esWorker) {
        origen = body.solo_a ? 'manual' : 'semanal'
        soloA = body.solo_a ? String(body.solo_a) : null
      } else {
        const usuario = createClient(URL_BASE, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: `Bearer ${token}` } } })
        const { data: u } = await usuario.auth.getUser()
        const { data: puede } = await usuario.rpc('flota_puede_administrar', { p_empresa: empresaId })
        if (!u?.user || !puede) return responder({ error: 'Solo el administrador de la empresa genera el resumen' }, 403)
        pedidoPor = u.user.id
        const desde = new Date(Date.now() - 86_400_000).toISOString()
        const { count } = await db.from('flota_resumenes').select('id', { count: 'exact', head: true }).eq('empresa_id', empresaId).eq('origen', 'manual').gte('created_at', desde)
        if ((count ?? 0) >= MANUALES_POR_DIA) return responder({ error: `Ya se generaron ${MANUALES_POR_DIA} hoy. El próximo sale solo el lunes.` }, 429)
        if (body.enviarme) {
          // El correo real: el de la cuenta puede ser <correo>.flota.invalid (0184)
          const { data: c } = await db.rpc('cuenta_correo', { p_user: u.user.id })
          soloA = typeof c === 'string' && !c.endsWith('.invalid') ? c : null
        }
      }
      const { lunes } = hoyVzla()
      if (origen === 'semanal') {
        const { data: ya } = await db.from('flota_resumenes').select('id').eq('empresa_id', empresaId).eq('origen', 'semanal').eq('semana', lunes).maybeSingle()
        if (ya) return responder({ id: ya.id, repetido: true })
      }

      // Emergencias sin atender: las pone el servidor
      const { data: alertas } = await db.from('flota_alertas').select('tipo, ts, activo_id, flota_activos(codigo)').eq('empresa_id', empresaId).eq('estado', 'abierta').order('ts')
      hechos.emergencias_abiertas = (alertas ?? []).map((x) => ({
        tipo: x.tipo,
        // deno-lint-ignore no-explicit-any
        activo: (x as any).flota_activos?.codigo ?? 'sin vehículo',
        desde: String(x.ts).slice(0, 10),
      }))

      const s = seudonimos(hechos)
      const ia = await pedirResumen(s.hechos)
      const resumen: ResumenIA | null = ia.resumen
        ? { titular: s.volver(ia.resumen.titular), bien: s.volver(ia.resumen.bien), falta_cargar: s.volver(ia.resumen.falta_cargar), prioridades: ia.resumen.prioridades.map((p) => ({ ...p, titulo: s.volver(p.titulo), detalle: s.volver(p.detalle), accion: s.volver(p.accion) })) }
        : null
      if (ia.error) console.warn('resumen IA', empresaId, ia.error)

      const { data: fila, error: errIns } = await db.from('flota_resumenes').insert({
        empresa_id: empresaId, semana: lunes, origen, hechos, resumen, ia_error: ia.error, modelo: MODELO,
        tokens_entrada: ia.entrada, tokens_salida: ia.salida, pedido_por: pedidoPor,
      }).select('id').single()
      if (errIns) {
        if (errIns.code === '23505') return responder({ repetido: true })
        throw errIns
      }

      // Correo: el semanal a los administradores y los extra; el manual solo a quien lo pidió
      let destinos: string[] = []
      if (soloA) destinos = [soloA]
      else if (origen === 'semanal' && e.resumen_ia) {
        const { data: d } = await db.rpc('flota_destinos_resumen', { p_empresa: empresaId })
        destinos = ((d ?? []) as { email: string }[]).map((x) => x.email)
      }
      let enviados = 0
      if (destinos.length) {
        const html = htmlResumen({ empresa: e.nombre, empresaId, hechos, resumen })
        const n = cuantas(hechos)
        const asunto = `${n ? `${n} cosas para atender · ` : ''}Resumen semanal de ${e.nombre}`
        const res = await Promise.all(destinos.map((to) => enviarCorreoFlota({ to, subject: asunto, html })))
        enviados = res.filter((r) => r.ok).length
        for (const r of res) if (!r.ok) console.error('correo resumen', r.error)
        await db.from('flota_resumenes').update({ enviado_a: enviados, enviado_at: new Date().toISOString() }).eq('id', fila.id)
      }
      return responder({ id: fila.id, resumen, ia_error: ia.error, enviados })
    }

    return responder({ error: 'Acción no válida' }, 400)
  } catch (e) {
    console.error('flota-resumen-ia', e)
    return responder({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
