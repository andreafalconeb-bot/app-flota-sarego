// Clave para mandar correos por el Worker de Cuídalo IA (Andrea, 1/ene/2027).
// En la base propia de Cuídalo IA la clave se guarda en el Vault (nadie la ve: la crea
// la tarea "Separación - clave de correo" del repo retail). Si hay secreto CORREO_CLAVE,
// manda ese.
import { createClient } from 'npm:@supabase/supabase-js@2'

let guardada: string | null = null
export async function claveCorreo(): Promise<string> {
  const env = Deno.env.get('CORREO_CLAVE') ?? ''
  if (env.length >= 32) return env
  if (guardada) return guardada
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data, error } = await db.rpc('flota_clave_correo')
  if (error) throw new Error(error.message)
  guardada = String(data ?? '')
  return guardada
}
