// Emergencias y modo tablero del portal del chofer de Cuídalo IA (Andrea,
// 31/dic/2026; migración 0178). Las alertas van a la Edge Function
// flota-alerta con el token del chofer; la empresa las ve en la app y le
// llegan por correo.
//
// Límite honesto: el acelerómetro y el velocímetro solo funcionan con esta
// página abierta en pantalla (teléfono en el soporte, cargando). Con el
// teléfono bloqueado sigue el rastreo de Traccar y su botón SOS.
import { useCallback, useEffect, useRef, useState } from 'react'
import media from 'nosleep.js/src/media.js'
import { supabase } from '../lib/supabase'
import { CHOQUE_G, DetectorConduccion, TIPOS_ALERTA, enG, esPosibleChoque } from '../lib/calculos'
import { anotarEvento, anotarSegundos, enviarTablero } from '../lib/tableroCola'
import { marcarTablero } from '../lib/version'

type Ubicacion = { lat: number; lng: number; precision_m: number; velocidad_kmh: number | null; ts: number }

/** Ubicación de ahora (o null si el teléfono no la da en 8 s). */
function ubicacionAhora(): Promise<Ubicacion | null> {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok(null)
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, precision_m: p.coords.accuracy, velocidad_kmh: p.coords.speed != null ? p.coords.speed * 3.6 : null, ts: Date.now() }),
      () => ok(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    )
  })
}

export async function enviarAlerta(token: string, tipo: string, extra: { estado?: 'abierta' | 'descartada'; g_max?: number; ubicacion?: Ubicacion | null } = {}) {
  const u = extra.ubicacion !== undefined ? extra.ubicacion : await ubicacionAhora()
  const { data, error } = await supabase.functions.invoke('flota-alerta', {
    body: { token, tipo, estado: extra.estado ?? 'abierta', lat: u?.lat ?? null, lng: u?.lng ?? null, precision_m: u?.precision_m ?? null, velocidad_kmh: u?.velocidad_kmh ?? null, g_max: extra.g_max ?? null },
  })
  if (error) throw new Error('No se pudo enviar. Revisa la señal y vuelve a intentar, o llama.')
  if (data?.error) throw new Error(String(data.error))
}

const BOTONES = ['accidente', 'medica', 'averia', 'neumatico'] as const

/** Botones de emergencia: tocar → confirmar. Robo: mantener 2 s, sin nada llamativo. */
export function BotonesEmergencia({ token }: { token: string }) {
  const [pidiendo, setPidiendo] = useState<string | null>(null)
  const [estado, setEstado] = useState<{ tipo: string; ok: boolean; msg: string } | null>(null)
  const [enviando, setEnviando] = useState(false)
  const robo = useRef<number | null>(null)

  const enviar = async (tipo: string) => {
    setEnviando(true)
    try {
      await enviarAlerta(token, tipo)
      setEstado({ tipo, ok: true, msg: tipo === 'robo' ? '✓' : `Aviso de ${TIPOS_ALERTA[tipo].nombre.toLowerCase()} enviado a tu empresa con tu ubicación.` })
    } catch (x) {
      setEstado({ tipo, ok: false, msg: x instanceof Error ? x.message : String(x) })
    }
    setEnviando(false)
    setPidiendo(null)
  }
  const soltar = () => {
    if (robo.current) clearTimeout(robo.current)
    robo.current = null
  }

  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <h2>Emergencias</h2>
        <a className="boton peligro" href="tel:911">📞 Llamar al 911</a>
      </div>
      {!pidiendo && (
        <button className="boton-sos" onClick={() => { setEstado(null); setPidiendo('sos') }}>🆘 SOS</button>
      )}
      {pidiendo ? (
        <div className="pila">
          <b style={{ fontSize: 18 }}>¿Enviar aviso de {TIPOS_ALERTA[pidiendo].nombre.toLowerCase()}?</b>
          <span className="sec chico">Le llega a tu empresa con tu ubicación.</span>
          <div className="grid grid-2">
            <button className="peligro boton-grande" disabled={enviando} onClick={() => void enviar(pidiendo)}>{enviando ? 'Enviando…' : 'Enviar'}</button>
            <button className="boton-grande" disabled={enviando} onClick={() => setPidiendo(null)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-2">
          {BOTONES.map((t) => (
            <button key={t} className={`boton-emergencia ${TIPOS_ALERTA[t].emergencia ? 'grave' : ''}`} onClick={() => { setEstado(null); setPidiendo(t) }}>
              <span>{TIPOS_ALERTA[t].icono}</span>{TIPOS_ALERTA[t].nombre}
            </button>
          ))}
        </div>
      )}
      <a className="boton chico" href="org.traccar.client://action/abrir">Abrir Traccar (su botón SOS funciona con esta página cerrada)</a>
      <button className="chico sec boton-discreto"
        onPointerDown={() => { setEstado(null); robo.current = window.setTimeout(() => { robo.current = null; void enviar('robo') }, 2000) }}
        onPointerUp={soltar} onPointerLeave={soltar} onContextMenu={(x) => x.preventDefault()}>
        Mantén 2 s para aviso silencioso {estado?.tipo === 'robo' && estado.ok ? '✓' : ''}
      </button>
      {estado && estado.tipo !== 'robo' && <div className={`aviso ${estado.ok ? '' : 'error'}`} role="status">{estado.msg}</div>}
      {estado && estado.tipo === 'robo' && !estado.ok && <div className="aviso error">{estado.msg}</div>}
    </section>
  )
}

const esIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/**
 * Pantalla siempre encendida. El bloqueo del navegador (wakeLock) no funciona en el
 * iPhone con la app de inicio antes de iOS 18.4: ahí se suma un video mudo en bucle
 * (la técnica de NoSleep), que se arranca con el toque de "Encender".
 */
function crearVideoDespierto(): HTMLVideoElement {
  const v = document.createElement('video')
  v.setAttribute('playsinline', '')
  v.setAttribute('muted', '')
  v.muted = true
  v.setAttribute('aria-hidden', 'true')
  Object.assign(v.style, { position: 'fixed', width: '1px', height: '1px', opacity: '0.01', pointerEvents: 'none', left: '0', top: '0' })
  for (const [tipo, src] of [['webm', media.webm], ['mp4', media.mp4]] as const) {
    const f = document.createElement('source')
    f.src = src
    f.type = `video/${tipo}`
    v.appendChild(f)
  }
  v.addEventListener('loadedmetadata', () => {
    if (v.duration <= 1) v.loop = true
    else v.addEventListener('timeupdate', () => { if (v.currentTime > 0.5) v.currentTime = Math.random() })
  })
  document.body.appendChild(v)
  return v
}

/**
 * Modo tablero: ocupa toda la pantalla con el velocímetro gigante contra el
 * límite (y el tiempo que queda para adelantar), los botones de emergencia
 * y la detección de posible choque. Pantalla siempre encendida. Solo
 * mientras esta página esté abierta.
 */
export function ModoTablero({ token, viajeAbierto, viajeId, vehiculo }: { token: string; viajeAbierto: boolean; viajeId?: string; vehiculo?: string }) {
  const [activo, setActivo] = useState(false)
  // Con el tablero encendido la app no se recarga para actualizarse
  useEffect(() => { marcarTablero(activo); return () => marcarTablero(false) }, [activo])
  const [error, setError] = useState<string | null>(null)
  const [vel, setVel] = useState<number | null>(null)
  const [lim, setLim] = useState<{ limite: number; tolerancia: number } | null>(null)
  const [sobreDesde, setSobreDesde] = useState<number | null>(null)
  const [, setTic] = useState(0)
  const [choque, setChoque] = useState<{ g: number; desde: number } | null>(null)
  const [quedan, setQuedan] = useState(30)
  const [resultado, setResultado] = useState<string | null>(null)
  const [pidiendo, setPidiendo] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  useEffect(() => {
    if (!activo || (!error && !resultado)) return
    const t = setTimeout(() => { setError(null); setResultado(null) }, 8000)
    return () => clearTimeout(t)
  }, [activo, error, resultado])
  const ultima = useRef<Ubicacion | null>(null)
  // Maniobras bruscas detectadas aquí (0187): solo sale el evento
  const detector = useRef(new DetectorConduccion())
  const gMax = useRef<number | null>(null)
  const [maniobra, setManiobra] = useState<string | null>(null)
  const velMax15 = useRef<{ v: number; ts: number }[]>([])
  const bloqueo = useRef<WakeLockSentinel | null>(null)
  /** Última lectura real del acelerómetro; sin lecturas recientes, las maniobras se toman solo del GPS */
  const ultimoMovimiento = useRef(0)
  const video = useRef<HTMLVideoElement | null>(null)
  // El iPhone no vibra: los avisos suenan. El audio se habilita con el toque de "Encender"
  const audio = useRef<AudioContext | null>(null)
  const pitar = useCallback((veces = 3, ms = 300) => {
    const ctx = audio.current
    if (!ctx) return
    try {
      void ctx.resume()
      for (let i = 0; i < veces; i++) {
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        o.frequency.value = 880
        g.gain.value = 0.35
        o.connect(g).connect(ctx.destination)
        const t0 = ctx.currentTime + (i * ms * 2) / 1000
        o.start(t0)
        o.stop(t0 + ms / 1000)
      }
    } catch { /* sin audio */ }
  }, [])

  useEffect(() => {
    if (!activo || !viajeAbierto) return
    void supabase.rpc('flota_chofer_limites', { p_token: token }).then(({ data }) => setLim((data as { limite: number; tolerancia: number } | null) ?? null))
  }, [activo, viajeAbierto, token])

  // Pantalla encendida (se vuelve a pedir al regresar a la página)
  useEffect(() => {
    if (!activo) return
    const pedir = async () => {
      try { bloqueo.current = await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinel> } }).wakeLock?.request('screen') ?? null } catch { /* no soportado */ }
    }
    void pedir()
    const vis = () => { if (document.visibilityState === 'visible') { void pedir(); void video.current?.play().catch(() => {}) } }
    document.addEventListener('visibilitychange', vis)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('visibilitychange', vis)
      void bloqueo.current?.release().catch(() => {})
      bloqueo.current = null
      if (video.current) { video.current.pause(); video.current.remove(); video.current = null }
      document.body.style.overflow = ''
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [activo])

  // Velocímetro: la del GPS o, si el teléfono no la da (pasa en iPhone), la de la distancia entre lecturas
  useEffect(() => {
    if (!activo || !navigator.geolocation) return
    const id = navigator.geolocation.watchPosition((p) => {
      const ahora = Date.now()
      let kmh = p.coords.speed != null && p.coords.speed >= 0 ? p.coords.speed * 3.6 : null
      const prev = ultima.current
      if (kmh == null && prev && p.coords.accuracy <= 50) {
        const seg = (ahora - prev.ts) / 1000
        if (seg >= 1) {
          const r = (g: number) => (g * Math.PI) / 180
          const a = Math.sin(r(p.coords.latitude - prev.lat) / 2) ** 2 + Math.cos(r(prev.lat)) * Math.cos(r(p.coords.latitude)) * Math.sin(r(p.coords.longitude - prev.lng) / 2) ** 2
          const km = 2 * 6371 * Math.asin(Math.sqrt(a))
          kmh = km * 1000 < p.coords.accuracy ? 0 : (km / seg) * 3600
          if (kmh > 200) kmh = null
        }
      }
      ultima.current = { lat: p.coords.latitude, lng: p.coords.longitude, precision_m: p.coords.accuracy, velocidad_kmh: kmh, ts: ahora }
      setVel(kmh)
      if (kmh != null && viajeId) {
        const rumbo = p.coords.heading != null && !Number.isNaN(p.coords.heading) && kmh > 5 ? p.coords.heading : null
        const g = ahora - ultimoMovimiento.current < 2000 ? gMax.current : null
        gMax.current = null
        for (const ev of detector.current.agregar({ ts: ahora, lat: p.coords.latitude, lng: p.coords.longitude, kmh, rumbo, precision_m: p.coords.accuracy, gAcel: g })) {
          anotarEvento(viajeId, ev)
          setManiobra(`${ev.tipo === 'frenada' ? 'Frenada' : ev.tipo === 'aceleracion' ? 'Aceleración' : 'Curva'} ${ev.severa ? 'muy brusca' : 'brusca'}: quedó registrada`)
          pitar(1, 150)
        }
      }
      if (kmh != null) velMax15.current = [...velMax15.current.filter((x) => ahora - x.ts < 15000), { v: kmh, ts: ahora }]
    }, () => setError('Sin permiso de ubicación: actívalo para ver la velocidad.'), { enableHighAccuracy: true, maximumAge: 1000 })
    return () => {
      navigator.geolocation.clearWatch(id)
      if (viajeId) for (const ev of detector.current.cerrarTodo()) anotarEvento(viajeId, ev)
    }
  }, [activo, viajeId, pitar])

  // Tiempo con el tablero encendido (y en pantalla) durante el viaje; cada minuto se manda
  useEffect(() => {
    if (!activo || !viajeAbierto || !viajeId) return
    let antes = Date.now()
    const t = setInterval(() => {
      const ahora = Date.now()
      const seg = (ahora - antes) / 1000
      antes = ahora
      if (document.visibilityState === 'visible' && seg <= 15) anotarSegundos(viajeId, seg)
    }, 5000)
    const envio = setInterval(() => void enviarTablero(token).catch(() => {}), 60000)
    return () => { clearInterval(t); clearInterval(envio); void enviarTablero(token).catch(() => {}) }
  }, [activo, viajeAbierto, viajeId, token])
  useEffect(() => {
    if (!maniobra) return
    const t = setTimeout(() => setManiobra(null), 5000)
    return () => clearTimeout(t)
  }, [maniobra])

  // Sobre el límite: cuenta el tiempo (para adelantar) y vibra al acabarse
  useEffect(() => {
    if (vel == null || !lim) return
    if (vel > lim.limite) {
      if (sobreDesde == null) setSobreDesde(Date.now())
    } else if (sobreDesde != null) setSobreDesde(null)
  }, [vel, lim, sobreDesde])
  useEffect(() => {
    if (sobreDesde == null || !lim) return
    let avisado = false
    const t = setInterval(() => {
      setTic((x) => x + 1)
      if (!avisado && Date.now() - sobreDesde > lim.tolerancia * 1000) { avisado = true; navigator.vibrate?.([400, 150, 400, 150, 400]); pitar(3) }
    }, 500)
    return () => clearInterval(t)
  }, [sobreDesde, lim, pitar])

  // Acelerómetro
  useEffect(() => {
    if (!activo) return
    const mov = (ev: DeviceMotionEvent) => {
      const a = ev.acceleration
      const g = a && a.x != null ? enG(a.x, a.y, a.z) : Math.abs(enG(ev.accelerationIncludingGravity?.x ?? 0, ev.accelerationIncludingGravity?.y ?? 0, ev.accelerationIncludingGravity?.z ?? 0) - 1)
      // Para confirmar las maniobras: lo más alto desde la última posición
      const real = (a && a.x != null) || ev.accelerationIncludingGravity?.x != null
      if (real && Number.isFinite(g)) { ultimoMovimiento.current = Date.now(); gMax.current = Math.max(gMax.current ?? 0, g) }
      if (choque) return
      if (g < CHOQUE_G) return
      const velReciente = velMax15.current.length ? Math.max(...velMax15.current.map((x) => x.v)) : null
      if (esPosibleChoque(g, velReciente)) { setResultado(null); setQuedan(30); setChoque({ g, desde: Date.now() }) }
    }
    window.addEventListener('devicemotion', mov)
    return () => window.removeEventListener('devicemotion', mov)
  }, [activo, choque])

  const responder = useCallback(async (necesita: boolean) => {
    const g = choque?.g
    setChoque(null)
    try {
      await enviarAlerta(token, 'choque', { estado: necesita ? 'abierta' : 'descartada', g_max: g ? Math.round(g * 10) / 10 : undefined, ubicacion: ultima.current })
      setResultado(necesita ? 'Aviso de posible choque enviado a tu empresa con tu ubicación.' : 'Listo. Quedó anotado como falsa alarma.')
    } catch (x) {
      setResultado(x instanceof Error ? x.message : String(x))
    }
  }, [choque, token])

  // Cuenta regresiva, vibración y pitido; sin respuesta en 30 s se envía
  useEffect(() => {
    if (!choque) return
    pitar(2, 200)
    const t = setInterval(() => {
      const q = 30 - Math.floor((Date.now() - choque.desde) / 1000)
      setQuedan(q)
      navigator.vibrate?.(400)
      pitar(2, 200)
      if (q <= 0) void responder(true)
    }, 1000)
    return () => clearInterval(t)
  }, [choque, responder, pitar])

  const activar = async () => {
    setError(null)
    // En el iPhone todo esto tiene que arrancar con el toque, antes de cualquier espera:
    // el permiso del acelerómetro, el audio de los avisos y el video que mantiene la pantalla
    const DM = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent
    const permiso = typeof DM?.requestPermission === 'function' ? DM.requestPermission() : null
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AC && !audio.current) audio.current = new AC()
      void audio.current?.resume()
      pitar(1, 60)
    } catch { /* sin audio */ }
    if (esIOS() && !video.current) {
      video.current = crearVideoDespierto()
      void video.current.play().catch(() => {})
    }
    if (permiso) {
      try {
        if ((await permiso) !== 'granted') setError('Sin permiso de movimiento: la detección de choque no funcionará. Sal del tablero, vuelve a tocar Encender y toca Permitir.')
      } catch { setError('Sin permiso de movimiento: la detección de choque no funcionará.') }
    }
    try { await document.documentElement.requestFullscreen?.() } catch { /* el iPhone no lo deja: igual ocupa la pantalla */ }
    setActivo(true)
  }

  const enviar = async (tipo: string) => {
    setEnviando(true)
    try {
      await enviarAlerta(token, tipo, { ubicacion: ultima.current })
      setResultado(`Aviso de ${TIPOS_ALERTA[tipo].nombre.toLowerCase()} enviado a tu empresa con tu ubicación.`)
    } catch (x) {
      setResultado(x instanceof Error ? x.message : String(x))
    }
    setEnviando(false)
    setPidiendo(null)
  }

  if (!activo) {
    return (
      <section className="tarjeta pila">
        <div className="fila-entre">
          <h2>Modo tablero</h2>
          <button className="primario" disabled={!viajeAbierto} onClick={() => void activar()}>Encender</button>
        </div>
        {!viajeAbierto && <div className="aviso alerta chico">Primero inicia el viaje: sin viaje abierto no se registra nada, aunque el teléfono marque la velocidad.</div>}
        <span className="sec chico">Para manejar, con el teléfono en el soporte y cargando: la pantalla completa muestra tu velocidad en grande contra el límite y los botones de emergencia a mano, y si detecta un golpe fuerte te pregunta si estás bien. Solo funciona con esta página abierta.</span>
        {error && <div className="aviso alerta chico">{error}</div>}
      </section>
    )
  }

  const segSobre = sobreDesde != null ? (Date.now() - sobreDesde) / 1000 : 0
  const quedaAdelantar = lim ? Math.max(0, Math.ceil(lim.tolerancia - segSobre)) : 0
  const estado = vel == null || !lim || vel <= lim.limite ? 'normal' : quedaAdelantar > 0 ? 'adelantando' : 'exceso'
  return (
    <div className={`tablero tablero-${estado}`}>
      <div className="tablero-arriba">
        <span>{vehiculo ?? ''}</span>
        <button onClick={() => setActivo(false)}>Salir</button>
      </div>
      {!viajeAbierto && <div className="tablero-sin-viaje">No tienes un viaje abierto: no se está registrando nada. Sal e inicia el viaje.</div>}
      <div className="tablero-velocidad">
        <b>{vel != null ? Math.round(vel) : '—'}</b>
        <span>km/h{lim ? ` · límite ${lim.limite}` : ''}</span>
        {estado === 'adelantando' && <span className="tablero-aviso">Adelantando · {quedaAdelantar} s</span>}
        {estado === 'exceso' && <span className="tablero-aviso">Baja la velocidad</span>}
        {vel == null && <span className="tablero-aviso chico">Esperando la velocidad del GPS…</span>}
      </div>
      {(error || resultado) && <div className="tablero-mensaje">{resultado ?? error}</div>}
      {maniobra && !resultado && <div className="tablero-mensaje tablero-maniobra">⚠️ {maniobra}</div>}
      {pidiendo ? (
        <div className="tablero-botones">
          <b className="tablero-pregunta">¿Enviar {TIPOS_ALERTA[pidiendo].nombre}?</b>
          <button className="tablero-si" disabled={enviando} onClick={() => void enviar(pidiendo)}>{enviando ? 'Enviando…' : 'Sí, enviar'}</button>
          <button disabled={enviando} onClick={() => setPidiendo(null)}>No</button>
        </div>
      ) : (
        <div className="tablero-botones">
          <button className="tablero-sos" onClick={() => { setResultado(null); setPidiendo('sos') }}>🆘 SOS</button>
          {(['accidente', 'medica', 'averia', 'neumatico'] as const).map((t) => (
            <button key={t} onClick={() => { setResultado(null); setPidiendo(t) }}><span style={{ fontSize: 24 }}>{TIPOS_ALERTA[t].icono}</span>{t === 'medica' ? 'Médica' : TIPOS_ALERTA[t].nombre}</button>
          ))}
          <a className="tablero-911" href="tel:911"><span style={{ fontSize: 24 }}>📞</span>911</a>
        </div>
      )}
      {choque && (
        <div className="choque" role="alertdialog" aria-label="¿Estás bien?">
          <div className="pila" style={{ gap: 18, maxWidth: 420, width: '100%' }}>
            <h1>¿Estás bien?</h1>
            <p>Detectamos un golpe fuerte. Si no respondes, en <b>{Math.max(quedan, 0)} s</b> se avisa a tu empresa con tu ubicación.</p>
            <button className="boton-grande" onClick={() => void responder(false)}>Estoy bien</button>
            <button className="peligro boton-grande" onClick={() => void responder(true)}>Necesito ayuda</button>
            <a className="boton boton-grande" href="tel:911">📞 Llamar al 911</a>
          </div>
        </div>
      )}
    </div>
  )
}
