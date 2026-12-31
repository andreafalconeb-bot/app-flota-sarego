// Mudanza de flota.distribuidorasarego.com a cuidaloia.app (Andrea, 31/dic/2026).
// La copia local, la cola de cambios sin subir y el enlace del chofer viven en el
// navegador y son de cada dominio: en el viejo primero se sube lo pendiente y
// después se pasa al nuevo. Nada se pierde: si no se puede subir (sin internet o
// sin sesión), se queda en el viejo hasta que se pueda.
import { cola, empresasGuardadas, subirCola } from './datos'
import { enviarTablero } from './tableroCola'
import { DOMINIO_VIEJO, PANEL } from './marca'

export const enDominioViejo = () => location.hostname === DOMINIO_VIEJO

export async function pendientesLocales(): Promise<number> {
  let n = 0
  for (const e of await empresasGuardadas()) n += (await cola(e)).length
  return n
}

/** Intenta subir lo pendiente de todas las empresas; devuelve lo que queda. */
export async function subirTodo(): Promise<number> {
  for (const e of await empresasGuardadas()) {
    try { await subirCola(e) } catch { /* sin red o sin sesión: se queda */ }
  }
  return pendientesLocales()
}

const conLimite = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<void>((r) => setTimeout(r, ms))])

/** Adónde va en el nuevo dominio (con el enlace del chofer si lo tenía guardado). */
export function destinoNuevo(): string {
  let ruta = location.pathname + location.search
  try {
    const token = localStorage.getItem('flota-chofer-token')
    if ((ruta === '/' || ruta === '') && token) ruta = `/chofer/${token}`
    if (ruta.startsWith('/chofer/') && localStorage.getItem('flota-chofer-traccar')) ruta += (ruta.includes('?') ? '&' : '?') + 'traccar=1'
  } catch { /* sin memoria */ }
  return PANEL + ruta
}

/** El chofer: manda lo que el tablero tenga guardado y pasa. */
export async function mudarChofer(token: string | null) {
  if (token) await conLimite(enviarTablero(token).catch(() => undefined), 8000)
}
