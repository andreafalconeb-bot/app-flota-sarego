// Cuídalo IA (cuidaloia.com, repo app-flota-sarego):
// invita a un usuario de una empresa cliente. La llama un ingeniero de
// SAREGO o el admin de la empresa (flota_puede_administrar, migración
// 0128).
//  * Si el correo no tiene cuenta, la crea con rol cliente_externo
//    (no ve nada de la app retail ni de la B2B, ver 0126) y una
//    contraseña provisional que debe cambiar al entrar.
//  * Si ya tiene cuenta de cliente, solo lo suma a la empresa.
//  * Una cuenta del personal de SAREGO no se agrega como cliente: ya ve
//    todas las empresas.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { buscarCuentaApp, crearCuentaApp } from '../_shared/cuentaApp.ts'
import { enviarCorreoFlota, FLOTA_NOMBRE, FLOTA_URL } from '../_shared/flotaMarca.ts'

const ROLES = ['admin', 'operador', 'campo', 'consulta'] as const

function responder(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function escapar(texto: string) {
  return texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function claveProvisional() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => letras[b % letras.length]).join('')
}

function plantilla(p: { nombre: string; empresa: string; email: string; clave: string | null }) {
  const datos = p.clave
    ? `<table cellpadding="6" cellspacing="0" style="border-collapse:collapse">
         <tr><td><strong>Usuario</strong></td><td>${escapar(p.email)}</td></tr>
         <tr><td><strong>Contraseña provisional</strong></td><td><code>${escapar(p.clave)}</code></td></tr>
       </table>
       <p style="color:#666;font-size:13px">Al entrar, la app te pedirá que la cambies por una tuya.</p>`
    : `<p>Entra con tu correo (${escapar(p.email)}) y la contraseña que ya usas.</p>`
  return `
    <h2>Hola, ${escapar(p.nombre)}</h2>
    <p>Te dieron acceso a <strong>${FLOTA_NOMBRE}</strong> para la empresa <strong>${escapar(p.empresa)}</strong>:
    el registro del mantenimiento de la flota (lecturas, cambios de aceite, combustible y aditivos, neumáticos y costos).</p>
    ${datos}
    <p style="margin-top:24px">
      <a href="${FLOTA_URL}/login" style="background:#123a4a;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">Entrar a ${FLOTA_NOMBRE}</a>
    </p>
    <p style="color:#666;font-size:13px">Antes de empezar verás los términos de uso. Los datos son de tu empresa: tu distribuidor no los ve, salvo el ingeniero que tu empresa autorice.</p>
  `
}

/** Cuenta de EnMarcha del ingeniero autorizado, ligada a su cuenta de la
 * B2B (0184). La clave es al azar y nadie la ve: él crea la suya con
 * "¿Olvidaste tu contraseña?". Si ya tenía una cuenta de EnMarcha con ese
 * correo, también se le cambia: la pudo haber creado otra persona. */
async function cuentaDeIngeniero(comoUsuario: SupabaseClient, url: string, empresaId: string, ingenieroId: string) {
  const { data: rol } = await comoUsuario.rpc('flota_rol_en', { p_empresa: empresaId })
  if (rol !== 'admin') return responder({ error: 'Solo el administrador de la empresa puede autorizar a un ingeniero.' }, 403)
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: vigente } = await admin.from('flota_autorizaciones').select('id')
    .eq('empresa_id', empresaId).eq('user_id', ingenieroId).is('revocado_at', null).maybeSingle()
  if (!vigente) return responder({ error: 'Ese ingeniero no tiene una autorización vigente.' }, 409)
  const { data: ligada } = await admin.from('cuentas_apps').select('user_id').eq('app', 'flota').eq('persona_id', ingenieroId).maybeSingle()
  if (ligada) return responder({ ok: true, cuentaNueva: false })
  // El personal del distribuidor es una copia de la B2B (Andrea, 1/ene/2027: cada app en su base)
  const { data: persona } = await admin.from('b2b_usuarios').select('correo, nombre').eq('user_id', ingenieroId).maybeSingle()
  if (!persona?.correo) return responder({ error: 'Ese ingeniero no tiene cuenta.' }, 404)
  const b2b = { correo: String(persona.correo) }
  const nombre = String(persona.nombre ?? '')
  const clave = claveProvisional() + claveProvisional()
  const existente = await buscarCuentaApp(admin, 'flota', b2b.correo)
  if (existente) {
    const { error } = await admin.auth.admin.updateUserById(existente.id, { password: clave })
    if (error) return responder({ error: error.message }, 500)
    const { error: errorLiga } = await admin.rpc('cuenta_registrar', { p_user: existente.id, p_app: 'flota', p_correo: b2b.correo, p_persona: ingenieroId })
    if (errorLiga) return responder({ error: errorLiga.message }, 500)
  } else {
    const creada = await crearCuentaApp(admin, { app: 'flota', correo: b2b.correo, clave, nombre, role: 'cliente_externo', persona: ingenieroId })
    if (creada.error !== undefined) return responder({ error: creada.error }, 400)
  }
  const { data: empresa } = await admin.from('flota_empresas').select('nombre').eq('id', empresaId).single()
  const envio = await enviarCorreoFlota({
    to: b2b.correo,
    subject: `Tu cuenta de ${FLOTA_NOMBRE}`,
    html: `<h2>Hola, ${escapar(nombre)}</h2>
      <p><strong>${escapar(empresa?.nombre ?? '')}</strong> te autorizó a ver su empresa en <strong>${FLOTA_NOMBRE}</strong>.</p>
      <p>Tu cuenta de ${FLOTA_NOMBRE} es aparte y tiene su propia contraseña. Para crearla, abre
      <a href="${FLOTA_URL}/?recuperar=1">${FLOTA_NOMBRE}</a>, toca <strong>¿Olvidaste tu contraseña?</strong> y escribe este mismo correo.</p>`,
  })
  return responder({ ok: true, cuentaNueva: true, emailEnviado: envio.ok })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return responder({ error: 'method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return responder({ error: 'Falta la sesión.' }, 401)
  const url = Deno.env.get('SUPABASE_URL')!
  const comoUsuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const {
    data: { user },
  } = await comoUsuario.auth.getUser()
  if (!user) return responder({ error: 'Sesión no válida.' }, 401)

  const cuerpo = await req.json().catch(() => ({}))
  const empresaId = String(cuerpo.empresaId ?? '')
  const email = String(cuerpo.email ?? '').trim().toLowerCase()
  // El ingeniero que el cliente acaba de autorizar necesita su cuenta de EnMarcha
  if (cuerpo.ingenieroId) return await cuentaDeIngeniero(comoUsuario, url, empresaId, String(cuerpo.ingenieroId))
  const nombre = String(cuerpo.nombre ?? '').trim()
  const rol = ROLES.includes(cuerpo.rol) ? cuerpo.rol : 'operador'
  if (!empresaId || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !nombre) {
    return responder({ error: 'Faltan la empresa, el nombre o un correo válido.' }, 400)
  }

  // El permiso se revisa con la sesión de quien invita
  const { data: puede, error: errorPermiso } = await comoUsuario.rpc('flota_puede_administrar', { p_empresa: empresaId })
  if (errorPermiso || !puede) {
    return responder({ error: 'Solo el administrador de la empresa puede invitar usuarios.' }, 403)
  }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: empresa } = await admin.from('flota_empresas').select('id, nombre, activa').eq('id', empresaId).single()
  if (!empresa?.activa) return responder({ error: 'La empresa no existe o está desactivada.' }, 404)

  const cuenta = await buscarCuentaApp(admin, 'flota', email)

  let userId: string
  let clave: string | null = null
  if (cuenta) {
    userId = cuenta.id
  } else {
    clave = claveProvisional()
    const creada = await crearCuentaApp(admin, { app: 'flota', correo: email, clave, nombre, role: 'cliente_externo' })
    if (creada.error !== undefined) return responder({ error: creada.error }, 400)
    userId = creada.id
    const { error: errorPerfil } = await admin
      .from('profiles')
      .update({ role: 'cliente_externo', debe_cambiar_password: true })
      .eq('id', userId)
    if (errorPerfil) return responder({ error: errorPerfil.message }, 500)
  }

  const { error: errorMiembro } = await admin
    .from('flota_usuarios')
    .upsert({ empresa_id: empresaId, user_id: userId, rol, activo: true, invitado_por: user.id }, { onConflict: 'empresa_id,user_id' })
  if (errorMiembro) return responder({ error: errorMiembro.message }, 500)

  const envio = await enviarCorreoFlota({
    to: email,
    subject: `Tu acceso a ${FLOTA_NOMBRE} — ${empresa.nombre}`,
    html: plantilla({ nombre, empresa: empresa.nombre, email, clave }),
  })

  return responder({
    ok: true,
    cuentaNueva: clave !== null,
    // Si el correo no salió, quien invita puede pasarle la clave a mano
    claveProvisional: envio.ok ? null : clave,
    emailEnviado: envio.ok,
    emailError: envio.ok ? null : envio.error,
  })
})
