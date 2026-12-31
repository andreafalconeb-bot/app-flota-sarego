// Lo que el modo tablero detecta en el teléfono (0187): segundos con el tablero
// encendido y maniobras bruscas. Se guarda en el teléfono y se manda cada minuto con
// flota_chofer_tablero; sin señal, queda guardado y sale después (también si el viaje
// ya terminó). La base no duplica un evento repetido.
import { supabase } from './supabase'
import type { EventoConduccion } from './calculos'

const CLAVE = 'flota-tablero-cola'

interface Pendiente { seg: number; eventos: EventoConduccion[] }
type Cola = Record<string, Pendiente>

function leer(): Cola {
  try { return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Cola } catch { return {} }
}
function escribir(c: Cola) {
  try { localStorage.setItem(CLAVE, JSON.stringify(c)) } catch { /* sin espacio */ }
}

export function anotarSegundos(viaje: string, seg: number) {
  const c = leer()
  const p = c[viaje] ?? { seg: 0, eventos: [] }
  p.seg += seg
  c[viaje] = p
  escribir(c)
}

export function anotarEvento(viaje: string, e: EventoConduccion) {
  const c = leer()
  const p = c[viaje] ?? { seg: 0, eventos: [] }
  p.eventos.push(e)
  c[viaje] = p
  escribir(c)
}

let enviando = false
/** Manda todo lo pendiente (de este viaje o de viajes anteriores). */
export async function enviarTablero(token: string): Promise<void> {
  if (enviando || !navigator.onLine) return
  enviando = true
  try {
    for (const [viaje, p] of Object.entries(leer())) {
      const seg = Math.round(p.seg)
      if (seg <= 0 && !p.eventos.length) continue
      const eventos = p.eventos.slice(0, 200)
      const { error } = await supabase.rpc('flota_chofer_tablero', { p_token: token, p_viaje: viaje, p_segundos: seg, p_eventos: eventos })
      const c = leer()
      const ahora = c[viaje]
      if (!ahora) continue
      if (error) {
        // Un viaje que ya no existe o no es suyo no se reintenta para siempre
        if (/no es tuyo|no válido/i.test(error.message)) delete c[viaje]
        escribir(c)
        continue
      }
      ahora.seg = Math.max(0, ahora.seg - seg)
      ahora.eventos = ahora.eventos.slice(eventos.length)
      if (ahora.seg < 1 && !ahora.eventos.length) delete c[viaje]
      escribir(c)
    }
  } finally {
    enviando = false
  }
}
