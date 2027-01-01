// Canal con la B2B del distribuidor (Andrea, 1/ene/2027). Lo que antes eran rpc que leían
// tablas de la B2B o del ERP ahora pasa por la Edge Function `canal-b2b` de la base de
// Cuídalo IA, que revisa los permisos y se lo pide a la base interna del distribuidor.
import { supabase } from './supabase'

export async function canalB2b<T = unknown>(accion: string, cuerpo: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke('canal-b2b', { body: { accion, ...cuerpo } })
  if (error) {
    let m = error.message
    try { m = (await (error as { context?: Response }).context?.json())?.error ?? m } catch { /* sin cuerpo */ }
    throw new Error(m)
  }
  if (data?.error) throw new Error(String(data.error))
  return data?.datos as T
}
