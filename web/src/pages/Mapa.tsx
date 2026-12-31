// Mapa de la flota (rastreo GPS, versión paga; Andrea, 31/dic/2026):
// dónde está cada vehículo con viaje abierto y el recorrido de cada viaje.
// Las posiciones no van en la copia local: se consultan con internet.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { supabase } from '../lib/supabase'
import { useEmpresa } from '../lib/empresa'
import { fechaHora } from '../lib/formato'
import type { Posicion, Viaje } from '../lib/tipos'
import { ErrorMsg, Pill, Vacio, mensajeError } from '../components/ui'
import { Bloqueado } from '../components/costoCompleto'
import { alertaViaje, TIPOS_ALERTA } from '../lib/calculos'
import { ListaAlertas, useAlertas } from '../components/alertas'
import type { Alerta } from '../lib/tipos'

// Centro de Venezuela
const VENEZUELA: L.LatLngExpression = [7.5, -66.2]

const fmt = (n: number | null | undefined, d = 0) => (n == null ? '—' : n.toLocaleString('es-VE', { maximumFractionDigits: d }))

export default function Mapa() {
  const e = useEmpresa()
  const caja = useRef<HTMLDivElement>(null)
  const mapa = useRef<L.Map | null>(null)
  const capa = useRef<L.LayerGroup | null>(null)
  const [ultimas, setUltimas] = useState<Posicion[]>([])
  const [ruta, setRuta] = useState<Posicion[] | null>(null)
  const [viajeVisto, setViajeVisto] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const { alertas: emergencias } = useAlertas(true, 20)
  const [alertaVista, setAlertaVista] = useState<Alerta | null>(null)
  // Los viajes los abre y cierra el chofer: se leen de la nube, no de la copia local
  const [viajes, setViajes] = useState<Viaje[]>(e.datos.viajes)
  const abiertos = useMemo(() => viajes.filter((v) => !v.fin), [viajes])
  const recientes = useMemo(() => [...viajes].sort((a, b) => b.inicio.localeCompare(a.inicio)).slice(0, 40), [viajes])
  const activo = (id: string) => e.datos.activos.find((a) => a.id === id)
  const conductor = (id: string) => e.datos.conductores.find((c) => c.id === id)
  const pago = e.tiene('gps')

  // Última posición de cada viaje abierto (una consulta por viaje: son pocos)
  const cargarUltimas = async () => {
    if (!pago || !navigator.onLine) return
    setCargando(true)
    try {
      const { data: vs, error: ev } = await supabase.from('flota_viajes').select('*').eq('empresa_id', e.empresa?.id ?? '').order('inicio', { ascending: false }).limit(60)
      if (ev) throw ev
      const lista = (vs ?? []) as Viaje[]
      setViajes(lista)
      const res = await Promise.all(
        lista.filter((v) => !v.fin).map(async (v) => {
          const { data, error: er } = await supabase.from('flota_posiciones').select('*').eq('viaje_id', v.id).order('ts', { ascending: false }).limit(1)
          if (er) throw er
          return (data ?? [])[0] as Posicion | undefined
        }),
      )
      setUltimas(res.filter((p): p is Posicion => !!p))
      setError(null)
    } catch (x) {
      setError(mensajeError(x))
    }
    setCargando(false)
  }
  useEffect(() => {
    void cargarUltimas()
    const t = setInterval(() => void cargarUltimas(), 60000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pago, e.empresa?.id])

  const verRuta = async (v: Viaje) => {
    setViajeVisto(v.id)
    setError(null)
    const todas: Posicion[] = []
    // De a 1000 (límite de cada consulta)
    for (let desde = 0; ; desde += 1000) {
      const { data, error: er } = await supabase.from('flota_posiciones').select('*').eq('viaje_id', v.id).order('ts').range(desde, desde + 999)
      if (er) return setError(mensajeError(er))
      todas.push(...((data ?? []) as Posicion[]))
      if ((data ?? []).length < 1000) break
    }
    setRuta(todas)
  }

  // Mapa (OpenStreetMap)
  useEffect(() => {
    if (!caja.current || mapa.current || !pago) return
    const m = L.map(caja.current, { zoomControl: true }).setView(VENEZUELA, 6)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m)
    capa.current = L.layerGroup().addTo(m)
    mapa.current = m
    return () => {
      m.remove()
      mapa.current = null
    }
  }, [pago])

  useEffect(() => {
    const m = mapa.current
    const g = capa.current
    if (!m || !g) return
    g.clearLayers()
    const puntos: L.LatLng[] = []
    if (ruta && ruta.length) {
      const linea = ruta.map((p) => L.latLng(p.lat, p.lng))
      L.polyline(linea, { color: '#0b6bcb', weight: 4, opacity: 0.85 }).addTo(g)
      L.circleMarker(linea[0], { radius: 6, color: '#1f8a4c', fillOpacity: 1 }).bindTooltip('Inicio').addTo(g)
      L.circleMarker(linea[linea.length - 1], { radius: 6, color: '#c62828', fillOpacity: 1 }).bindTooltip('Última posición').addTo(g)
      puntos.push(...linea)
    } else {
      for (const p of ultimas) {
        const a = activo(p.activo_id)
        const v = abiertos.find((x) => x.id === p.viaje_id)
        const c = v ? conductor(v.conductor_id) : undefined
        const ll = L.latLng(p.lat, p.lng)
        L.marker(ll, {
          icon: L.divIcon({ className: 'marca-vehiculo', html: `<span>${(a?.codigo ?? '?').replace(/[<>&"]/g, '')}</span>`, iconSize: undefined }),
        })
          .bindPopup(`<b>${(a?.codigo ?? '').replace(/[<>&"]/g, '')}</b><br>${(c?.nombre ?? '').replace(/[<>&"]/g, '')}<br>${fechaHora(p.ts)}${p.velocidad_kmh != null ? ` · ${Math.round(p.velocidad_kmh)} km/h` : ''}`)
          .addTo(g)
        puntos.push(ll)
      }
    }
    for (const a of alertaVista ? [alertaVista] : ruta ? [] : emergencias) {
      if (a.lat == null || a.lng == null) continue
      const ll = L.latLng(a.lat, a.lng)
      const t = TIPOS_ALERTA[a.tipo]
      L.marker(ll, { icon: L.divIcon({ className: 'marca-vehiculo', html: `<span style="background:${t?.emergencia ? '#c62828' : '#e08a00'}">${t?.icono ?? '!'} ${(t?.nombre ?? '').replace(/[<>&"]/g, '')}</span>` }) })
        .bindPopup(`<b>${(t?.nombre ?? '').replace(/[<>&"]/g, '')}</b><br>${fechaHora(a.ts)}`).addTo(g)
      if (alertaVista) puntos.splice(0, puntos.length, ll)
      else puntos.push(ll)
    }
    if (puntos.length === 1) m.setView(puntos[0], alertaVista ? 15 : 13)
    else if (puntos.length > 1) m.fitBounds(L.latLngBounds(puntos), { padding: [30, 30] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruta, ultimas, emergencias, alertaVista])

  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="titulo-pagina">
        <div>
          <h1>Mapa</h1>
          <div className="sec chico">Vehículos con viaje abierto (se actualiza cada minuto) y el recorrido de cada viaje. <Link to={`/e/${e.empresa?.id}/conductores`}>Conductores y asignación</Link></div>
        </div>
        {(ruta || alertaVista) && <button onClick={() => { setRuta(null); setViajeVisto(null); setAlertaVista(null) }}>Ver todos los vehículos</button>}
      </div>
      <Bloqueado que="El rastreo GPS con el teléfono del chofer" funcion="gps">
        <div className="tarjeta" style={{ padding: 0, overflow: 'hidden' }}>
          <div ref={caja} style={{ height: 'min(60vh, 520px)', width: '100%' }} />
        </div>
        {!navigator.onLine && <div className="aviso alerta">El mapa necesita internet.</div>}
        {cargando && <span className="sec chico">Buscando posiciones…</span>}
        {!ruta && abiertos.length > 0 && ultimas.length === 0 && !cargando && <div className="aviso">Hay viajes abiertos, pero todavía no llegan posiciones. Revisa que el chofer tenga Traccar encendido con su código.</div>}
        <ErrorMsg error={error} />
        <ListaAlertas onVer={(a) => { setRuta(null); setViajeVisto(null); setAlertaVista(a); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
        <section className="tarjeta pila">
          <h2>Viajes</h2>
          {recientes.length === 0 ? (
            <Vacio>Todavía no hay viajes. Asigna conductores a los vehículos y mándales su enlace.</Vacio>
          ) : (
            <div className="tabla-wrap">
              <table>
                <thead><tr><th>Vehículo</th><th>Conductor</th><th>Inicio</th><th>Fin</th><th className="num">Por odómetro</th><th className="num">Por GPS</th><th className="num">Conducción</th><th /></tr></thead>
                <tbody>
                  {recientes.map((v) => {
                    const a = activo(v.activo_id)
                    const recorrido = v.lectura_fin != null && v.lectura_inicio != null ? v.lectura_fin - v.lectura_inicio : null
                    const alerta = alertaViaje(v, new Date())
                    const unidad = a?.medidor === 'horas' ? 'h' : 'km'
                    return (
                      <tr key={v.id} className={viajeVisto === v.id ? 'fila-activa' : undefined}>
                        <td><b>{a?.codigo ?? '—'}</b></td>
                        <td>{conductor(v.conductor_id)?.nombre ?? '—'}</td>
                        <td className="chico">{fechaHora(v.inicio)}</td>
                        <td className="chico">{v.fin ? fechaHora(v.fin) : <Pill tono={alerta ? 'alerta' : 'ok'}>{alerta ?? 'En curso'}</Pill>}</td>
                        <td className="num">{recorrido != null ? `${fmt(recorrido, 1)} ${unidad}` : '—'}</td>
                        <td className="num">{v.fin || v.km_gps ? `${fmt(v.km_gps, 1)} km` : '—'}<div className="sec chico">{v.puntos} puntos</div></td>
                        <td className="num">
                          {v.conduccion && v.km_gps > 0 ? (
                            <span title={`Máxima ${v.conduccion.max_kmh} km/h (límite ${v.conduccion.limite_kmh}) · ${v.conduccion.min_exceso} min en exceso · ${v.conduccion.frenadas} frenadas y ${v.conduccion.aceleraciones} aceleraciones bruscas · ${v.conduccion.min_detenido} min detenido · ${v.conduccion.km_noche} km de noche`}>
                              <Pill tono={v.conduccion.calificacion >= 85 ? 'ok' : v.conduccion.calificacion >= 65 ? 'alerta' : 'critico'}>{v.conduccion.calificacion}/100</Pill>
                              <div className="sec chico">máx {v.conduccion.max_kmh} km/h</div>
                            </span>
                          ) : '—'}
                        </td>
                        <td><button className="chico" disabled={!v.puntos} onClick={() => void verRuta(v)}>Ver recorrido</button></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <span className="sec chico">Solo se guardan posiciones con el viaje abierto. Las posiciones se borran a los 90 días; el resumen del viaje se queda. Si el GPS y el odómetro difieren mucho, revisa el odómetro o la señal del teléfono.</span>
        </section>
      </Bloqueado>
    </div>
  )
}
