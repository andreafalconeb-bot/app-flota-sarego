import { createClient } from '@supabase/supabase-js'
import { RANURA } from './ranura'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configFaltante = !url || !anonKey

// Misma base que la app retail y la B2B (tablas flota_*)
export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'anon', {
  // Una pestaña de "Otra cuenta" guarda su sesión aparte (lib/ranura.ts)
  auth: { persistSession: true, autoRefreshToken: true, ...(RANURA ? { storageKey: `sb-cuidalo-auth~${RANURA}` } : {}) },
  global: { fetch: fetchConTope },
})

/**
 * Con señal mala (patio, taller) el teléfono cree que hay internet pero la
 * nube no responde: sin tope, la app se quedaba en "Cargando…" (Andrea,
 * 2/ene/2027: la tablet de campo tiene que funcionar sin internet). Las
 * consultas y la sesión se cortan a los 25 s y la app sigue con la copia
 * local; los archivos (PDF) no tienen tope.
 */
export const TOPE_RED_MS = 25_000
function fetchConTope(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const ruta = String(entrada instanceof Request ? entrada.url : entrada)
  if (!/\/(rest|auth)\/v1\//.test(ruta) || typeof AbortSignal.timeout !== 'function') return fetch(entrada, init)
  const tope = AbortSignal.timeout(TOPE_RED_MS)
  const signal = init?.signal && 'any' in AbortSignal ? (AbortSignal as unknown as { any: (s: AbortSignal[]) => AbortSignal }).any([init.signal, tope]) : (init?.signal ?? tope)
  return fetch(entrada, { ...init, signal })
}

/** Espera una promesa como mucho `ms`; si no llega, falla (para seguir con la copia local). */
export function conTope<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((ok, mal) => {
    const t = setTimeout(() => mal(new Error('La nube no respondió a tiempo.')), ms)
    Promise.resolve(p).then((v) => { clearTimeout(t); ok(v) }, (e) => { clearTimeout(t); mal(e) })
  })
}

/** Lanza el error de Supabase con un mensaje legible. */
export function ok<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data
}
