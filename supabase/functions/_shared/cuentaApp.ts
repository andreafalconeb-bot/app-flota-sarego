import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

/** Cada app administra solo sus cuentas (0184): desde la retail o la B2B
 * nadie entra como una cuenta de otra app ni compartida, ni le cambia la
 * clave o el correo, ni la borra. Si no se puede comprobar, no se toca. */
export async function cuentaAjena(admin: SupabaseClient, userId: string, app: 'retail' | 'b2b'): Promise<boolean> {
  const { data, error } = await admin.rpc('cuenta_solo_de', { p_user: userId, p_app: app })
  return Boolean(error) || data !== true
}

export const MENSAJE_AJENA =
  'Esa cuenta no se administra desde esta app: solo su dueño puede usarla o cambiarla. Si olvidó la contraseña, la recupera por correo desde la pantalla de entrada.'

/** Crea la cuenta de una persona en una app (0184). Si su correo ya lo usa
 * en otra, la nueva entra con un correo interno y la persona escribe el
 * suyo igual; las claves son independientes. */
export async function crearCuentaApp(
  admin: SupabaseClient,
  p: { app: 'retail' | 'b2b' | 'flota'; correo: string; clave: string; nombre: string; role: string; persona?: string | null },
): Promise<{ id: string; error?: undefined } | { id?: undefined; error: string }> {
  const { data: email, error: errorCorreo } = await admin.rpc('cuenta_correo_libre', { p_app: p.app, p_correo: p.correo })
  if (errorCorreo) return { error: errorCorreo.message }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: p.clave,
    email_confirm: true,
    user_metadata: { nombre_completo: p.nombre, role: p.role },
  })
  if (error || !data.user) return { error: error?.message ?? 'No se pudo crear la cuenta.' }
  const { error: errorApp } = await admin.rpc('cuenta_registrar', {
    p_user: data.user.id, p_app: p.app, p_correo: p.correo, p_persona: p.persona ?? null,
  })
  if (errorApp) {
    // Sin app no sirve: no se deja a medias
    await admin.auth.admin.deleteUser(data.user.id)
    return { error: errorApp.message }
  }
  return { id: data.user.id }
}

export async function buscarCuentaApp(admin: SupabaseClient, app: 'retail' | 'b2b' | 'flota', correo: string) {
  const { data, error } = await admin.rpc('cuenta_buscar', { p_app: app, p_correo: correo })
  if (error) throw new Error(error.message)
  return (data?.[0] ?? null) as { id: string; email: string; nombre: string | null; activo: boolean } | null
}
