// Alertas de emergencia y conducción en la app de la empresa (0178).
// Se consultan con internet (no van en la copia local).
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useEmpresa } from '../lib/empresa'
import { TIPOS_ALERTA } from '../lib/calculos'
import { fechaHora } from '../lib/formato'
import type { Alerta } from '../lib/tipos'
import { ErrorMsg, Pill, Vacio, mensajeError } from './ui'

const EMERGENCIAS = Object.keys(TIPOS_ALERTA).filter((t) => TIPOS_ALERTA[t].emergencia)

/** Alertas de la empresa, refrescadas cada 30 s. */
export function useAlertas(soloAbiertas: boolean, limite = 50) {
  const e = useEmpresa()
  const [alertas, setAlertas] = useState<Alerta[]>([])
  const [error, setError] = useState<string | null>(null)
  const activo = e.tiene('gps') && e.online && !!e.empresa
  const cargar = useCallback(async () => {
    if (!activo) return
    let q = supabase.from('flota_alertas').select('*').eq('empresa_id', e.empresa!.id).order('ts', { ascending: false }).limit(limite)
    if (soloAbiertas) q = q.eq('estado', 'abierta').in('tipo', EMERGENCIAS)
    const { data, error: er } = await q
    if (er) setError(mensajeError(er))
    else { setAlertas((data ?? []) as Alerta[]); setError(null) }
  }, [activo, e.empresa, soloAbiertas, limite])
  useEffect(() => {
    void cargar()
    if (!activo) return
    const t = setInterval(() => void cargar(), 30000)
    return () => clearInterval(t)
  }, [cargar, activo])
  return { alertas, error, recargar: cargar }
}

const hace = (iso: string) => {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000)
  return min < 1 ? 'ahora' : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.floor(min / 60)} h` : fechaHora(iso)
}

/** Franja roja en todas las pantallas mientras haya una emergencia sin atender. */
export function AvisoEmergencias() {
  const e = useEmpresa()
  const { alertas } = useAlertas(true, 10)
  if (!alertas.length || !e.empresa) return null
  const a = alertas[0]
  const act = e.datos.activos.find((x) => x.id === a.activo_id)
  const con = e.datos.conductores.find((x) => x.id === a.conductor_id)
  return (
    <div className="alerta-emergencia" role="alert">
      <span>
        {TIPOS_ALERTA[a.tipo]?.icono} <b>{TIPOS_ALERTA[a.tipo]?.nombre}</b> · {act?.codigo ?? 'sin vehículo'} · {con?.nombre ?? ''} · {hace(a.ts)}
        {alertas.length > 1 && ` · y ${alertas.length - 1} más`}
      </span>
      <Link to={`/e/${e.empresa.id}/mapa`}>Ver y atender</Link>
    </div>
  )
}

export function ListaAlertas({ onVer }: { onVer?: (a: Alerta) => void }) {
  const e = useEmpresa()
  const { alertas, error, recargar } = useAlertas(false, 40)
  const [msg, setMsg] = useState<string | null>(null)
  const atender = async (a: Alerta) => {
    const nota = prompt('¿Qué se hizo? (por ejemplo: "Llamé al operador, está bien; grúa en camino")')
    if (nota === null) return
    const { error: er } = await supabase.rpc('flota_atender_alerta', { p_alerta: a.id, p_nota: nota })
    if (er) setMsg(mensajeError(er))
    else { setMsg(null); await recargar() }
  }
  return (
    <section className="tarjeta pila">
      <h2>Alertas</h2>
      {alertas.length === 0 ? (
        <Vacio>Sin alertas. Las emergencias del operador, el SOS de Traccar, los posibles choques y los excesos de velocidad aparecen aquí.</Vacio>
      ) : (
        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Alerta</th><th>Vehículo</th><th>Conductor</th><th>Hora</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {alertas.map((a) => {
                const t = TIPOS_ALERTA[a.tipo]
                const act = e.datos.activos.find((x) => x.id === a.activo_id)
                const con = e.datos.conductores.find((x) => x.id === a.conductor_id)
                const d = a.detalle as Record<string, number | string | undefined>
                const vel = a.tipo === 'velocidad'
                  ? ` · máxima ${d.velocidad_kmh} km/h (límite ${d.limite_kmh})${d.segundos != null ? ` durante ${Number(d.segundos) >= 120 ? `${Math.round(Number(d.segundos) / 60)} min` : `${d.segundos} s`}` : ''}${d.fin ? `, hasta las ${new Date(String(d.fin)).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Caracas' })}` : ''}`
                  : ''
                return (
                  <tr key={a.id}>
                    <td>{t?.icono} <b>{t?.nombre ?? a.tipo}</b><span className="sec chico">{vel}{a.origen === 'traccar' ? ' · desde Traccar' : a.origen === 'acelerometro' ? ' · acelerómetro' : ''}</span></td>
                    <td>{act?.codigo ?? '—'}</td>
                    <td>{con?.nombre ?? '—'}{con?.telefono && <div><a className="chico" href={`tel:${con.telefono}`}>📞 {con.telefono}</a></div>}</td>
                    <td className="chico">{hace(a.ts)}<div className="sec">{fechaHora(a.ts)}</div></td>
                    <td>
                      {a.estado === 'abierta' ? <Pill tono={t?.emergencia ? 'critico' : 'alerta'}>Sin atender</Pill> : a.estado === 'descartada' ? <Pill>Falsa alarma</Pill> : <Pill tono="ok">Atendida</Pill>}
                      {a.nota && <div className="sec chico">{a.nota}</div>}
                    </td>
                    <td className="fila" style={{ gap: 4 }}>
                      {a.lat != null && a.lng != null && (
                        <>
                          {onVer && <button className="chico" onClick={() => onVer(a)}>En el mapa</button>}
                          <a className="boton chico" href={`https://www.google.com/maps?q=${a.lat},${a.lng}`} target="_blank" rel="noreferrer">Google Maps</a>
                        </>
                      )}
                      {a.estado === 'abierta' && e.puedeEscribir && <button className="chico primario" onClick={() => void atender(a)}>Atender</button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <ErrorMsg error={error ?? msg} />
      <span className="sec chico">Todas las alertas llegan también por correo a los administradores de la empresa. En el exceso de velocidad, el punto del mapa es donde empezó a excederse; solo sale si pasó del tiempo permitido para adelantar (Conductores → Límite de velocidad).</span>
    </section>
  )
}
