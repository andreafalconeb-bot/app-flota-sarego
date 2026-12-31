// Web app del chofer (Andrea, 31/dic/2026): se abre con su enlace personal,
// sin cuenta. Acepta los términos, configura Traccar Client e inicia y
// termina el viaje del vehículo que tiene asignado hoy. Solo se guardan
// posiciones con el viaje abierto: al terminarlo, lo que mande el teléfono
// (por ejemplo, de camino a su casa) se descarta. Ver la migración 0174.
import { lecturasQuePide, vocabulario, vocabularioDe } from '../lib/kmPorHora'
import { Version } from '../components/version'
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { mensajeError, num } from '../components/ui'
import { BotonesEmergencia, ModoTablero } from '../components/tablero'
import { nivelAvisoTraccar, seMueve, traccarApagado, type FixGps } from '../lib/calculos'
import { enviarTablero } from '../lib/tableroCola'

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

// Enlaces propios de Traccar Client (org.traccar.client://, iPhone y Android;
// main.dart y configuration_service.dart del repo traccar/traccar-client):
// "setup?url=…&id=…" lo configura (pide confirmar) y "action/start|stop" lo
// enciende o apaga. Cualquier otra acción solo abre la app.
export const traccarConfigurar = (codigo: string) =>
  `org.traccar.client://setup?${new URLSearchParams({ url: SERVIDOR_GPS, id: codigo, accuracy: 'high', interval: '300', distance: '50', angle: '30', heartbeat: '300', buffer: 'true' })}`
export const TRACCAR_ENCENDER = 'org.traccar.client://action/start'
export const TRACCAR_APAGAR = 'org.traccar.client://action/stop'
export const TRACCAR_ABRIR = 'org.traccar.client://action/abrir'
/** La regla para el chofer (Andrea, 31/dic/2026). */
export const REGLA_TRACCAR = 'Traccar nunca se cierra durante el viaje: solo se sale de ella.'
const CLAVE_TRACCAR = 'flota-chofer-traccar'
/** Abre Traccar solo si el chofer ya lo configuró desde aquí (sabemos que está instalado). */
const lanzarTraccar = (enlace: string) => {
  try { if (localStorage.getItem(CLAVE_TRACCAR)) location.href = enlace } catch { /* sin memoria */ }
}

/**
 * "Agregar a inicio" (Andrea, 31/dic/2026): el iPhone usaba la dirección de
 * arranque de la app (/) y perdía el enlace del chofer, y la app instalada no
 * comparte memoria con Safari. En esta página el manifiesto se cambia por uno
 * que arranca en el enlace del chofer, así la app instalada abre directo.
 */
export function manifiestoDelChofer(href: string) {
  const origen = new URL(href).origin
  let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'manifest'
    document.head.appendChild(link)
  }
  // Manifiesto servido por el Worker (worker/index.ts): data: no lo aceptan todos los navegadores
  const token = new URL(href).pathname.split('/').pop() ?? ''
  link.href = `${origen}/operador-manifest/${token}`
  // Safari usa estas etiquetas para la app de inicio
  for (const [n, v] of [['apple-mobile-web-app-capable', 'yes'], ['apple-mobile-web-app-title', 'Cuídalo IA'], ['mobile-web-app-capable', 'yes']]) {
    let meta = document.querySelector<HTMLMetaElement>(`meta[name="${n}"]`)
    if (!meta) { meta = document.createElement('meta'); meta.name = n; document.head.appendChild(meta) }
    meta.content = v
  }
}

/** Si la lectura no coincide con la última del equipo, el texto para confirmar (null si coincide). */
export function descuadre(ultima: number, diferencia: number, medidor: string, unidad: string, codigo: string): string | null {
  if (!(ultima > 0) || Math.abs(diferencia) < (unidad === 'h' ? 0.1 : 1)) return null
  const mucho = diferencia > (unidad === 'h' ? 24 : 300)
  return `El ${medidor} debe coincidir con el último registrado de ${codigo}: ${fmt(ultima, 1)} ${unidad}. Pusiste ${fmt(ultima + diferencia, 1)} (${diferencia > 0 ? '+' : ''}${fmt(diferencia, 1)} ${unidad}).\n\n${mucho ? 'Es mucha diferencia: revisa que esté bien escrito.' : 'Si alguien lo usó sin registrar, queda anotado y tu empresa lo verá.'} ¿Está bien escrito?`
}

/** Token del chofer dentro de un enlace pegado (o el token solo). */
export function tokenDeEnlace(texto: string): string | null {
  const m = texto.match(/\/(?:operador|chofer)\/([a-f0-9]{32,})/i) ?? texto.trim().match(/^([a-f0-9]{32,})$/i)
  return m ? m[1] : null
}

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
  viaje: null | { id: string; inicio: string; lectura_inicio: number | null; horas_inicio?: number | null; puntos: number; km_gps: number; ultima_posicion_at: string | null; activo: { id: string; codigo: string; medidor: string } }
}

/**
 * Solo mientras se sospecha que Traccar está apagado, mira el GPS del teléfono y
 * devuelve desde cuándo se mueve sin parar (null si está quieto o no hay GPS). En
 * iPhone Traccar se pausa con el vehículo parado: parado no se acusa al chofer, y
 * sin GPS en el teléfono tampoco (no hay cómo saber).
 */
function useMovimiento(activo: boolean): number | null {
  const [desde, setDesde] = useState<number | null>(null)
  useEffect(() => {
    setDesde(null)
    if (!activo || !navigator.geolocation) return
    let ref: FixGps | null = null
    let ultimoMov = 0
    const id = navigator.geolocation.watchPosition((p) => {
      const ahora = Date.now()
      const fix: FixGps = { lat: p.coords.latitude, lng: p.coords.longitude, precision_m: p.coords.accuracy, velocidad_kmh: p.coords.speed != null && p.coords.speed >= 0 ? p.coords.speed * 3.6 : null }
      if (!ref) { ref = fix; return }
      if (seMueve(ref, fix)) {
        ultimoMov = ahora
        ref = fix
        setDesde((d) => d ?? ahora)
      } else if (ahora - ultimoMov > 2 * 60_000) {
        // Dos minutos quieto (semáforo largo, cola): se vuelve a contar desde cero
        setDesde(null)
      }
    }, () => setDesde(null), { enableHighAccuracy: true, maximumAge: 5000 })
    return () => navigator.geolocation.clearWatch(id)
  }, [activo])
  return desde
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
  // Horómetro de un equipo con los dos medidores (0190)
  const [horometro, setHorometro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [resumen, setResumen] = useState<{ km_gps: number; recorrido: number; horas?: number | null; medidor?: string; conduccion?: { calificacion: number; max_kmh: number; min_exceso: number } | null } | null>(null)
  const [verGuia, setVerGuia] = useState(false)
  const [consultado, setConsultado] = useState<Date | null>(null)
  const [ahora, setAhora] = useState(() => new Date())
  const [posponerHasta, setPosponerHasta] = useState(0)

  const cargar = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('flota_chofer_portal', { p_token: token })
    if (e) setError(mensajeError(e))
    else {
      setP(data as Portal)
      setConsultado(new Date())
      setError(null)
      try { localStorage.setItem(CLAVE, token) } catch { /* sin espacio */ }
    }
    setCargando(false)
  }, [token])
  useEffect(() => { void cargar() }, [cargar])
  // Lo que el tablero guardó sin señal (también de viajes anteriores) sale al abrir
  useEffect(() => { void enviarTablero(token).catch(() => {}) }, [token])
  useEffect(() => { manifiestoDelChofer(`${location.origin}/operador/${token}`) }, [token])
  // ¿Traccar está apagado? Solo se sabe por las posiciones que llegan a la base
  const apagado = traccarApagado(p?.viaje ?? null, consultado, ahora)
  // Parado, Traccar del iPhone se pausa solo: el aviso sale cuando el teléfono se mueve
  const moviendoDesde = useMovimiento(!!apagado)
  const nivel = nivelAvisoTraccar(apagado, p?.viaje?.ultima_posicion_at ?? null, moviendoDesde, ahora.getTime())
  const bloquear = nivel === 'fuerte' && ahora.getTime() > posponerHasta
  // Con un viaje abierto, refresca cada minuto (cada 20 s si Traccar está apagado)
  useEffect(() => {
    if (!p?.viaje) return
    const t = setInterval(() => void cargar(), apagado ? 20000 : 60000)
    const reloj = setInterval(() => setAhora(new Date()), 15000)
    // Al volver de Traccar u otra app, revisa enseguida
    const alVolver = () => { if (document.visibilityState === 'visible') { setAhora(new Date()); void cargar() } }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(t); clearInterval(reloj); document.removeEventListener('visibilitychange', alVolver) }
  }, [p?.viaje, cargar, apagado])
  useEffect(() => {
    if (bloquear) try { navigator.vibrate?.([400, 200, 400]) } catch { /* sin vibración */ }
  }, [bloquear])

  const accion = async (fn: () => Promise<{ error: unknown; data?: unknown }>, despues?: (d: unknown) => void) => {
    setEnviando(true)
    setError(null)
    const { error: e, data } = await fn()
    setEnviando(false)
    if (e) return setError(mensajeError(e))
    despues?.(data)
    setLectura('')
    setHorometro('')
    await cargar()
  }

  if (cargando) return <Marco><p>Cargando…</p></Marco>
  if (!p) return <Marco><div className="aviso error">{error ?? 'Enlace no válido.'}</div></Marco>

  const copiar = (t: string) => void navigator.clipboard?.writeText(t)
  const vehiculo = p.vehiculos.find((v) => v.id === elegido)
  const unidadIni = vehiculo?.medidor === 'horas' ? 'Horómetro (horas)' : 'Odómetro (km)'
  // Maquinaria por horas: le habla al operador de su jornada (Andrea, 31/dic/2026)
  const voc = p.viaje ? vocabulario(p.viaje.activo.medidor) : vehiculo ? vocabulario(vehiculo.medidor) : vocabularioDe(p.vehiculos.map((v) => v.medidor))
  const regla = voc.viaje === 'jornada' ? REGLA_TRACCAR.replace('durante el viaje', 'durante la jornada') : REGLA_TRACCAR
  const pideHorasIni = lecturasQuePide(vehiculo?.medidor).horometro
  const pideHorasFin = !!p.viaje && lecturasQuePide(p.viaje.activo.medidor).horometro && p.viaje.horas_inicio != null

  return (
    <Marco>
      <div>
        <div className="sec chico">{p.empresa}</div>
        <h1 style={{ margin: '2px 0' }}>Hola, {p.conductor.split(' ')[0]}</h1>
      </div>
      {!p.pago && <div className="aviso alerta">Tu empresa no tiene activo el rastreo (versión completa).</div>}
      <Version />
      {nivel && !bloquear && p.viaje && (
        <div className="aviso alerta traccar-suave">
          📡 <b>No llega tu ubicación desde que arrancaste.</b> Si cerraste Traccar, ábrelo: <a href={TRACCAR_ENCENDER}>Encender Traccar</a>
        </div>
      )}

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
              {vocabulario(resumen.medidor).Viaje} terminad{resumen.medidor === 'horas' ? 'a' : 'o'}: <b>{fmt(resumen.recorrido, 1)} {resumen.medidor === 'horas' ? 'h' : 'km'}</b> por {resumen.medidor === 'horas' ? 'horómetro' : 'odómetro'}{resumen.horas != null ? <> · <b>{fmt(resumen.horas, 1)} h</b> por horómetro</> : null} · <b>{fmt(resumen.km_gps, 1)} km</b> por GPS.
              {resumen.conduccion && resumen.km_gps > 0 && <> Tu conducción: <b>{resumen.conduccion.calificacion}/100</b> (máxima {fmt(resumen.conduccion.max_kmh)} km/h{resumen.conduccion.min_exceso > 0 ? `, ${fmt(resumen.conduccion.min_exceso, 1)} min sobre el límite` : ''}).</>}
              {' '}Si Traccar sigue encendido, puedes apagarlo.
            </div>
          )}
          {p.viaje ? (
            <section className="tarjeta pila">
              <h2>{voc.Viaje} en curso · {p.viaje.activo.codigo}</h2>
              <span>Desde {new Date(p.viaje.inicio).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })} · inicio a los {fmt(p.viaje.lectura_inicio)} {p.viaje.activo.medidor === 'horas' ? 'h' : 'km'}{p.viaje.horas_inicio != null ? ` y ${fmt(p.viaje.horas_inicio)} h` : ''}</span>
              {p.viaje.ultima_posicion_at ? (
                <span className="chico">GPS: {p.viaje.puntos} posiciones · la última {hace(p.viaje.ultima_posicion_at)}.</span>
              ) : (
                <div className="aviso alerta chico">Todavía no llega tu ubicación. Revisa que Traccar esté encendido y con tu código.</div>
              )}
              <a className="boton" href={TRACCAR_ENCENDER}>📡 Encender Traccar</a>
              <div className="aviso chico"><b>Regla:</b> {regla} Puedes bloquear el teléfono, contestar llamadas y usar otras apps.</div>
              <label className="campo">
                <span>{p.viaje.activo.medidor === 'horas' ? 'Horómetro' : 'Odómetro'} al terminar</span>
                <input className="entrada-grande" inputMode="decimal" value={lectura} onChange={(e) => setLectura(e.target.value)} />
              </label>
              {pideHorasFin && (
                <label className="campo">
                  <span>Horómetro al terminar</span>
                  <input className="entrada-grande" inputMode="decimal" value={horometro} onChange={(e) => setHorometro(e.target.value)} placeholder={`Al iniciar: ${fmt(p.viaje.horas_inicio)}`} />
                </label>
              )}
              <button className="primario" disabled={enviando || num(lectura) == null || (pideHorasFin && num(horometro) == null)}
                onClick={() => {
                  const v = p.viaje!
                  const recorrido = (num(lectura) ?? 0) - Number(v.lectura_inicio)
                  const horas = Math.max((Date.now() - Date.parse(v.inicio)) / 3_600_000, 0.05)
                  const porHora = recorrido / horas
                  const tope = v.activo.medidor === 'horas' ? 1.2 : 130
                  if (recorrido > 0 && porHora > tope && !confirm(`Eso da ${fmt(recorrido)} ${v.activo.medidor === 'horas' ? 'horas' : 'km'} en ${horas < 1 ? `${Math.round(horas * 60)} minutos` : `${fmt(horas, 1)} horas`}. ¿Está bien escrito el ${v.activo.medidor === 'horas' ? 'horómetro' : 'odómetro'}?`)) return
                  const dh = pideHorasFin ? (num(horometro) ?? 0) - Number(v.horas_inicio) : 0
                  if (dh > horas * 1.2 + 0.5 && !confirm(`El horómetro da ${fmt(dh, 1)} horas en ${fmt(horas, 1)} horas de reloj. ¿Está bien escrito?`)) return
                  const medidor = v.activo.medidor
                  void accion(async () => { await enviarTablero(token).catch(() => {}); return supabase.rpc('flota_chofer_terminar', { p_token: token, p_lectura: num(lectura), p_horas: pideHorasFin ? num(horometro) : null }) }, (d) => { setResumen({ ...(d as NonNullable<typeof resumen>), medidor }); lanzarTraccar(TRACCAR_APAGAR) })
                }}>
                Terminar {voc.viaje}
              </button>
              <span className="chico sec">Al terminar, lo que mande tu teléfono ya no se guarda.</span>
            </section>
          ) : (
            <section className="tarjeta pila">
              <h2>Iniciar {voc.viaje}</h2>
              <span className="chico">Al iniciar se enciende Traccar. <b>{regla}</b></span>
              {p.vehiculos.length === 0 ? (
                <span>No tienes {voc.equipo} asignado hoy. Pídele a tu empresa que te lo asigne.</span>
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
                  {vehiculo && pideHorasIni && (
                    <label className="campo">
                      <span>Horómetro (horas) de ahora</span>
                      <input className="entrada-grande" inputMode="decimal" value={horometro} onChange={(e) => setHorometro(e.target.value)}
                        placeholder={`Última: ${fmt(vehiculo.horas_actual)}`} />
                    </label>
                  )}
                  <button className="primario" disabled={enviando || !vehiculo || num(lectura) == null || (pideHorasIni && num(horometro) == null) || !p.pago}
                    onClick={() => {
                      // La lectura debe coincidir con la última registrada del equipo (Andrea, 31/dic/2026)
                      const esHoras = vehiculo?.medidor === 'horas'
                      const ultima = Number(esHoras ? vehiculo?.horas_actual : vehiculo?.km_actual) || 0
                      const salto = (num(lectura) ?? 0) - ultima
                      const aviso = descuadre(ultima, salto, esHoras ? 'horómetro' : 'odómetro', esHoras ? 'h' : 'km', vehiculo?.codigo ?? '')
                      if (aviso && !confirm(aviso)) return
                      const ultimaH = Number(vehiculo?.horas_actual) || 0
                      const avisoH = pideHorasIni ? descuadre(ultimaH, (num(horometro) ?? 0) - ultimaH, 'horómetro', 'h', vehiculo?.codigo ?? '') : null
                      if (avisoH && !confirm(avisoH)) return
                      void accion(async () => supabase.rpc('flota_chofer_iniciar', { p_token: token, p_activo: elegido, p_lectura: num(lectura), p_horas: pideHorasIni ? num(horometro) : null }), () => { setResumen(null); lanzarTraccar(TRACCAR_ENCENDER) })
                    }}>
                    Iniciar {voc.viaje}
                  </button>
                  <span className="chico sec">Al iniciar se enciende Traccar Client (si lo configuraste con el botón de abajo).</span>
                </>
              )}
            </section>
          )}
          {p.pago && <BotonesEmergencia token={token} />}
          {bloquear && p.viaje && (
            <div className="traccar-apagado" role="alertdialog" aria-label="Traccar apagado">
              <h2>📡 {apagado === 'sin_inicio' ? 'Traccar no está enviando tu ubicación' : 'Traccar dejó de enviar tu ubicación'}</h2>
              <p>
                {apagado === 'sin_inicio'
                  ? `Iniciaste ${voc.viaje === 'jornada' ? 'la jornada' : 'el viaje'}, pero no ha llegado ninguna ubicación.`
                  : `La última llegó ${p.viaje.ultima_posicion_at ? hace(p.viaje.ultima_posicion_at) : ''}.`}{' '}
                Mientras {voc.viaje === 'jornada' ? 'la jornada esté abierta' : 'el viaje esté abierto'}, Traccar tiene que estar encendido.
              </p>
              <p className="traccar-regla">{regla}</p>
              <a className="boton primario boton-grande" href={TRACCAR_ENCENDER}>Encender Traccar</a>
              <button onClick={() => { setAhora(new Date()); void cargar() }}>Ya lo encendí: revisar</button>
              <p className="chico">
                Si Traccar está encendido y aun así sale este aviso, toca{' '}
                <a href={traccarConfigurar(p.codigo_gps)} onClick={() => { try { localStorage.setItem(CLAVE_TRACCAR, '1') } catch { /* */ } }}>Configurar Traccar</a>{' '}
                y acepta. Revisa también que tenga la ubicación en "Siempre". El aviso se quita solo cuando vuelva a llegar tu ubicación.
              </p>
              <button className="chico" onClick={() => setPosponerHasta(Date.now() + 10 * 60_000)}>Voy a terminar {voc.viaje === 'jornada' ? 'la jornada' : 'el viaje'}</button>
              {p.pago && <BotonesEmergencia token={token} />}
            </div>
          )}
          {p.pago && <ModoTablero token={token} viajeAbierto={!!p.viaje} viajeId={p.viaje?.id} vehiculo={p.viaje?.activo.codigo} />}
          <section className="tarjeta pila">
            <button onClick={() => setVerGuia(!verGuia)}>{verGuia ? 'Ocultar' : 'Cómo configurar Traccar Client'}</button>
            {verGuia && (
              <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8 }}>
                <li>
                  Instala <b>Traccar Client</b> (es gratis):{' '}
                  <a className="boton chico" href={TRACCAR_ANDROID} target="_blank" rel="noreferrer">Android (Google Play)</a>{' '}
                  <a className="boton chico" href={TRACCAR_IOS} target="_blank" rel="noreferrer">iPhone (App Store)</a>
                </li>
                <li>
                  Toca <a className="boton chico primario" href={traccarConfigurar(p.codigo_gps)} onClick={() => { try { localStorage.setItem(CLAVE_TRACCAR, '1') } catch { /* */ } }}>Configurar Traccar</a>{' '}
                  y acepta en Traccar: queda con tu código y el servidor. Dale permiso de ubicación <b>"Permitir siempre"</b> y quítale el ahorro de batería. Listo: desde ahí, iniciar y terminar el viaje aquí lo enciende y lo apaga.
                </li>
                <li className="sec">Si el botón no funciona, hazlo a mano: en <b>Identificador del dispositivo</b> pon tu código: <b className="mono">{p.codigo_gps}</b> <button className="chico" onClick={() => copiar(p.codigo_gps)}>Copiar</button></li>
                <li className="sec">En <b>URL del servidor</b> pon: <span className="mono chico" style={{ wordBreak: 'break-all' }}>{SERVIDOR}</span> <button className="chico" onClick={() => copiar(SERVIDOR)}>Copiar</button></li>
                <li className="sec">En <b>Cambiar ajustes</b>: precisión <b>alta</b>, distancia <b>50 metros</b>, intervalo <b>300 segundos</b> y latido (heartbeat) <b>300 segundos</b>. Traccar manda una ubicación cada 50 m recorridos o cada 5 min, lo que llegue primero; parado, es normal que espacie más.</li>
                <li>Enciende <b>Seguimiento continuo</b> y toca <b>Enviar ubicación</b> para probar: aquí arriba debe salir "la última hace menos de 1 minuto" mientras tengas un viaje abierto. Durante el viaje, deja el teléfono cargando.</li>
                <li><b>{regla}</b> Si la cierras (deslizándola hacia arriba), deja de enviar tu ubicación y este portal te pedirá encenderla.</li>
                <li>
                  En iPhone: Ajustes → Traccar Client → Ubicación en <b>"Siempre"</b> con <b>"Ubicación exacta"</b>, y <b>Actualización en segundo plano</b> encendida.
                  Con el vehículo parado el teléfono manda menos para ahorrar batería (una señal cada 5 minutos); al moverse vuelve a mandar seguido.
                  Lo que no pudo enviar (sin señal o en una llamada) lo manda después.
                </li>
                <li>En Traccar, el botón <b>Enviar SOS</b> también avisa a tu empresa, aunque esta página esté cerrada.</li>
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
