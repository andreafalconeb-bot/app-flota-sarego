// Pantalla de monitoreo de Cuídalo IA (Andrea, 31/dic/2026; migración 0179):
// un televisor o monitor de la oficina con todas las unidades y su última
// posición, sin iniciar sesión (/monitor/<token>). Se actualiza cada 30 s,
// deja la pantalla encendida y hace parpadear la unidad con una emergencia.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { supabase } from '../lib/supabase'
import { TIPOS_ALERTA, traccarApagado } from '../lib/calculos'
import { mensajeError } from '../components/ui'

interface Unidad {
  id: string; codigo: string; placa: string | null; en_viaje: boolean; conductor: string | null
  viaje_inicio: string | null; ts: string | null; lat: number | null; lng: number | null; velocidad_kmh: number | null
}
interface AlertaMonitor { id: string; tipo: string; ts: string; lat: number | null; lng: number | null; activo_id: string | null; conductor: string | null }
interface DatosMonitor { empresa: string; pantalla: string; ahora: string; unidades: Unidad[]; alertas: AlertaMonitor[] }

const esc = (t: string | null | undefined) => (t ?? '').replace(/[<>&"]/g, '')
const hace = (iso: string | null, ahora: number) => {
  if (!iso) return 'sin posición'
  const min = Math.round((ahora - Date.parse(iso)) / 60000)
  return min < 1 ? 'ahora' : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.floor(min / 60)} h` : `hace ${Math.floor(min / 1440)} d`
}

/** Estado de la unidad para la pantalla. */
export function estadoUnidad(u: { en_viaje: boolean; ts: string | null; velocidad_kmh: number | null; viaje_inicio?: string | null }, ahora: number): 'moviendo' | 'detenido' | 'sin_senal' | 'fuera' {
  if (!u.en_viaje) return 'fuera'
  // Misma regla que el aviso del portal del chofer: Traccar manda al menos cada 5 min
  const ultima = u.ts && (!u.viaje_inicio || Date.parse(u.ts) >= Date.parse(u.viaje_inicio)) ? u.ts : null
  const t = new Date(ahora)
  const sin = traccarApagado({ inicio: u.viaje_inicio ?? u.ts ?? t.toISOString(), ultima_posicion_at: ultima }, t, t)
  // Si la última llegó parado, el silencio es normal en iPhone (Traccar se pausa): sigue "detenido"
  if (sin === 'sin_inicio' || (sin === 'sin_senal' && (u.velocidad_kmh ?? 0) >= 5)) return 'sin_senal'
  if (!ultima) return 'detenido'
  return (u.velocidad_kmh ?? 0) >= 5 ? 'moviendo' : 'detenido'
}
const COLOR = { moviendo: '#1f8a4c', detenido: '#e08a00', sin_senal: '#757575', fuera: '#455a64' } as const
const TEXTO = { moviendo: 'En marcha', detenido: 'Detenido', sin_senal: 'Sin señal', fuera: 'Fuera de viaje' } as const

export default function Monitor() {
  const { token = '' } = useParams()
  const [d, setD] = useState<DatosMonitor | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloj, setReloj] = useState(Date.now())
  const caja = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  const capa = useRef<L.LayerGroup | null>(null)
  const encuadrado = useRef(false)

  const cargar = useCallback(async () => {
    const { data, error: er } = await supabase.rpc('flota_monitor', { p_token: token })
    if (er) setError(mensajeError(er))
    else { setD(data as DatosMonitor); setError(null) }
  }, [token])

  useEffect(() => {
    document.title = 'Cuídalo IA · Monitor'
    void cargar()
    const t = setInterval(() => void cargar(), 30000)
    const r = setInterval(() => setReloj(Date.now()), 1000)
    return () => { clearInterval(t); clearInterval(r) }
  }, [cargar])

  // Pantalla siempre encendida
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    const pedir = async () => { try { lock = await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinel> } }).wakeLock?.request('screen') ?? null } catch { /* */ } }
    void pedir()
    const vis = () => { if (document.visibilityState === 'visible') void pedir() }
    document.addEventListener('visibilitychange', vis)
    return () => { document.removeEventListener('visibilitychange', vis); void lock?.release().catch(() => {}) }
  }, [])

  useEffect(() => {
    if (!caja.current || mapa.current) return
    const m = L.map(caja.current, { zoomControl: true }).setView([7.5, -66.2], 6)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m)
    capa.current = L.layerGroup().addTo(m)
    mapa.current = m
    return () => { m.remove(); mapa.current = null }
  }, [d != null])

  useEffect(() => {
    const m = mapa.current, g = capa.current
    if (!m || !g || !d) return
    g.clearLayers()
    const ahora = Date.now()
    const puntos: L.LatLng[] = []
    for (const u of d.unidades) {
      if (u.lat == null || u.lng == null) continue
      const est = estadoUnidad(u, ahora)
      const sos = d.alertas.find((a) => a.activo_id === u.id && TIPOS_ALERTA[a.tipo]?.emergencia)
      const ll = L.latLng(u.lat, u.lng)
      L.marker(ll, {
        zIndexOffset: sos ? 1000 : est === 'fuera' ? -100 : 0,
        icon: L.divIcon({ className: `marca-vehiculo${sos ? ' emergencia' : ''}`, html: `<span style="background:${COLOR[est]}">${sos ? TIPOS_ALERTA[sos.tipo].icono + ' ' : ''}${esc(u.codigo)}</span>` }),
      }).bindTooltip(`${esc(u.codigo)} · ${TEXTO[est]}${u.conductor && u.en_viaje ? ` · ${esc(u.conductor)}` : ''} · ${hace(u.ts, ahora)}`).addTo(g)
      puntos.push(ll)
    }
    for (const a of d.alertas) {
      if (a.lat == null || a.lng == null || d.unidades.some((u) => u.id === a.activo_id && u.lat != null)) continue
      const ll = L.latLng(a.lat, a.lng)
      L.marker(ll, { zIndexOffset: 1000, icon: L.divIcon({ className: 'marca-vehiculo emergencia', html: `<span>${TIPOS_ALERTA[a.tipo]?.icono ?? '!'} ${esc(TIPOS_ALERTA[a.tipo]?.nombre)}</span>` }) }).addTo(g)
      puntos.push(ll)
    }
    // Encuadra al abrir y cada vez que entra una emergencia; si no, respeta el zoom que dejaron
    const conAlerta = d.alertas.length > 0
    if (puntos.length && (!encuadrado.current || conAlerta)) {
      if (conAlerta) {
        const a = d.alertas.find((x) => x.lat != null)
        const u = d.unidades.find((x) => x.id === d.alertas[0].activo_id && x.lat != null)
        const c = u ? L.latLng(u.lat!, u.lng!) : a ? L.latLng(a.lat!, a.lng!) : null
        if (c) m.setView(c, 13)
      } else if (puntos.length === 1) m.setView(puntos[0], 12)
      else m.fitBounds(L.latLngBounds(puntos), { padding: [60, 60], maxZoom: 13 })
      encuadrado.current = true
    }
  }, [d])

  if (error && !d) {
    return <div className="monitor-error"><h1>Cuídalo IA · Monitor</h1><p>{error}</p></div>
  }
  const ahora = reloj
  const conteo = (est: keyof typeof COLOR) => d?.unidades.filter((u) => estadoUnidad(u, ahora) === est).length ?? 0
  const orden = { moviendo: 0, detenido: 1, sin_senal: 2, fuera: 3 }
  const lista = [...(d?.unidades ?? [])].sort((a, b) => orden[estadoUnidad(a, ahora)] - orden[estadoUnidad(b, ahora)] || a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))

  return (
    <div className="monitor">
      <header>
        <div><b>{d?.empresa ?? '…'}</b> <span className="sec">· {d?.pantalla}</span></div>
        <div className="monitor-conteo">
          {(['moviendo', 'detenido', 'sin_senal', 'fuera'] as const).map((k) => <span key={k}><i style={{ background: COLOR[k] }} /> {TEXTO[k]} <b>{conteo(k)}</b></span>)}
        </div>
        <div className="monitor-reloj">{new Date(reloj).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Caracas' })}
          <button className="chico" onClick={() => void document.documentElement.requestFullscreen?.()}>Pantalla completa</button>
        </div>
      </header>
      {d && d.alertas.length > 0 && (
        <div className="alerta-emergencia monitor-alerta" role="alert">
          {d.alertas.map((a) => {
            const u = d.unidades.find((x) => x.id === a.activo_id)
            return <span key={a.id}>{TIPOS_ALERTA[a.tipo]?.icono} <b>{TIPOS_ALERTA[a.tipo]?.nombre ?? a.tipo}</b> · {u?.codigo ?? 'sin vehículo'}{a.conductor ? ` · ${a.conductor}` : ''} · {hace(a.ts, ahora)}</span>
          })}
        </div>
      )}
      <div className="monitor-cuerpo">
        <div ref={caja} className="monitor-mapa" />
        <aside>
          {lista.map((u) => {
            const est = estadoUnidad(u, ahora)
            const sos = d?.alertas.some((a) => a.activo_id === u.id && TIPOS_ALERTA[a.tipo]?.emergencia)
            return (
              <div key={u.id} className={`monitor-unidad${sos ? ' sos' : ''}`} onClick={() => u.lat != null && mapa.current?.setView([u.lat, u.lng!], 14)}>
                <i style={{ background: COLOR[est] }} />
                <div>
                  <b>{u.codigo}</b>{u.placa ? <span className="sec"> · {u.placa}</span> : null}
                  <div className="chico">{est === 'sin_senal' ? <b>Sin señal · ¿Traccar apagado?{u.ts ? ` · ${hace(u.ts, ahora)}` : ''}</b> : TEXTO[est]}{est === 'detenido' && u.ts && ahora - Date.parse(u.ts) > 8 * 60_000 ? ` · última ${hace(u.ts, ahora)}` : ''}{est === 'moviendo' && u.velocidad_kmh != null ? ` · ${Math.round(u.velocidad_kmh)} km/h` : ''}{u.en_viaje && u.conductor ? ` · ${u.conductor}` : ''}</div>
                  <div className="chico sec">{hace(u.ts, ahora)}</div>
                </div>
              </div>
            )
          })}
          {d && d.unidades.length === 0 && <p className="sec">No hay unidades con rastreo.</p>}
        </aside>
      </div>
      {error && <div className="monitor-pie">Sin conexión: {error}. Se reintenta solo.</div>}
    </div>
  )
}
