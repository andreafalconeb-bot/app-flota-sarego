// Conductores y asignación diaria a los vehículos (rastreo GPS, versión
// paga; Andrea, 31/dic/2026). Cada conductor tiene su enlace personal a la
// web app del chofer y su código para Traccar Client.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEmpresa } from '../lib/empresa'
import { hoyISO, sumarDias, fecha } from '../lib/formato'
import type { Conductor, Turno } from '../lib/tipos'
import { supabase } from '../lib/supabase'
import { Campo, ErrorMsg, Modal, Pill, Vacio, mensajeError } from '../components/ui'
import { Bloqueado } from '../components/costoCompleto'
import { resumenConduccion } from '../lib/calculos'
import { SERVIDOR_GPS, TRACCAR_ANDROID, TRACCAR_IOS } from './PortalChofer'

/** Teléfono venezolano a formato de WhatsApp: 0412-1234567 → 584121234567. */
export function telefonoWhatsapp(t: string | null): string | null {
  const d = (t ?? '').replace(/\D/g, '')
  if (!d) return null
  if (d.startsWith('58')) return d
  if (d.startsWith('0')) return '58' + d.slice(1)
  if (d.length === 10) return '58' + d
  return d
}

/** Mensaje de WhatsApp con el enlace del chofer y el paso a paso de Traccar Client. */
export function mensajeChofer(c: Pick<Conductor, 'nombre' | 'token_portal' | 'codigo_gps'>): string {
  return [
    `Hola ${c.nombre.split(' ')[0]}. Estos son tus pasos para registrar tus viajes:`,
    ``,
    `1. Abre tu enlace personal (no lo compartas): ${enlaceChofer(c)}`,
    `   Acepta los términos y agrega la página a tu pantalla de inicio.`,
    ``,
    `2. Instala Traccar Client (gratis):`,
    `   Android: ${TRACCAR_ANDROID}`,
    `   iPhone: ${TRACCAR_IOS}`,
    ``,
    `3. En Traccar Client:`,
    `   • Identificador del dispositivo: ${c.codigo_gps}`,
    `   • Cambiar ajustes → URL del servidor: ${SERVIDOR_GPS}`,
    `   • Precisión alta, intervalo 30 segundos, ubicación "Permitir siempre".`,
    `   • Enciende Seguimiento continuo.`,
    ``,
    `4. Al salir, toca "Iniciar viaje" en tu enlace; al llegar, "Terminar viaje". Solo se guarda la ubicación con el viaje abierto.`,
  ].join('\n')
}

export const enlaceChofer = (c: Pick<Conductor, 'token_portal'>) => `${location.origin}/operador/${c.token_portal}`

export default function Conductores() {
  const e = useEmpresa()
  const [editar, setEditar] = useState<Conductor | 'nuevo' | null>(null)
  const [dia, setDia] = useState(hoyISO())
  const [error, setError] = useState<string | null>(null)
  const conductores = e.datos.conductores.filter((c) => c.activo).sort((a, b) => a.nombre.localeCompare(b.nombre))
  const moviles = e.datos.activos.filter((a) => a.activo && a.es_movil !== false).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))
  const turnosDia = useMemo(() => e.datos.turnos.filter((t) => t.fecha === dia), [e.datos.turnos, dia])
  // Última configuración de la empresa (0180): la toman las asignaciones nuevas
  const limite = e.empresa?.limite_kmh ?? 110
  const tolerancia = e.empresa?.tolerancia_seg ?? 30
  const cambiarLimite = async (t: Turno, campo: 'limite_kmh' | 'tolerancia_seg', valor: string) => {
    const n = Math.round(Number(valor.replace(',', '.')))
    if (!Number.isFinite(n) || (campo === 'limite_kmh' ? n < 20 || n > 200 : n < 0 || n > 900)) return setError(campo === 'limite_kmh' ? 'El límite va de 20 a 200 km/h.' : 'El tiempo va de 0 a 900 segundos.')
    setError(null)
    try { await e.guardar('turnos', { ...t, [campo]: n }) } catch (x) { setError(mensajeError(x)) }
  }

  const asignar = async (activoId: string, conductorId: string) => {
    setError(null)
    try {
      for (const t of turnosDia.filter((x) => x.activo_id === activoId)) await e.borrar('turnos', t.id)
      if (conductorId) await e.guardar('turnos', { fecha: dia, activo_id: activoId, conductor_id: conductorId, turno: null, limite_kmh: limite, tolerancia_seg: tolerancia })
    } catch (x) {
      setError(mensajeError(x))
    }
  }
  const copiarDeAyer = async () => {
    setError(null)
    const ayer = e.datos.turnos.filter((t) => t.fecha === sumarDias(dia, -1))
    try {
      for (const t of ayer) {
        if (!turnosDia.some((x) => x.activo_id === t.activo_id)) await e.guardar('turnos', { fecha: dia, activo_id: t.activo_id, conductor_id: t.conductor_id, turno: t.turno, limite_kmh: t.limite_kmh ?? limite, tolerancia_seg: t.tolerancia_seg ?? tolerancia })
      }
    } catch (x) {
      setError(mensajeError(x))
    }
  }

  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="titulo-pagina">
        <div>
          <h1>Conductores y operadores</h1>
          <div className="sec chico">Cada conductor u operador recibe su enlace personal: ahí acepta los términos, configura Traccar Client e inicia y termina sus viajes (o jornadas, en los equipos por horas, donde se le habla al operador). <Link to="../mapa" relative="path">Ver el mapa</Link></div>
        </div>
        {e.puedeEscribir && e.tiene('gps') && <button className="primario" onClick={() => setEditar('nuevo')}>+ Conductor</button>}
      </div>
      <Bloqueado que="El rastreo GPS con el teléfono del operador" funcion="gps">
        <ConfigVelocidad />
        <section className="tarjeta pila">
          <div className="fila-entre">
            <h2>Asignación del día</h2>
            <div className="fila">
              <input type="date" value={dia} onChange={(x) => setDia(x.target.value)} />
              {e.puedeEscribir && <button className="chico" onClick={() => void copiarDeAyer()}>Copiar las de ayer</button>}
            </div>
          </div>
          <span className="sec chico">El operador solo puede iniciar un viaje con un vehículo que tenga asignado ese día.</span>
          {moviles.length === 0 ? (
            <Vacio>No hay activos móviles.</Vacio>
          ) : (
            <table>
              <thead><tr><th>Vehículo</th><th>Conductor</th><th title="Límite de velocidad y segundos que se puede pasar para adelantar">Límite · tiempo encima</th><th>Viaje</th></tr></thead>
              <tbody>
                {moviles.map((a) => {
                  const t = turnosDia.find((x) => x.activo_id === a.id)
                  const abierto = e.datos.viajes.find((v) => v.activo_id === a.id && !v.fin)
                  return (
                    <tr key={a.id}>
                      <td><b>{a.codigo}</b><div className="sec chico">{a.placa ?? ''}</div></td>
                      <td>
                        <select value={t?.conductor_id ?? ''} disabled={!e.puedeEscribir} onChange={(x) => void asignar(a.id, x.target.value)}>
                          <option value="">Sin asignar</option>
                          {conductores.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                        </select>
                      </td>
                      <td>
                        {t ? (
                          <span className="fila" style={{ gap: 4, flexWrap: 'nowrap' }}>
                            <input key={`l${t.id}${t.limite_kmh}`} style={{ width: 64 }} inputMode="numeric" defaultValue={t.limite_kmh ?? limite} disabled={!e.puedeEscribir}
                              onBlur={(x) => { if (Number(x.target.value) !== (t.limite_kmh ?? limite)) void cambiarLimite(t, 'limite_kmh', x.target.value) }} />
                            <span className="chico">km/h ·</span>
                            <input key={`t${t.id}${t.tolerancia_seg}`} style={{ width: 56 }} inputMode="numeric" defaultValue={t.tolerancia_seg ?? tolerancia} disabled={!e.puedeEscribir}
                              onBlur={(x) => { if (Number(x.target.value) !== (t.tolerancia_seg ?? tolerancia)) void cambiarLimite(t, 'tolerancia_seg', x.target.value) }} />
                            <span className="chico">s</span>
                          </span>
                        ) : <span className="sec chico">—</span>}
                      </td>
                      <td>{abierto ? <Pill tono="ok">En viaje desde {fecha(abierto.inicio.slice(0, 10))}</Pill> : <span className="sec chico">—</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          <ErrorMsg error={error} />
        </section>
        <section className="tarjeta pila">
          <h2>Conductores y operadores</h2>
          <span className="sec chico">
            La calificación parte de 100 y baja 2 por minuto sobre el límite (solo los tramos más largos que el tiempo permitido para adelantar),
            5 por frenada o aceleración brusca y 1 por cada 10 km/h de la máxima sobre el límite.
          </span>
          {conductores.length === 0 ? (
            <Vacio>Agrega a tus conductores: nombre y teléfono.</Vacio>
          ) : (
            <table>
              <thead><tr><th>Nombre</th><th>Teléfono</th><th>Términos</th><th title="Últimos 7 días, ponderada por km">Conducción (7 días)</th><th>Enlace</th><th /></tr></thead>
              <tbody>
                {conductores.map((c) => <FilaConductor key={c.id} c={c} onEditar={() => setEditar(c)} />)}
              </tbody>
            </table>
          )}
        </section>
      </Bloqueado>
      {editar && <FormConductor conductor={editar === 'nuevo' ? undefined : editar} onCerrar={() => setEditar(null)} />}
    </div>
  )
}

function FilaConductor({ c, onEditar }: { c: Conductor; onEditar: () => void }) {
  const e = useEmpresa()
  const [copiado, setCopiado] = useState(false)
  const listo = !!c.token_portal
  const wa = telefonoWhatsapp(c.telefono)
  const texto = listo ? mensajeChofer(c) : ''
  return (
    <tr>
      <td><b>{c.nombre}</b>{c.cedula && <div className="sec chico">C.I. {c.cedula}</div>}</td>
      <td className="chico">{c.telefono ?? '—'}</td>
      <td>{c.terminos_aceptados_at ? <Pill tono="ok">Aceptados</Pill> : <Pill tono="alerta">Pendiente</Pill>}</td>
      <td>
        {(() => {
          const desde = new Date(Date.now() - 7 * 86400000).toISOString()
          const r = resumenConduccion(e.datos.viajes.filter((v) => v.conductor_id === c.id && v.fin && v.inicio >= desde))
          if (r.calificacion == null) return <span className="sec chico">{r.viajes ? `${r.viajes} viajes` : 'Sin viajes'}</span>
          return (
            <span title={`${r.viajes} viajes · ${Math.round(r.km)} km · ${r.minExceso.toFixed(1)} min en exceso · ${r.bruscas} maniobras bruscas ·${r.tableroPct != null ? ` tablero encendido ${r.tableroPct} % ·` : ''} máxima ${r.maxKmh} km/h`}>
              <Pill tono={r.calificacion >= 85 ? 'ok' : r.calificacion >= 65 ? 'alerta' : 'critico'}>{r.calificacion}/100</Pill>
              <div className="sec chico">{r.viajes} viajes · {Math.round(r.km)} km</div>
              {r.tableroPct != null && <div className={`chico ${r.tableroPct < 80 ? 'alerta-texto' : 'sec'}`} title="Las frenadas, aceleraciones y curvas bruscas solo se miden con el tablero encendido">tablero {r.tableroPct} % del tiempo</div>}
            </span>
          )
        })()}
      </td>
      <td className="chico">
        {listo ? (
          <div className="fila" style={{ gap: 4 }}>
            <button className="chico" onClick={() => { void navigator.clipboard?.writeText(enlaceChofer(c)); setCopiado(true) }}>{copiado ? 'Copiado' : 'Copiar enlace'}</button>
            {wa && <a className="boton chico" href={`https://wa.me/${wa}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">WhatsApp</a>}
            <span className="sec mono">{c.codigo_gps}</span>
          </div>
        ) : (
          <span className="sec">Generando el enlace… toca Sincronizar</span>
        )}
      </td>
      <td>{e.puedeEscribir && <button className="chico" onClick={onEditar}>Editar</button>}</td>
    </tr>
  )
}

function FormConductor({ conductor, onCerrar }: { conductor?: Conductor; onCerrar: () => void }) {
  const e = useEmpresa()
  const [nombre, setNombre] = useState(conductor?.nombre ?? '')
  const [telefono, setTelefono] = useState(conductor?.telefono ?? '')
  const [cedula, setCedula] = useState(conductor?.cedula ?? '')
  const [error, setError] = useState<string | null>(null)
  const guardar = async (baja = false) => {
    if (!nombre.trim()) return setError('Falta el nombre.')
    try {
      await e.guardar('conductores', { ...(conductor ?? {}), nombre: nombre.trim(), telefono: telefono.trim() || null, cedula: cedula.trim() || null, activo: !baja })
      onCerrar()
      // El enlace y el código los genera la nube: se sincroniza enseguida para que salga el botón de WhatsApp
      if (!conductor && e.online) void e.sincronizarAhora()
    } catch (x) {
      setError(mensajeError(x))
    }
  }
  return (
    <Modal abierto titulo={conductor ? `Editar a ${conductor.nombre}` : 'Nuevo conductor'} onCerrar={onCerrar}
      pie={<>{conductor && <button className="peligro" onClick={() => confirm('¿Dar de baja? Ya no podrá iniciar viajes con su enlace.') && void guardar(true)}>Dar de baja</button>}<button onClick={onCerrar}>Cancelar</button><button className="primario" onClick={() => void guardar()}>Guardar</button></>}>
      <Campo etiqueta="Nombre y apellido"><input value={nombre} onChange={(x) => setNombre(x.target.value)} /></Campo>
      <div className="grid grid-2">
        <Campo etiqueta="Teléfono (WhatsApp)"><input inputMode="tel" value={telefono} onChange={(x) => setTelefono(x.target.value)} placeholder="0412-1234567" /></Campo>
        <Campo etiqueta="Cédula"><input value={cedula} onChange={(x) => setCedula(x.target.value)} /></Campo>
      </div>
      <span className="chico sec">Al guardar se generan su enlace personal y su código de Traccar. Después toca <b>WhatsApp</b> en su fila: se abre tu WhatsApp con el mensaje listo (enlace, Traccar para Android y iPhone y el paso a paso) y tú le das enviar.</span>
      <ErrorMsg error={error} />
    </Modal>
  )
}

/** Límite de velocidad y tiempo permitido encima (0180). Lo cambia el administrador; queda como la última configuración. */
function ConfigVelocidad() {
  const e = useEmpresa()
  const [limite, setLimite] = useState(String(e.empresa?.limite_kmh ?? 110))
  const [tol, setTol] = useState(String(e.empresa?.tolerancia_seg ?? 30))
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  useEffect(() => { setLimite(String(e.empresa?.limite_kmh ?? 110)); setTol(String(e.empresa?.tolerancia_seg ?? 30)) }, [e.empresa?.limite_kmh, e.empresa?.tolerancia_seg])
  const guardar = async () => {
    setGuardando(true)
    const { error } = await supabase.rpc('flota_config_velocidad', { p_empresa: e.empresa?.id, p_limite: Math.round(Number(limite)), p_tolerancia: Math.round(Number(tol)) })
    setGuardando(false)
    if (error) return setMsg({ ok: false, t: mensajeError(error) })
    await e.recargarEmpresa()
    setMsg({ ok: true, t: 'Guardado. Lo toman las asignaciones nuevas; las de hoy se cambian en su fila.' })
  }
  return (
    <section className="tarjeta pila">
      <h2>Límite de velocidad</h2>
      <div className="fila" style={{ alignItems: 'flex-end' }}>
        <label className="campo"><span>Límite (km/h)</span><input inputMode="numeric" style={{ width: 110 }} value={limite} disabled={!e.esAdminEmpresa} onChange={(x) => setLimite(x.target.value)} /></label>
        <label className="campo"><span>Tiempo máximo por encima (segundos)</span><input inputMode="numeric" style={{ width: 110 }} value={tol} disabled={!e.esAdminEmpresa} onChange={(x) => setTol(x.target.value)} /></label>
        {e.esAdminEmpresa && <button className="primario" disabled={guardando || !e.online} onClick={() => void guardar()}>Guardar</button>}
      </div>
      <span className="sec chico">
        ⓘ El tiempo por encima del límite sirve para un <b>adelantamiento seguro</b>: pasar a otro vehículo rápido y volver a tu carril. La alarma
        de exceso sale solo si la velocidad se mantiene sobre el límite más de ese tiempo; te llega por correo y queda en el Mapa con el punto
        donde empezó, la hora, la unidad, el chofer, la máxima y cuánto duró. Cada asignación del día toma esta configuración (la última que
        guardaste) y se puede cambiar en su fila.{!e.esAdminEmpresa && ' Solo el administrador de la empresa lo cambia.'}
      </span>
      {msg && <div className={`aviso ${msg.ok ? '' : 'error'}`}>{msg.t}</div>}
    </section>
  )
}
