// Cuídalo IA · canal con la B2B del distribuidor (Andrea, 1/ene/2027).
//
// Cuídalo IA tiene su propia base; la B2B vive en la base interna del distribuidor. Lo que
// cruza las dos pasa por aquí y por `canal-cuidalo` de la interna, con una clave propia
// (Vault `canal_b2b` aquí, `canal_cuidalo` allá). Ver separacion/cuidalo/0005_canal_b2b.sql
// y supabase/migrations/0191_canal_cuidalo.sql del repo retail.
//
// Desde la app (con la sesión de la persona; se revisan sus permisos aquí):
//   registrar_muestra, muestras_pendientes, quitar_botella, factura_erp, factura_fluidos_erp.
// Desde la B2B o el reloj de la base (con la clave del canal):
//   proyecto (la B2B exporta una cuenta ganada) y recoger (lo pendiente, cada 5 minutos).
//
// Sin verificación del gateway: valida ella misma la sesión o la clave.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

const URL_BASE = Deno.env.get('SUPABASE_URL')!
const SERVICIO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const INTERNA = 'https://atpciarcbtqbevtgmyaz.supabase.co/functions/v1/canal-cuidalo'

const db = createClient(URL_BASE, SERVICIO)

type Obj = Record<string, unknown>

class ErrorVisible extends Error {
  constructor(mensaje: string, public status = 400) {
    super(mensaje)
  }
}

function responder(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

function igual(a: string, b: string) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

let clave: string | null = null
async function claveCanal(): Promise<string> {
  if (clave) return clave
  const { data, error } = await db.rpc('canal_clave')
  if (error) throw new Error(error.message)
  clave = String(data ?? '')
  return clave
}

async function rpc(nombre: string, args: Obj = {}) {
  const { data, error } = await db.rpc(nombre, args)
  if (error) throw new Error(error.message)
  return data
}

// Pedirle algo a la base interna. Sus mensajes de error se le muestran a la persona.
// deno-lint-ignore no-explicit-any
async function interna(accion: string, cuerpo: Obj = {}): Promise<any> {
  const r = await fetch(INTERNA, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await claveCanal()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion, ...cuerpo }),
    signal: AbortSignal.timeout(45_000),
  })
  const res = await r.json().catch(() => null)
  if (!r.ok || !res || res.error) {
    if (r.status === 500 && res?.error) throw new ErrorVisible(String(res.error))
    throw new ErrorVisible('No se pudo hablar con tu distribuidor. Intenta de nuevo en un rato.', 502)
  }
  return res.datos
}

// ---------------------------------------------------------------- desde la app
async function deLaApp(token: string, accion: string, b: Obj) {
  const usuario = createClient(URL_BASE, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: u } = await usuario.auth.getUser()
  if (!u?.user) throw new ErrorVisible('Tu sesión venció. Entra de nuevo.', 401)
  const yo = u.user.id
  const puede = async (fn: string, empresa: string) => {
    const { data } = await usuario.rpc(fn, { p_empresa: empresa })
    return data === true
  }
  const empresaDe = async (id: string) => {
    const { data } = await db.from('flota_empresas').select('id, b2b_proyecto_id, cliente_erp_id').eq('id', id).maybeSingle()
    return data
  }

  if (accion === 'registrar_muestra') {
    const { data: c } = await db.from('flota_compartimientos').select('*').eq('id', String(b.p_compartimiento ?? '')).maybeSingle()
    if (!c) throw new ErrorVisible('No existe ese compartimiento.')
    if (!(await puede('flota_puede_escribir', c.empresa_id))) {
      throw new ErrorVisible('Tu usuario no puede registrar muestras en esta empresa.', 403)
    }
    const emp = await empresaDe(c.empresa_id)
    if (!emp?.b2b_proyecto_id) {
      throw new ErrorVisible('Esta empresa todavía no está ligada a tu distribuidor para los análisis de aceite. Pídeselo a tu ingeniero.')
    }
    const { data: a } = await db.from('flota_activos').select('*').eq('id', c.activo_id).single()
    const nuestra = await puede('flota_es_sarego_en', c.empresa_id)
    let persona: string | null = null
    if (nuestra) {
      const { data: cta } = await db.from('cuentas_apps').select('persona_id').eq('user_id', yo).eq('app', 'flota').maybeSingle()
      persona = cta?.persona_id ?? null
      if (!persona) {
        const { data: b2b } = await db.from('b2b_usuarios').select('user_id').eq('user_id', yo).maybeSingle()
        persona = b2b?.user_id ?? null
      }
    }
    const r = await interna('registrar_muestra', {
      datos: {
        proyecto_id: emp.b2b_proyecto_id, equipo_id: a.b2b_equipo_id, punto_id: c.b2b_punto_id,
        activo: { codigo: a.codigo, tipo: a.tipo, marca: a.marca, modelo: a.modelo, anio: a.anio, placa: a.placa,
                  horas_actual: a.horas_actual, km_actual: a.km_actual },
        compartimiento: { componente: c.componente, producto: c.producto, producto_codigo: c.producto_codigo, capacidad_l: c.capacidad_l },
        botella: b.p_botella, verificacion: b.p_verificacion, fecha: b.p_fecha ?? null,
        horas_equipo: b.p_horas_equipo ?? null, km_equipo: b.p_km_equipo ?? null,
        horas_aceite: b.p_horas_aceite ?? null, km_aceite: b.p_km_aceite ?? null, notas: b.p_notas ?? null,
        persona, por_cliente: !nuestra, usuario: yo,
      },
    })
    await rpc('canal_ligar_muestra', { p_activo: a.id, p_compartimiento: c.id, r })
    return { muestra_id: r.muestra_id, numero: r.numero, nueva: r.nueva }
  }

  if (accion === 'muestras_pendientes') {
    const empresa = String(b.p_empresa ?? '')
    if (!(await puede('flota_puede_ver', empresa))) return []
    const emp = await empresaDe(empresa)
    if (!emp?.b2b_proyecto_id) return []
    const lista: Obj[] = await interna('muestras_pendientes', { proyecto: emp.b2b_proyecto_id, usuario: yo })
    const [{ data: activos }, { data: comps }] = await Promise.all([
      db.from('flota_activos').select('id, b2b_equipo_id').eq('empresa_id', empresa).not('b2b_equipo_id', 'is', null),
      db.from('flota_compartimientos').select('id, b2b_punto_id').eq('empresa_id', empresa).not('b2b_punto_id', 'is', null),
    ])
    const act = new Map((activos ?? []).map((x) => [x.b2b_equipo_id, x.id]))
    const cmp = new Map((comps ?? []).map((x) => [x.b2b_punto_id, x.id]))
    return lista
      .filter((m) => act.has(m.equipo_id))
      .map((m) => ({
        muestra_id: m.muestra_id, numero: m.numero, activo_id: act.get(m.equipo_id),
        compartimiento_id: cmp.get(m.punto_id) ?? null, componente: m.componente, numero_botella: m.numero_botella,
        fecha_toma: m.fecha_toma, estado: m.estado, mia: m.mia,
      }))
  }

  if (accion === 'quitar_botella') {
    const m = await interna('muestra', { ref: String(b.p_muestra ?? '') })
    if (!m) throw new ErrorVisible('No existe esa muestra.')
    const { data: a } = await db.from('flota_activos').select('empresa_id').eq('b2b_equipo_id', m.equipo_id).limit(1).maybeSingle()
    if (!a || !(await puede('flota_puede_escribir', a.empresa_id))) {
      throw new ErrorVisible('Tu usuario no puede cambiar esta muestra.', 403)
    }
    const emp = await empresaDe(a.empresa_id)
    await interna('quitar_botella', {
      proyecto: emp?.b2b_proyecto_id, muestra: m.id, motivo: b.p_motivo, usuario: yo,
      nuestra: await puede('flota_es_sarego_en', a.empresa_id),
    })
    return null
  }

  if (accion === 'factura_erp' || accion === 'factura_fluidos_erp') {
    const empresa = String(b.p_empresa ?? '')
    if (!(await puede('flota_es_sarego_en', empresa))) {
      throw new ErrorVisible(accion === 'factura_erp'
        ? 'Solo el personal del distribuidor asignado a la empresa importa facturas'
        : 'Solo el personal autorizado importa facturas del distribuidor', 403)
    }
    const emp = await empresaDe(empresa)
    return await interna('factura', {
      tipo: accion === 'factura_erp' ? 'neumaticos' : 'fluidos', cliente_erp: emp?.cliente_erp_id ?? null, numero: b.p_numero,
    })
  }

  throw new ErrorVisible('Acción no válida')
}

// ---------------------------------------------------------------- desde la B2B o el reloj
async function recoger() {
  const hecho = { muestras: 0, cuentas: 0, teams: 0, errores: 0, personal: 0 }
  hecho.personal = await rpc('canal_aplicar_personal', { p: await interna('personal') })
  for (let vuelta = 0; vuelta < 10; vuelta++) {
    const lista: { id: number; tipo: string; ref: string }[] = await interna('pendientes', { limite: 100 })
    if (!lista.length) break
    const errores: Record<string, string> = {}
    for (const x of lista) {
      try {
        if (x.tipo === 'muestra') {
          await rpc('canal_aplicar_muestra', { p_ref: x.ref, m: await interna('muestra', { ref: x.ref }) })
          hecho.muestras++
        } else if (x.tipo === 'proyecto') {
          const cuenta = await interna('proyecto', { ref: x.ref })
          if (cuenta) await rpc('canal_aplicar_proyecto', { p: cuenta, p_por: null })
          hecho.cuentas++
        } else if (x.tipo === 'asignacion') {
          await rpc('canal_aplicar_equipo_cuenta', { p_proyecto: x.ref, p_users: await interna('equipo_cuenta', { ref: x.ref }) })
          hecho.teams++
        }
      } catch (e) {
        errores[String(x.id)] = e instanceof Error ? e.message : String(e)
        hecho.errores++
      }
    }
    await interna('entregado', { ids: lista.map((x) => x.id), errores })
    if (lista.length < 100) break
  }
  // Lo que la B2B sabe de cada empresa ligada (nombre, plan, usuarios; 0177)
  const { data: ligadas } = await db.from('flota_empresas').select('id').not('b2b_proyecto_id', 'is', null)
  const empresas = []
  for (const e of ligadas ?? []) empresas.push(await rpc('canal_empresa_resumen', { p_empresa: e.id }))
  if (empresas.length) await interna('empresas', { empresas })
  return hecho
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return responder({ error: 'Solo POST' }, 405)
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const b = await req.json().catch(() => null) as Obj | null
  if (!b || typeof b.accion !== 'string') return responder({ error: 'Cuerpo no válido' }, 400)
  try {
    if (b.accion === 'proyecto' || b.accion === 'recoger') {
      const k = await claveCanal()
      if (k.length < 32 || !igual(token, k)) return responder({ error: 'No autorizado' }, 401)
      if (b.accion === 'recoger') return responder(await recoger())
      return responder(await rpc('canal_aplicar_proyecto', { p: b.cuenta, p_por: b.por ?? null }))
    }
    return responder({ datos: await deLaApp(token, b.accion, b) })
  } catch (e) {
    if (e instanceof ErrorVisible) return responder({ error: e.message }, e.status)
    console.error('canal-b2b', b.accion, e)
    return responder({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
