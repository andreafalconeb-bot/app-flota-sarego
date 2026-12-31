// Web app del chofer (Andrea, 31/dic/2026): se abre con su enlace personal,
// sin cuenta. Acepta los términos, configura Traccar Client e inicia y
// termina el viaje del vehículo que tiene asignado hoy. Solo se guardan
// posiciones con el viaje abierto: al terminarlo, lo que mande el teléfono
// (por ejemplo, de camino a su casa) se descarta. Ver la migración 0174.
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { mensajeError, num } from '../components/ui'
import { BotonesEmergencia, ModoTablero } from '../components/tablero'

/** Términos del chofer: borrador pendiente de revisión legal (Andrea, 31/dic/2026). */
export const TERMINOS_CHOFER_VERSION = 'borrador-2026-12b'
const TERMINOS_CHOFER = [
  'Mientras tengas un viaje abierto, tu teléfono envía su ubicación a la aplicación de mantenimiento de la flota.',
  'La ubicación solo se guarda entre "Iniciar viaje" y "Terminar viaje". Fuera de un viaje no se guarda nada, aunque Traccar siga encendido.',
  'Se usa para conocer la ubicación de los vehículos, los km recorridos y el costo de operación. No se usa para nada fuera de tu trabajo.',
  'Las posiciones se borran a los 90 días. El resumen de cada viaje (fecha, vehículo, km y horas) se conserva.',
  'Puedes dejar de compartir tu ubicación cuando quieras: terminando el viaje o apagando Traccar. Si tienes dudas, habla con tu empresa.',
]

const CLAVE = 'flota-chofer-token'
export const SERVIDOR_GPS = `${import.meta.env.VITE_SUPABASE_URL ?? ''}/functions/v1/flota-gps`
const SERVIDOR = SERVIDOR_GPS
/** Traccar Client en las tiendas oficiales. */
export const TRACCAR_ANDROID = 'https://play.google.com/store/apps/details?id=org.traccar.client'
export const TRACCAR_IOS = 'https://apps.apple.com/app/id843156974'

/** Al abrir la app instalada (que arranca en /), vuelve al enlace del chofer. */
export function tokenChoferGuardado(): string | null {
  try {
    return localStorage.getItem(CLAVE)
  } catch {
    return null
  }
}

interface Portal {
  conductor: string
  empresa: string
  pago: boolean
  codigo_gps: string
  terminos_version: string | null
  terminos_aceptados_at: string | null
  vehiculos: { id: string; codigo: string; placa: string | null; medidor: string; km_actual: number | null; horas_actual: number | null; turno: string | null }[]
  viaje: null | { id: string; inicio: string; lectura_inicio: number | null; puntos: number; km_gps: number; ultima_posicion_at: string | null; activo: { id: string; codigo: string; medidor: string } }
}

const hace = (iso: string) => {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000)
  return min < 1 ? 'hace menos de 1 minuto' : min < 60 ? `hace ${min} min` : `hace ${Math.floor(min / 60)} h ${min % 60} min`
}
const fmt = (n: number | null | undefined, dec = 0) => (n == null ? '—' : n.toLocaleString('es-VE', { maximumFractionDigits: dec }))

export default function PortalChofer() {
  const { token = '' } = useParams()
  const [p, setP] = useState<Portal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [acepto, setAcepto] = useState(false)
  const [elegido, setElegido] = useState('')
  const [lectura, setLectura] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [resumen, setResumen] = useState<{ km_gps: number; recorrido: number; conduccion?: { calificacion: number; max_kmh: number; min_exceso: number } | null } | null>(null)
  const [verGuia, setVerGuia] = useState(false)

  const cargar = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('flota_chofer_portal', { p_token: token })
    if (e) setError(mensajeError(e))
    else {
      setP(data as Portal)
      setError(null)
      try { localStorage.setItem(CLAVE, token) } catch { /* sin espacio */ }
    }
    setCargando(false)
  }, [token])
  useEffect(() => { void cargar() }, [cargar])
  // Con un viaje abierto, refresca cada minuto para ver si llegan posiciones
  useEffect(() => {
    if (!p?.viaje) return
    const t = setInterval(() => void cargar(), 60000)
    return () => clearInterval(t)
  }, [p?.viaje, cargar])

  const accion = async (fn: () => Promise<{ error: unknown; data?: unknown }>, despues?: (d: unknown) => void) => {
    setEnviando(true)
    setError(null)
    const { error: e, data } = await fn()
    setEnviando(false)
    if (e) return setError(mensajeError(e))
    despues?.(data)
    setLectura('')
    await cargar()
  }

  if (cargando) return <Marco><p>Cargando…</p></Marco>
  if (!p) return <Marco><div className="aviso error">{error ?? 'Enlace no válido.'}</div></Marco>

  const copiar = (t: string) => void navigator.clipboard?.writeText(t)
  const vehiculo = p.vehiculos.find((v) => v.id === elegido)
  const unidadIni = vehiculo?.medidor === 'horas' ? 'Horómetro (horas)' : 'Odómetro (km)'

  return (
    <Marco>
      <div>
        <div className="sec chico">{p.empresa}</div>
        <h1 style={{ margin: '2px 0' }}>Hola, {p.conductor.split(' ')[0]}</h1>
      </div>
      {!p.pago && <div className="aviso alerta">Tu empresa no tiene activo el rastreo (versión completa).</div>}

      {!p.terminos_aceptados_at ? (
        <section className="tarjeta pila">
          <h2>Antes de empezar</h2>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>{TERMINOS_CHOFER.map((t) => <li key={t}>{t}</li>)}</ul>
          <span className="chico sec">Versión {TERMINOS_CHOFER_VERSION} · texto pendiente de revisión legal.</span>
          <label className="check"><input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} /> <span>Leí y acepto</span></label>
          <button className="primario" disabled={!acepto || enviando} onClick={() => void accion(async () => supabase.rpc('flota_chofer_aceptar', { p_token: token, p_version: TERMINOS_CHOFER_VERSION }))}>Aceptar</button>
        </section>
      ) : (
        <>
          {resumen && (
            <div className="aviso" role="status">
              Viaje terminado: <b>{fmt(resumen.recorrido, 1)}</b> por odómetro · <b>{fmt(resumen.km_gps, 1)} km</b> por GPS.
              {resumen.conduccion && resumen.km_gps > 0 && <> Tu conducción: <b>{resumen.conduccion.calificacion}/100</b> (máxima {fmt(resumen.conduccion.max_kmh)} km/h{resumen.conduccion.min_exceso > 0 ? `, ${fmt(resumen.conduccion.min_exceso, 1)} min sobre el límite` : ''}).</>}
              {' '}Ya puedes apagar Traccar.
            </div>
          )}
          {p.viaje ? (
            <section className="tarjeta pila">
              <h2>Viaje en curso · {p.viaje.activo.codigo}</h2>
              <span>Desde {new Date(p.viaje.inicio).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })} · inicio a los {fmt(p.viaje.lectura_inicio)} {p.viaje.activo.medidor === 'horas' ? 'h' : 'km'}</span>
              {p.viaje.ultima_posicion_at ? (
                <span className="chico">GPS: {p.viaje.puntos} posiciones · la última {hace(p.viaje.ultima_posicion_at)}.</span>
              ) : (
                <div className="aviso alerta chico">Todavía no llega tu ubicación. Revisa que Traccar esté encendido ("Estado del servicio") y con tu código.</div>
              )}
              <label className="campo">
                <span>{p.viaje.activo.medidor === 'horas' ? 'Horómetro' : 'Odómetro'} al terminar</span>
                <input className="entrada-grande" inputMode="decimal" value={lectura} onChange={(e) => setLectura(e.target.value)} />
              </label>
              <button className="primario" disabled={enviando || num(lectura) == null}
                onClick={() => void accion(async () => supabase.rpc('flota_chofer_terminar', { p_token: token, p_lectura: num(lectura) }), (d) => setResumen(d as NonNullable<typeof resumen>))}>
                Terminar viaje
              </button>
              <span className="chico sec">Al terminar, lo que mande tu teléfono ya no se guarda.</span>
            </section>
          ) : (
            <section className="tarjeta pila">
              <h2>Iniciar viaje</h2>
              {p.vehiculos.length === 0 ? (
                <span>No tienes vehículo asignado hoy. Pídele a tu empresa que te lo asigne.</span>
              ) : (
                <>
                  <div className="pila" style={{ gap: 6 }}>
                    {p.vehiculos.map((v) => (
                      <label key={v.id} className="check">
                        <input type="radio" name="vehiculo" checked={elegido === v.id} onChange={() => setElegido(v.id)} />
                        <span><b>{v.codigo}</b>{v.placa ? ` · ${v.placa}` : ''}{v.turno ? ` · turno ${v.turno}` : ''}</span>
                      </label>
                    ))}
                  </div>
                  {vehiculo && (
                    <label className="campo">
                      <span>{unidadIni} de ahora</span>
                      <input className="entrada-grande" inputMode="decimal" value={lectura} onChange={(e) => setLectura(e.target.value)}
                        placeholder={`Última: ${fmt(vehiculo.medidor === 'horas' ? vehiculo.horas_actual : vehiculo.km_actual)}`} />
                    </label>
                  )}
                  <button className="primario" disabled={enviando || !vehiculo || num(lectura) == null || !p.pago}
                    onClick={() => void accion(async () => supabase.rpc('flota_chofer_iniciar', { p_token: token, p_activo: elegido, p_lectura: num(lectura) }), () => setResumen(null))}>
                    Iniciar viaje
                  </button>
                  <span className="chico sec">Antes de iniciar, enciende Traccar Client.</span>
                </>
              )}
            </section>
          )}
          {p.pago && <BotonesEmergencia token={token} />}
          {p.pago && <ModoTablero token={token} viajeAbierto={!!p.viaje} />}
          <section className="tarjeta pila">
            <button onClick={() => setVerGuia(!verGuia)}>{verGuia ? 'Ocultar' : 'Cómo configurar Traccar Client'}</button>
            {verGuia && (
              <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8 }}>
                <li>
                  Instala <b>Traccar Client</b> (es gratis):{' '}
                  <a className="boton chico" href={TRACCAR_ANDROID} target="_blank" rel="noreferrer">Android (Google Play)</a>{' '}
                  <a className="boton chico" href={TRACCAR_IOS} target="_blank" rel="noreferrer">iPhone (App Store)</a>
                </li>
                <li>En <b>Identificador del dispositivo</b> pon tu código: <b className="mono">{p.codigo_gps}</b> <button className="chico" onClick={() => copiar(p.codigo_gps)}>Copiar</button></li>
                <li>En <b>URL del servidor</b> pon: <span className="mono chico" style={{ wordBreak: 'break-all' }}>{SERVIDOR}</span> <button className="chico" onClick={() => copiar(SERVIDOR)}>Copiar</button></li>
                <li>En <b>Cambiar ajustes</b>: precisión <b>alta</b> e intervalo de <b>30 segundos</b>. Dale permiso de ubicación <b>"Permitir siempre"</b> y quítale el ahorro de batería.</li>
                <li>Enciende <b>Seguimiento continuo</b> y toca <b>Enviar ubicación</b> para probar: aquí arriba debe salir "la última hace menos de 1 minuto" mientras tengas un viaje abierto. Durante el viaje, deja el teléfono cargando.</li>
                <li>En Traccar, el botón rojo <b>Enviar SOS</b> avisa a tu empresa aunque esta página esté cerrada.</li>
                <li>Activa también la <b>detección de accidentes</b> de tu teléfono, que funciona siempre y llama sola a emergencias: en iPhone (14 o más nuevo), Ajustes → Emergencia SOS → "Llamar tras un accidente grave"; en Android, en la app Seguridad personal o Emergencias, si tu teléfono la tiene.</li>
              </ol>
            )}
          </section>
        </>
      )}
      {error && <div className="aviso error" role="alert">{error}</div>}
      <span className="chico sec" style={{ textAlign: 'center' }}>Agrega esta página a tu pantalla de inicio para tenerla a mano.</span>
    </Marco>
  )
}

function Marco({ children }: { children: React.ReactNode }) {
  return <main style={{ maxWidth: 520, margin: '0 auto', padding: 16 }} className="pila">{children}</main>
}
