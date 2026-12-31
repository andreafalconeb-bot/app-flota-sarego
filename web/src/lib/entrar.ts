import { createClient } from '@supabase/supabase-js'
import { supabase } from './supabase'

/**
 * Cada app tiene sus propias cuentas y claves (migración 0183 del repo
 * retail). Si el correo de la persona ya lo usa su cuenta de otra app, la de
 * esta entra con un correo interno (`<correo>.flota.invalid`): se prueban los
 * dos y se acepta solo la cuenta de esta app. Se comprueba con un cliente
 * aparte para que una cuenta ajena no llegue a abrir sesión aquí.
 * Devuelve el mensaje de error, o null si entró.
 */
export async function entrar(correo: string, clave: string): Promise<string | null> {
  const mio = correo.trim().toLowerCase()
  let ajena = false
  for (const email of [mio, `${mio}.flota.invalid`]) {
    const prueba = createClient(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_ANON_KEY as string, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'entrada' },
    })
    const { data, error } = await prueba.auth.signInWithPassword({ email, password: clave })
    if (error) {
      if (error.code === 'invalid_credentials' || error.message === 'Invalid login credentials') continue
      return error.message === 'Failed to fetch' ? 'No hay conexión. Revisa tu internet e inténtalo otra vez.' : error.message
    }
    const { data: esDeAqui, error: errorApp } = await prueba.rpc('cuenta_de_app', { p_app: 'flota' })
    if (errorApp) return 'No se pudo comprobar tu cuenta. Inténtalo otra vez.'
    if (!esDeAqui) {
      ajena = true
      await prueba.auth.signOut({ scope: 'local' })
      continue
    }
    const { access_token, refresh_token } = data.session
    const { error: errorSesion } = await supabase.auth.setSession({ access_token, refresh_token })
    return errorSesion ? errorSesion.message : null
  }
  return ajena
    ? 'Esa contraseña es de tu cuenta en otra app. Cada app tiene la suya: si no la recuerdas, toca "¿Olvidaste tu contraseña?".'
    : 'Correo o contraseña incorrectos.'
}

/** Una sesión que quedó abierta con la cuenta de otra app. Sin internet o si
 * falla la consulta responde false: no saca a nadie por no poder preguntar. */
export async function esCuentaAjena(): Promise<boolean> {
  const { data, error } = await supabase.rpc('cuenta_de_app', { p_app: 'flota' })
  return !error && data === false
}
