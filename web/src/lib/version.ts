// Versión de la app y actualización (Andrea, 31/dic/2026).
// - La versión es la fecha y hora de publicación (hora de Venezuela) + el commit.
// - Revisa si hay versión nueva al abrir, cada hora y al volver a la app (como mucho
//   cada 5 min): en el iPhone una app de inicio que no se cierra nunca vuelve a abrir.
// - Al abrir se pone la nueva en seguida. Si aparece con la app en uso, se ofrece
//   "Actualizar" y se pone sola al salir de la app, para no borrar lo que se escribe.
// - Con el tablero del chofer encendido no se recarga nunca: espera a que se apague.
import { registerSW } from 'virtual:pwa-register'

export const VERSION = __VERSION__

type Oyente = () => void
const oyentes = new Set<Oyente>()
let pendiente = false
let tablero = false
let aplicar: ((recargar?: boolean) => Promise<void>) | null = null
let registro: ServiceWorkerRegistration | null = null
const arranque = Date.now()

function avisar() { for (const o of oyentes) o() }

export function hayVersionNueva() { return pendiente }
export function alCambiarVersion(o: Oyente) { oyentes.add(o); return () => { oyentes.delete(o) } }

/** Pone la versión nueva (recarga la página), salvo con el tablero encendido. */
export function actualizarAhora() {
  if (!pendiente || tablero) return
  // Si la nueva ya está activa (la página no estaba controlada), basta con recargar
  if (registro?.waiting && aplicar) void aplicar(true)
  else window.location.reload()
}

/** El tablero avisa cuando se enciende o se apaga. */
export function marcarTablero(activo: boolean) {
  tablero = activo
  if (!activo && pendiente && document.visibilityState === 'hidden') actualizarAhora()
}

export function instalarActualizacion() {
  aplicar = registerSW({
    immediate: true,
    onNeedRefresh() {
      pendiente = true
      avisar()
      // Recién abierta: nadie está escribiendo todavía
      if (Date.now() - arranque < 15000) actualizarAhora()
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return
      registro = reg
      let ultima = Date.now()
      const revisar = () => {
        if (!navigator.onLine || Date.now() - ultima < 5 * 60000) return
        ultima = Date.now()
        void reg.update().catch(() => {})
      }
      setInterval(() => { ultima = 0; revisar() }, 60 * 60000)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') revisar()
        // Al salir de la app, si hay versión nueva, se pone sin que se note
        else if (pendiente) actualizarAhora()
      })
    },
  })
}
