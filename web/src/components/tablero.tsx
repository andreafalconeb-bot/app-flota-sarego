// Emergencias y modo tablero del portal del chofer de EnMarcha (Andrea,
// 31/dic/2026; migración 0178). Las alertas van a la Edge Function
// flota-alerta con el token del chofer; la empresa las ve en la app y le
// llegan por correo.
//
// Límite honesto: el acelerómetro y el velocímetro solo funcionan con esta
// página abierta en pantalla (teléfono en el soporte, cargando). Con el
// teléfono bloqueado sigue el rastreo de Traccar y su botón SOS.
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { CHOQUE_G, TIPOS_ALERTA, enG, esPosibleChoque } from '../lib/calculos'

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

/**
 * Modo tablero: pantalla siempre encendida, velocímetro con el límite y
 * detección de posible choque. Solo mientras esta página esté abierta.
 */
export function ModoTablero({ token, viajeAbierto }: { token: string; viajeAbierto: boolean }) {
  const [activo, setActivo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [vel, setVel] = useState<number | null>(null)
  const [limite, setLimite] = useState<number | null>(null)
  const [choque, setChoque] = useState<{ g: number; desde: number } | null>(null)
  const [quedan, setQuedan] = useState(30)
  const [resultado, setResultado] = useState<string | null>(null)
  const ultima = useRef<Ubicacion | null>(null)
  const velMax15 = useRef<{ v: number; ts: number }[]>([])
  const bloqueo = useRef<WakeLockSentinel | null>(null)
  const avisadoExceso = useRef(false)

  useEffect(() => {
    if (!activo || !viajeAbierto) return
    void supabase.rpc('flota_chofer_limite', { p_token: token }).then(({ data }) => setLimite((data as number | null) ?? null))
  }, [activo, viajeAbierto, token])

  // Pantalla encendida (se vuelve a pedir al regresar a la página)
  useEffect(() => {
    if (!activo) return
    const pedir = async () => {
      try { bloqueo.current = await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinel> } }).wakeLock?.request('screen') ?? null } catch { /* no soportado */ }
    }
    void pedir()
    const vis = () => { if (document.visibilityState === 'visible') void pedir() }
    document.addEventListener('visibilitychange', vis)
    return () => { document.removeEventListener('visibilitychange', vis); void bloqueo.current?.release().catch(() => {}); bloqueo.current = null }
  }, [activo])

  // Velocímetro
  useEffect(() => {
    if (!activo || !navigator.geolocation) return
    const id = navigator.geolocation.watchPosition((p) => {
      const kmh = p.coords.speed != null && p.coords.speed >= 0 ? p.coords.speed * 3.6 : null
      ultima.current = { lat: p.coords.latitude, lng: p.coords.longitude, precision_m: p.coords.accuracy, velocidad_kmh: kmh, ts: Date.now() }
      setVel(kmh)
      if (kmh != null) {
        const ahora = Date.now()
        velMax15.current = [...velMax15.current.filter((x) => ahora - x.ts < 15000), { v: kmh, ts: ahora }]
      }
    }, () => setError('Sin permiso de ubicación: actívalo para ver la velocidad.'), { enableHighAccuracy: true, maximumAge: 2000 })
    return () => navigator.geolocation.clearWatch(id)
  }, [activo])

  // Aviso al chofer si se pasa del límite (vibra una vez por exceso)
  useEffect(() => {
    if (vel == null || limite == null) return
    if (vel > limite + 5 && !avisadoExceso.current) { avisadoExceso.current = true; navigator.vibrate?.([300, 150, 300]) }
    if (vel <= limite) avisadoExceso.current = false
  }, [vel, limite])

  // Acelerómetro
  useEffect(() => {
    if (!activo) return
    const mov = (ev: DeviceMotionEvent) => {
      if (choque) return
      const a = ev.acceleration
      const g = a && a.x != null ? enG(a.x, a.y, a.z) : Math.abs(enG(ev.accelerationIncludingGravity?.x ?? 0, ev.accelerationIncludingGravity?.y ?? 0, ev.accelerationIncludingGravity?.z ?? 0) - 1)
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
    let ctx: AudioContext | null = null
    try {
      ctx = new AudioContext()
      const o = ctx.createOscillator()
      const gan = ctx.createGain()
      o.frequency.value = 880
      gan.gain.value = 0.3
      o.connect(gan).connect(ctx.destination)
      o.start()
      const t = setInterval(() => { gan.gain.value = gan.gain.value ? 0 : 0.3 }, 400)
      o.onended = () => clearInterval(t)
    } catch { /* sin audio */ }
    const t = setInterval(() => {
      const q = 30 - Math.floor((Date.now() - choque.desde) / 1000)
      setQuedan(q)
      navigator.vibrate?.(400)
      if (q <= 0) void responder(true)
    }, 1000)
    return () => { clearInterval(t); void ctx?.close() }
  }, [choque, responder])

  const activar = async () => {
    setError(null)
    // iPhone pide permiso para el acelerómetro con un toque
    const DM = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }
    if (typeof DM.requestPermission === 'function') {
      try {
        if ((await DM.requestPermission()) !== 'granted') setError('Sin permiso de movimiento: la detección de choque no funcionará.')
      } catch { setError('Sin permiso de movimiento: la detección de choque no funcionará.') }
    }
    setActivo(true)
  }

  const exceso = vel != null && limite != null && vel > limite + 5
  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <h2>Modo tablero</h2>
        {activo ? <button className="chico" onClick={() => setActivo(false)}>Apagar</button> : <button className="primario" onClick={() => void activar()}>Encender</button>}
      </div>
      {!activo ? (
        <span className="sec chico">Con el teléfono en el soporte y cargando: deja la pantalla encendida, muestra tu velocidad contra el límite y, si detecta un golpe fuerte, te pregunta si estás bien. Solo funciona con esta página abierta.</span>
      ) : (
        <div className={`velocimetro ${exceso ? 'exceso' : ''}`}>
          <b>{vel != null ? Math.round(vel) : '—'}</b>
          <span>km/h{limite != null ? ` · límite ${limite}` : ''}</span>
        </div>
      )}
      {error && <div className="aviso alerta chico">{error}</div>}
      {resultado && <div className="aviso" role="status">{resultado}</div>}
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
    </section>
  )
}
