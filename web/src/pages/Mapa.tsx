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
import type { EventoConduccionGuardado, Posicion, Viaje } from '../lib/tipos'
import { Campo, ErrorMsg, Modal, Pill, Vacio, mensajeError, num } from '../components/ui'
import { Bloqueado } from '../components/costoCompleto'
import { alertaViaje, TIPOS_ALERTA, compararOdometroGps, kmDeRuta } from '../lib/calculos'
import { hoyISO } from '../lib/formato'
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
  const [maniobras, setManiobras] = useState<EventoConduccionGuardado[]>([])
  // Recorrido de un vehículo por fecha y hora
  const [dia, setDia] = useState({ activo: '', fecha: hoyISO(), desde: '00:00', hasta: '23:59' })
  const [resumenRuta, setResumenRuta] = useState<string | null>(null)
  const [kmVivo, setKmVivo] = useState<Record<string, number>>({})
  const [corregir, setCorregir] = useState<Viaje | null>(null)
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
      const desde30 = new Date(Date.now() - 30 * 86400000).toISOString()
      const { data: vs, error: ev } = await supabase.from('flota_viajes').select('*').eq('empresa_id', e.empresa?.id ?? '')
        .or(`inicio.gte.${desde30},fin.is.null`).order('inicio', { ascending: false }).limit(500)
      if (ev) throw ev
      const lista = (vs ?? []) as Viaje[]
      setViajes(lista)
      // Km por GPS de los viajes abiertos, hasta ahora
      const vivos = await Promise.all(lista.filter((v) => !v.fin).map(async (v) => [v.id, Number((await supabase.rpc('flota_km_gps', { p_viaje: v.id })).data ?? 0)] as const))
      setKmVivo(Object.fromEntries(vivos))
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

  /** Posiciones de unos viajes entre dos momentos, de a 1000 (límite de cada consulta). */
  const bajarPosiciones = async (ids: string[], desde?: string, hasta?: string): Promise<Posicion[] | null> => {
    const todas: Posicion[] = []
    for (let i = 0; ; i += 1000) {
      let q = supabase.from('flota_posiciones').select('*').in('viaje_id', ids).order('ts').range(i, i + 999)
      if (desde) q = q.gte('ts', desde)
      if (hasta) q = q.lte('ts', hasta)
      const { data, error: er } = await q
      if (er) { setError(mensajeError(er)); return null }
      todas.push(...((data ?? []) as Posicion[]))
      if ((data ?? []).length < 1000) return todas
    }
  }

  const verRuta = async (v: Viaje) => {
    setViajeVisto(v.id)
    setAlertaVista(null)
    setError(null)
    const todas = await bajarPosiciones([v.id])
    if (!todas) return
    const { data: evs } = await supabase.from('flota_eventos_conduccion').select('*').eq('viaje_id', v.id).order('ts')
    setManiobras((evs ?? []) as EventoConduccionGuardado[])
    const a = activo(v.activo_id)
    setResumenRuta(`${a?.codigo ?? ''} · ${conductor(v.conductor_id)?.nombre ?? ''} · ${fechaHora(v.inicio)} → ${v.fin ? fechaHora(v.fin) : 'en curso'} · ${todas.length} posiciones · ${kmDeRuta(todas).toLocaleString('es-VE')} km por GPS`)
    setRuta(todas)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Recorrido de un vehículo en una fecha (hora de Venezuela)
  const verDia = async () => {
    if (!dia.activo) return setError('Elige el vehículo.')
    setError(null)
    setViajeVisto(null)
    setAlertaVista(null)
    setManiobras([])
    const desde = new Date(`${dia.fecha}T${dia.desde || '00:00'}:00-04:00`).toISOString()
    const hasta = new Date(`${dia.fecha}T${dia.hasta || '23:59'}:59-04:00`).toISOString()
    const { data: vs, error: er } = await supabase.from('flota_viajes').select('*').eq('activo_id', dia.activo).lte('inicio', hasta).or(`fin.is.null,fin.gte.${desde}`)
    if (er) return setError(mensajeError(er))
    const lista = (vs ?? []) as Viaje[]
    const a = activo(dia.activo)
    if (!lista.length) { setRuta([]); setResumenRuta(`${a?.codigo ?? ''}: sin viajes en ese horario.`); return }
    const todas = await bajarPosiciones(lista.map((v) => v.id), desde, hasta)
    if (!todas) return
    setResumenRuta(`${a?.codigo ?? ''} · ${dia.fecha.split('-').reverse().join('/')} de ${dia.desde} a ${dia.hasta} · ${lista.length} ${lista.length === 1 ? 'viaje' : 'viajes'} · ${todas.length} posiciones · ${kmDeRuta(todas).toLocaleString('es-VE')} km por GPS`)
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
      const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Caracas' })
      const colores = ['#0b6bcb', '#7b1fa2', '#00897b', '#ef6c00']
      const porViaje = new Map<string, Posicion[]>()
      for (const p of ruta) porViaje.set(p.viaje_id, [...(porViaje.get(p.viaje_id) ?? []), p])
      ;[...porViaje.values()].forEach((ps, i) => {
        const linea = ps.map((p) => L.latLng(p.lat, p.lng))
        L.polyline(linea, { color: colores[i % colores.length], weight: 4, opacity: 0.85 }).addTo(g)
        // Un punto cada 15 min con la hora y la velocidad
        let ultimaMarca = 0
        for (const p of ps) {
          const t = Date.parse(p.ts)
          if (t - ultimaMarca < 15 * 60000) continue
          ultimaMarca = t
          L.circleMarker([p.lat, p.lng], { radius: 4, color: colores[i % colores.length], fillColor: '#fff', fillOpacity: 1, weight: 2 })
            .bindTooltip(`${hora(p.ts)}${p.velocidad_kmh != null ? ` · ${Math.round(p.velocidad_kmh)} km/h` : ''}`).addTo(g)
        }
        L.circleMarker(linea[0], { radius: 7, color: '#1f8a4c', fillOpacity: 1 }).bindTooltip(`Inicio ${hora(ps[0].ts)}`, { permanent: true, direction: 'top' }).addTo(g)
        L.circleMarker(linea[linea.length - 1], { radius: 7, color: '#c62828', fillOpacity: 1 }).bindTooltip(`${hora(ps[ps.length - 1].ts)}`, { permanent: true, direction: 'top' }).addTo(g)
        puntos.push(...linea)
      })
      // Maniobras bruscas que vio el tablero del chofer
      for (const ev of maniobras) {
        if (ev.lat == null || ev.lng == null) continue
        const nombre = ev.tipo === 'frenada' ? 'Frenada' : ev.tipo === 'aceleracion' ? 'Aceleración' : 'Curva'
        const detalle = ev.tipo === 'curva' ? `${fmt(ev.intensidad, 2)} g a ${ev.vel_ini} km/h` : `${ev.vel_ini} → ${ev.vel_fin} km/h en ${fmt(ev.segundos, 1)} s`
        L.circleMarker([ev.lat, ev.lng], { radius: 6, color: ev.severa ? '#c62828' : '#e08a00', fillColor: ev.severa ? '#c62828' : '#e08a00', fillOpacity: 0.9, weight: 2 })
          .bindTooltip(`${nombre} ${ev.severa ? 'muy brusca' : 'brusca'} · ${hora(ev.ts)} · ${detalle}`).addTo(g)
      }
    } else {
      for (const p of ultimas) {
        const a = activo(p.activo_id)
        const v = abiertos.find((x) => x.id === p.viaje_id)
        const c = v ? conductor(v.conductor_id) : undefined
        const ll = L.latLng(p.lat, p.lng)
        const sos = emergencias.find((x) => x.activo_id === p.activo_id && TIPOS_ALERTA[x.tipo]?.emergencia)
        L.marker(ll, {
          zIndexOffset: sos ? 1000 : 0,
          icon: L.divIcon({ className: `marca-vehiculo${sos ? ' emergencia' : ''}`, html: `<span>${sos ? `${TIPOS_ALERTA[sos.tipo].icono} ` : ''}${(a?.codigo ?? '?').replace(/[<>&"]/g, '')}</span>`, iconSize: undefined }),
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
      L.marker(ll, { zIndexOffset: t?.emergencia ? 900 : 0, icon: L.divIcon({ className: `marca-vehiculo${t?.emergencia && a.estado === 'abierta' ? ' emergencia' : ''}`, html: `<span style="background:${t?.emergencia ? '#c62828' : '#e08a00'}">${t?.icono ?? '!'} ${(t?.nombre ?? '').replace(/[<>&"]/g, '')}</span>` }) })
        .bindPopup(`<b>${(t?.nombre ?? '').replace(/[<>&"]/g, '')}</b><br>${fechaHora(a.ts)}`).addTo(g)
      if (alertaVista) puntos.splice(0, puntos.length, ll)
      else puntos.push(ll)
    }
    if (puntos.length === 1) m.setView(puntos[0], alertaVista ? 15 : 13)
    else if (puntos.length > 1) m.fitBounds(L.latLngBounds(puntos), { padding: [30, 30] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruta, ultimas, emergencias, alertaVista, maniobras])

  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="titulo-pagina">
        <div>
          <h1>Mapa</h1>
          <div className="sec chico">Vehículos con viaje abierto (se actualiza cada minuto) y el recorrido de cada viaje. <Link to={`/e/${e.empresa?.id}/conductores`}>Operadores y asignación del día</Link></div>
        </div>
        {(ruta || alertaVista) && <button onClick={() => { setRuta(null); setViajeVisto(null); setAlertaVista(null); setResumenRuta(null) }}>Ver todos los vehículos</button>}
      </div>
      <Bloqueado que="El rastreo GPS con el teléfono del operador" funcion="gps">
        <section className="tarjeta fila" style={{ alignItems: 'flex-end' }}>
          <label className="campo"><span>Recorrido de</span>
            <select value={dia.activo} onChange={(x) => setDia({ ...dia, activo: x.target.value })}>
              <option value="">Elige el vehículo</option>
              {e.datos.activos.filter((a) => a.activo && a.es_movil !== false).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true })).map((a) => <option key={a.id} value={a.id}>{a.codigo}</option>)}
            </select>
          </label>
          <label className="campo"><span>Fecha</span><input type="date" value={dia.fecha} onChange={(x) => setDia({ ...dia, fecha: x.target.value })} /></label>
          <label className="campo"><span>Desde</span><input type="time" value={dia.desde} onChange={(x) => setDia({ ...dia, desde: x.target.value })} /></label>
          <label className="campo"><span>Hasta</span><input type="time" value={dia.hasta} onChange={(x) => setDia({ ...dia, hasta: x.target.value })} /></label>
          <button className="primario" onClick={() => void verDia()}>Ver recorrido</button>
        </section>
        {resumenRuta && ruta && <div className="aviso" role="status">{resumenRuta}. Pasa el dedo o el ratón por los puntos para ver la hora y la velocidad.</div>}
        <div className="tarjeta" style={{ padding: 0, overflow: 'hidden' }}>
          <div ref={caja} style={{ height: 'min(60vh, 520px)', width: '100%' }} />
        </div>
        {!navigator.onLine && <div className="aviso alerta">El mapa necesita internet.</div>}
        {cargando && <span className="sec chico">Buscando posiciones…</span>}
        {!ruta && abiertos.length > 0 && ultimas.length === 0 && !cargando && <div className="aviso">Hay viajes abiertos, pero todavía no llegan posiciones. Revisa que el operador tenga Traccar encendido con su código.</div>}
        <ErrorMsg error={error} />
        <ComparativaKm viajes={viajes} />
        {e.esAdminEmpresa && <PantallasMonitoreo />}
        {corregir && (
          <CorregirViaje viaje={corregir} medidor={activo(corregir.activo_id)?.medidor ?? 'km'} codigo={activo(corregir.activo_id)?.codigo ?? ''}
            onCerrar={() => setCorregir(null)}
            onListo={() => { setCorregir(null); void cargarUltimas(); void e.sincronizarAhora() }} />
        )}
        <ListaAlertas onVer={(a) => { setRuta(null); setViajeVisto(null); setAlertaVista(a); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
        <section className="tarjeta pila">
          <h2>Viajes</h2>
          {recientes.length === 0 ? (
            <Vacio>Todavía no hay viajes. Asigna conductores a los vehículos y mándales su enlace.</Vacio>
          ) : (
            <div className="tabla-wrap">
              <table>
                <thead><tr><th>Vehículo</th><th>Conductor</th><th>Inicio</th><th>Fin</th><th className="num">Por odómetro</th><th className="num">Por GPS</th><th className="num" title="(GPS − odómetro) ÷ odómetro">Diferencia</th><th className="num">Conducción</th><th /></tr></thead>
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
                        <td className="num">
                          {recorrido != null ? `${fmt(recorrido, 1)} ${unidad}` : '—'}
                          {(v.diferencia_inicio != null || v.diferencia_horas_inicio != null) && (
                            <div className="chico" style={{ color: 'var(--alerta, #b45309)' }} title="La lectura del inicio no coincidió con la última registrada del equipo: alguien lo usó sin registrar o se escribió mal.">
                              ⚠ no coincidió{v.diferencia_inicio != null ? ` ${v.diferencia_inicio > 0 ? '+' : ''}${fmt(v.diferencia_inicio, 1)} ${unidad}` : ''}{v.diferencia_horas_inicio != null ? ` ${v.diferencia_horas_inicio > 0 ? '+' : ''}${fmt(v.diferencia_horas_inicio, 1)} h` : ''}
                            </div>
                          )}
                          {(v.correcciones?.length ?? 0) > 0 && <div className="sec chico" title={v.correcciones!.map((c) => `${fechaHora(c.at)}: ${c.motivo}`).join('\n')}>corregido</div>}
                          {e.esAdminEmpresa && <div><button className="chico" onClick={() => setCorregir(v)}>Corregir</button></div>}
                        </td>
                        <td className="num">{v.fin ? `${fmt(v.km_gps, 1)} km` : kmVivo[v.id] != null ? `${fmt(kmVivo[v.id], 1)} km hasta ahora` : '—'}<div className="sec chico">{v.puntos} puntos</div></td>
                        <td className="num">
                          {(() => {
                            const c = compararOdometroGps([v])
                            if (c.diferenciaPct == null) return '—'
                            return <Pill tono={c.estado === 'ok' ? 'ok' : c.estado === 'revisar' ? 'alerta' : 'critico'}>{c.diferenciaPct > 0 ? '+' : ''}{fmt(c.diferenciaPct, 1)} %</Pill>
                          })()}
                        </td>
                        <td className="num">
                          {v.conduccion && v.km_gps > 0 ? (
                            <span title={`Máxima ${v.conduccion.max_kmh} km/h (límite ${v.conduccion.limite_kmh}) · ${v.conduccion.min_exceso} min en exceso · ${v.conduccion.frenadas} frenadas, ${v.conduccion.aceleraciones} aceleraciones${v.conduccion.curvas != null ? ` y ${v.conduccion.curvas} curvas` : ''} bruscas${v.conduccion.severas ? ` (${v.conduccion.severas} muy bruscas)` : ''} · ${v.conduccion.tablero_pct != null ? `tablero encendido ${v.conduccion.tablero_pct} % del viaje · ` : ''} ${v.conduccion.min_detenido} min detenido · ${v.conduccion.km_noche} km de noche`}>
                              <Pill tono={v.conduccion.calificacion >= 85 ? 'ok' : v.conduccion.calificacion >= 65 ? 'alerta' : 'critico'}>{v.conduccion.calificacion}/100</Pill>
                              <div className="sec chico">máx {v.conduccion.max_kmh} km/h</div>
                              {v.conduccion.tablero_pct != null && <div className={`chico ${v.conduccion.tablero_pct < 80 ? 'alerta-texto' : 'sec'}`}>tablero {v.conduccion.tablero_pct} %</div>}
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

/** Odómetro contra GPS por vehículo, últimos 30 días (viajes cerrados). */
function ComparativaKm({ viajes }: { viajes: Viaje[] }) {
  const e = useEmpresa()
  const desde = new Date(Date.now() - 30 * 86400000).toISOString()
  const filas = e.datos.activos
    .map((a) => ({ a, c: compararOdometroGps(viajes.filter((v) => v.activo_id === a.id && v.inicio >= desde)) }))
    .filter((x) => x.c.viajes > 0)
    .sort((x, y) => x.a.codigo.localeCompare(y.a.codigo, 'es', { numeric: true }))
  if (!filas.length) return null
  return (
    <section className="tarjeta pila">
      <h2>Odómetro contra GPS · últimos 30 días</h2>
      <div className="tabla-wrap">
        <table>
          <thead><tr><th>Vehículo</th><th className="num">Viajes</th><th className="num">Km por odómetro</th><th className="num">Km por GPS</th><th className="num">Diferencia</th><th /></tr></thead>
          <tbody>
            {filas.map(({ a, c }) => (
              <tr key={a.id}>
                <td><b>{a.codigo}</b></td>
                <td className="num">{c.viajes}</td>
                <td className="num">{fmt(c.odometro, 1)}</td>
                <td className="num">{fmt(c.gps, 1)}</td>
                <td className="num">{c.diferenciaPct == null ? '—' : <Pill tono={c.estado === 'ok' ? 'ok' : c.estado === 'revisar' ? 'alerta' : 'critico'}>{c.diferenciaPct > 0 ? '+' : ''}{fmt(c.diferenciaPct, 1)} %</Pill>}</td>
                <td className="chico sec">{c.estado === 'ok' ? 'Coinciden' : c.estado === 'revisar' ? 'Revisar' : c.estado === 'mal' ? 'No cuadran' : 'Sin lecturas'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <span className="sec chico">
        Lo normal es que el GPS dé un poco menos que el odómetro (une los puntos en línea recta y corta las curvas): hasta 5 % coinciden. Entre 5 y 15 %, revisar.
        Más de 15 %: una lectura del odómetro mal anotada, Traccar apagado o sin señal en parte del viaje, o el odómetro del vehículo descalibrado
        (por ejemplo, con cauchos de otra medida).
      </span>
    </section>
  )
}

interface Pantalla { id: string; nombre: string; token: string; activo: boolean; created_at: string; ultimo_uso_at: string | null }

/** Enlaces para un televisor o monitor de la oficina (0179). Solo el administrador de la empresa. */
function PantallasMonitoreo() {
  const e = useEmpresa()
  const [lista, setLista] = useState<Pantalla[]>([])
  const [nombre, setNombre] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)
  const cargar = async () => {
    const { data, error: er } = await supabase.from('flota_monitores').select('id,nombre,token,activo,created_at,ultimo_uso_at').eq('empresa_id', e.empresa?.id ?? '').eq('activo', true).order('created_at')
    if (er) setMsg(mensajeError(er))
    else setLista((data ?? []) as Pantalla[])
  }
  useEffect(() => { if (e.online) void cargar() }, [e.empresa?.id, e.online])
  const enlace = (t: string) => `${location.origin}/monitor/${t}`
  const crear = async () => {
    if (!nombre.trim()) return setMsg('Ponle un nombre, por ejemplo "TV de la oficina".')
    const { error: er } = await supabase.rpc('flota_crear_monitor', { p_empresa: e.empresa?.id, p_nombre: nombre })
    if (er) return setMsg(mensajeError(er))
    setNombre(''); setMsg(null); await cargar()
  }
  const quitar = async (p: Pantalla) => {
    if (!confirm(`¿Quitar "${p.nombre}"? Esa pantalla deja de ver las unidades al momento.`)) return
    const { error: er } = await supabase.rpc('flota_revocar_monitor', { p_monitor: p.id })
    if (er) return setMsg(mensajeError(er))
    await cargar()
  }
  const copiar = async (t: string) => {
    try { await navigator.clipboard.writeText(enlace(t)); setCopiado(t); setTimeout(() => setCopiado(null), 2000) } catch { prompt('Copia el enlace:', enlace(t)) }
  }
  return (
    <section className="tarjeta pila">
      <h2>Pantallas de monitoreo</h2>
      <span className="sec chico">
        Un enlace para un televisor o monitor de la oficina: muestra todas las unidades en el mapa, se actualiza cada 30 segundos y hace
        parpadear la unidad con una emergencia. No pide usuario: quien tenga el enlace ve dónde están tus unidades, así que úsalo solo
        en pantallas de tu empresa y quítalo si se comparte por error.
      </span>
      {lista.length > 0 && (
        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Pantalla</th><th>Último uso</th><th /></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.nombre}</b><div className="sec chico mono" style={{ wordBreak: 'break-all' }}>{enlace(p.token)}</div></td>
                  <td className="chico">{p.ultimo_uso_at ? fechaHora(p.ultimo_uso_at) : 'Sin usar'}</td>
                  <td className="fila" style={{ gap: 4 }}>
                    <a className="boton chico primario" href={enlace(p.token)} target="_blank" rel="noreferrer">Abrir</a>
                    <button className="chico" onClick={() => void copiar(p.token)}>{copiado === p.token ? '✓ Copiado' : 'Copiar enlace'}</button>
                    <button className="chico" onClick={() => void quitar(p)}>Quitar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="fila" style={{ alignItems: 'flex-end' }}>
        <label className="campo"><span>Nueva pantalla</span><input value={nombre} onChange={(x) => setNombre(x.target.value)} placeholder="TV de la oficina" maxLength={80} /></label>
        <button className="primario" disabled={!e.online} onClick={() => void crear()}>Crear enlace</button>
      </div>
      <ErrorMsg error={msg} />
    </section>
  )
}

/** El administrador corrige el odómetro u horómetro que anotó el chofer (0185). */
function CorregirViaje({ viaje, medidor, codigo, onCerrar, onListo }: { viaje: Viaje; medidor: string; codigo: string; onCerrar: () => void; onListo: () => void }) {
  const [inicio, setInicio] = useState(viaje.lectura_inicio?.toString() ?? '')
  const [fin, setFin] = useState(viaje.lectura_fin?.toString() ?? '')
  // Equipo con los dos medidores: también el horómetro (0190)
  const ambos = medidor === 'km_horas' && viaje.horas_inicio != null
  const [hIni, setHIni] = useState(viaje.horas_inicio?.toString() ?? '')
  const [hFin, setHFin] = useState(viaje.horas_fin?.toString() ?? '')
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const nombre = medidor === 'horas' ? 'Horómetro' : 'Odómetro'
  const unidad = medidor === 'horas' ? 'h' : 'km'
  const ni = num(inicio)
  const nf = viaje.fin ? num(fin) : null
  const recorrido = ni != null && nf != null ? nf - ni : null
  const hi = ambos ? num(hIni) : null
  const hf = ambos && viaje.fin ? num(hFin) : null
  const horasDif = hi != null && hf != null ? hf - hi : null
  const listo = ni != null && (!viaje.fin || nf != null) && motivo.trim().length >= 5 && (recorrido == null || recorrido >= 0)
    && (!ambos || (hi != null && (!viaje.fin || hf != null) && (horasDif == null || horasDif >= 0)))
  const guardar = async () => {
    setEnviando(true)
    setError(null)
    const { error: x } = await supabase.rpc('flota_corregir_viaje', { p_viaje: viaje.id, p_inicio: ni, p_fin: nf, p_motivo: motivo.trim(), p_horas_inicio: hi, p_horas_fin: hf })
    setEnviando(false)
    if (x) setError(mensajeError(x))
    else onListo()
  }
  return (
    <Modal abierto titulo={`Corregir lecturas · ${codigo}`} onCerrar={onCerrar}
      pie={<><button onClick={onCerrar}>Cancelar</button><button className="primario" disabled={!listo || enviando} onClick={() => void guardar()}>Guardar corrección</button></>}>
      <div className="pila">
        <span className="chico">Viaje del {fechaHora(viaje.inicio)}{viaje.fin ? ` al ${fechaHora(viaje.fin)}` : ' (en curso)'}. Se corrigen también las lecturas que dejó en el registro del vehículo, y su lectura actual pasa a ser la más alta que quede.</span>
        <Campo etiqueta={`${nombre} al iniciar`}><input inputMode="decimal" value={inicio} onChange={(x) => setInicio(x.target.value)} /></Campo>
        {viaje.fin
          ? <Campo etiqueta={`${nombre} al terminar`}><input inputMode="decimal" value={fin} onChange={(x) => setFin(x.target.value)} /></Campo>
          : <span className="chico sec">El viaje sigue abierto: la lectura final la pone el operador al terminarlo.</span>}
        {recorrido != null && <span className={recorrido < 0 ? 'aviso alerta chico' : 'chico'}>{recorrido < 0 ? 'La final no puede ser menor que la del inicio.' : `Recorrido: ${fmt(recorrido, 1)} ${unidad} (GPS: ${fmt(viaje.km_gps, 1)} km)`}</span>}
        {ambos && <Campo etiqueta="Horómetro al iniciar"><input inputMode="decimal" value={hIni} onChange={(x) => setHIni(x.target.value)} /></Campo>}
        {ambos && viaje.fin && <Campo etiqueta="Horómetro al terminar"><input inputMode="decimal" value={hFin} onChange={(x) => setHFin(x.target.value)} /></Campo>}
        {horasDif != null && <span className={horasDif < 0 ? 'aviso alerta chico' : 'chico'}>{horasDif < 0 ? 'El horómetro final no puede ser menor que el del inicio.' : `Horas: ${fmt(horasDif, 1)} h${recorrido != null && horasDif > 0 ? ` · ${fmt(recorrido / horasDif, 1)} km por hora` : ''}`}</span>}
        <Campo etiqueta="Motivo"><input value={motivo} onChange={(x) => setMotivo(x.target.value)} placeholder="Ej.: el operador anotó un número de más" /></Campo>
        {(viaje.correcciones?.length ?? 0) > 0 && (
          <div className="chico sec">
            Correcciones anteriores:
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              {viaje.correcciones!.map((c, i) => <li key={i}>{fechaHora(c.at)} · {fmt(c.antes.inicio, 1)}–{fmt(c.antes.fin, 1)} → {fmt(c.despues.inicio, 1)}–{fmt(c.despues.fin, 1)} · {c.motivo}</li>)}
            </ul>
          </div>
        )}
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}
