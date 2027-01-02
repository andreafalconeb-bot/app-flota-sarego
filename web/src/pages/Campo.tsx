/**
 * Inicio del Técnico de campo (Andrea, 2/ene/2027): la tablet del patio, muchas veces con guantes
 * o las manos sucias. Botones grandes con íconos, pocos pasos y un teclado numérico propio para la
 * lectura (teclas de 72 px, sin el teclado del teléfono). Tres toques: qué anotar → equipo → dato.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEmpresa } from '../lib/empresa'
import { useSesion } from '../lib/sesion'
import { TIPOS, etiqueta } from '../lib/catalogos'
import { coherenciaLectura, estadoLectura, lecturasActivo } from '../lib/calculos'
import { PLANTILLAS } from '../lib/ejes'
import type { Activo } from '../lib/tipos'
import { FormCarga, FormServicio } from '../components/formularios'
import { Inspeccion } from '../components/neumaticos'
import { mensajeError } from '../components/ui'
import { PanelAyuda } from '../components/ayuda'

type Accion = 'lectura' | 'presion' | 'servicio' | 'combustible' | 'cauchos' | 'equipo'

const ACCIONES: { k: Accion; icono: string; titulo: string; texto: string; color: string }[] = [
  { k: 'lectura', icono: '🔢', titulo: 'Lectura', texto: 'Km u horas del tablero', color: '#0066FF' },
  { k: 'presion', icono: '🛞', titulo: 'Presión y desgaste', texto: 'Medir los neumáticos', color: '#009E86' },
  { k: 'servicio', icono: '🛢️', titulo: 'Servicio', texto: 'Lubricante, grasa o filtros', color: '#B86E00' },
  { k: 'combustible', icono: '⛽', titulo: 'Combustible', texto: 'Surtir', color: '#C2410C' },
  { k: 'cauchos', icono: '🔄', titulo: 'Cauchos', texto: 'Montar, rotar, desmontar, reencauche', color: '#6D28D9' },
  { k: 'equipo', icono: '🚚', titulo: 'Ver un equipo', texto: 'Su ficha, fluidos y neumáticos', color: '#123A4A' },
]

const lleva = (a: Activo) => (PLANTILLAS[a.configuracion ?? '']?.ejes.length ?? 0) > 0
const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('es-VE'))

export default function InicioCampo() {
  const e = useEmpresa()
  const { yo } = useSesion()
  const navegar = useNavigate()
  const [accion, setAccion] = useState<Accion | null>(null)
  const [activo, setActivo] = useState<Activo | null>(null)
  const activos = e.datos.activos.filter((a) => a.activo)
  const pendientes = activos.filter((a) => estadoLectura(a).estado === 'pendiente').length
  const volverInicio = () => { setAccion(null); setActivo(null) }
  const volverEquipos = () => setActivo(null)

  if (!accion) {
    return (
      <div className="campo pila">
        <div>
          <h1 className="campo-hola">Hola{yo?.nombre ? `, ${yo.nombre.split(' ')[0]}` : ''}</h1>
          <p className="sec campo-sub">¿Qué vas a anotar?</p>
        </div>
        {!e.puedeEscribir && <div className="aviso alerta">{e.motivoSoloLectura ?? 'Tu usuario no puede cargar datos en este momento.'}</div>}
        <div className="campo-menu">
          {ACCIONES.map((x) => (
            <button key={x.k} className="campo-tile" style={{ '--c': x.color } as React.CSSProperties} disabled={!e.puedeEscribir} onClick={() => setAccion(x.k)}>
              <span className="campo-icono" aria-hidden>{x.icono}</span>
              <b>{x.titulo}</b>
              <span>{x.texto}</span>
              {x.k === 'lectura' && pendientes > 0 && <span className="campo-badge">{pendientes} pendientes</span>}
            </button>
          ))}
        </div>
        {!e.online && <p className="campo-nota">Sin internet: todo se guarda en la tablet y sube solo cuando vuelva la señal.</p>}
      </div>
    )
  }

  if (!activo) {
    return <ElegirEquipo accion={accion} onElegir={(a) => (accion === 'cauchos' ? navegar(`/e/${e.empresa!.id}/activos/${a.id}?p=neumaticos`) : accion === 'equipo' ? navegar(`/e/${e.empresa!.id}/activos/${a.id}`) : setActivo(a))} onVolver={volverInicio} />
  }

  if (accion === 'lectura') return <LecturaGrande activo={activo} onOtra={volverEquipos} onInicio={volverInicio} />
  return (
    <div className="campo pila">
      <BotonVolver onClick={volverEquipos} texto="Elegir otro equipo" />
      <h1 className="campo-hola">{activo.codigo}</h1>
      {accion === 'presion' && <InspeccionCampo activo={activo} onCerrar={volverInicio} />}
      {accion === 'servicio' && <FormServicio activo={activo} abierto onCerrar={volverInicio} />}
      {accion === 'combustible' && <FormCarga activo={activo} abierto onCerrar={volverInicio} />}
    </div>
  )
}

function BotonVolver({ onClick, texto = 'Volver' }: { onClick: () => void; texto?: string }) {
  return <button className="campo-volver" onClick={onClick}>← {texto}</button>
}

function InspeccionCampo({ activo, onCerrar }: { activo: Activo; onCerrar: () => void }) {
  const { datos } = useEmpresa()
  const montados = useMemo(
    () => new Map(datos.neumaticos.filter((n) => n.activo_id === activo.id && n.estado === 'montado').map((n) => [n.posicion!, n])),
    [datos.neumaticos, activo.id],
  )
  if (!montados.size) return <div className="aviso alerta campo-nota">Este equipo no tiene neumáticos montados en la app. Usa <b>Cauchos</b> para montarlos.</div>
  return <Inspeccion activo={activo} montados={montados} onCerrar={onCerrar} />
}

/** Lista de equipos con botones grandes. Con Lectura, primero los que la tienen pendiente. */
function ElegirEquipo({ accion, onElegir, onVolver }: { accion: Accion; onElegir: (a: Activo) => void; onVolver: () => void }) {
  const { datos } = useEmpresa()
  const [buscar, setBuscar] = useState('')
  const x = ACCIONES.find((y) => y.k === accion)!
  const lista = useMemo(() => {
    const q = buscar.trim().toLowerCase()
    return datos.activos
      .filter((a) => a.activo)
      .filter((a) => (accion === 'presion' || accion === 'cauchos' ? lleva(a) : true))
      .filter((a) => !q || [a.codigo, a.placa, a.marca, a.modelo].some((v) => (v ?? '').toLowerCase().includes(q)))
      .map((a) => ({ a, l: estadoLectura(a) }))
      .sort((p, q2) => (accion === 'lectura' && p.l.estado !== q2.l.estado ? (p.l.estado === 'pendiente' ? -1 : 1) : p.a.codigo.localeCompare(q2.a.codigo, 'es', { numeric: true })))
  }, [datos.activos, buscar, accion])
  return (
    <div className="campo pila">
      <BotonVolver onClick={onVolver} />
      <h1 className="campo-hola"><span aria-hidden>{x.icono}</span> {x.titulo}: ¿cuál equipo?</h1>
      <input className="campo-buscar" value={buscar} onChange={(ev) => setBuscar(ev.target.value)} placeholder="🔍 Código o placa" aria-label="Buscar equipo" />
      <div className="campo-equipos">
        {lista.map(({ a, l }) => (
          <button key={a.id} className="campo-equipo" onClick={() => onElegir(a)}>
            <b>{a.codigo}</b>
            <span>{etiqueta(TIPOS, a.tipo)}{a.placa ? ` · ${a.placa}` : ''}</span>
            {accion === 'lectura' && (
              l.estado === 'pendiente'
                ? <span className="campo-pend">Lectura pendiente{l.dias != null ? ` · hace ${l.dias} días` : ''}</span>
                : <span className="campo-ok">✔ Al día{l.dias != null ? ` · ${l.dias === 0 ? 'hoy' : l.dias === 1 ? 'ayer' : `hace ${l.dias} días`}` : ''}</span>
            )}
          </button>
        ))}
        {!lista.length && <p className="campo-nota">No hay equipos{buscar ? ' con esa búsqueda' : ''}.</p>}
      </div>
    </div>
  )
}

/** Lectura con teclado propio: teclas grandes, sin el teclado del teléfono. */
export function LecturaGrande({ activo, onOtra, onInicio }: { activo: Activo; onOtra: () => void; onInicio: () => void }) {
  const { guardar, parchar, datos } = useEmpresa()
  const pasos: ('km' | 'horas')[] = activo.medidor === 'km_horas' ? ['km', 'horas'] : activo.medidor === 'horas' ? ['horas'] : ['km']
  const [paso, setPaso] = useState(0)
  const [valores, setValores] = useState<Record<string, string>>({ km: '', horas: '' })
  const [confirmar, setConfirmar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState<string | null>(null)
  const u = pasos[paso]
  const texto = valores[u]
  const ultima = u === 'km' ? activo.km_actual : activo.horas_actual
  const valor = texto ? Number(texto.replace(',', '.')) : null
  const un = u === 'km' ? 'km' : 'h'
  const l = estadoLectura(activo)

  const aviso = useMemo(() => {
    if (valor == null) return null
    const inc = coherenciaLectura(lecturasActivo(activo, datos, u), new Date().toISOString(), valor, u)
    if (inc) return { tipo: 'error' as const, t: inc }
    if (ultima != null && valor < ultima) return { tipo: 'error' as const, t: `Es menor que la última (${fmt(ultima)} ${un}). Revisa el tablero.` }
    const dias = Math.max(1, l.dias ?? 1)
    const salto = ultima != null ? valor - ultima : 0
    if (ultima != null && salto > (u === 'km' ? 1500 : 30) * dias) return { tipo: 'confirmar' as const, t: `Sube ${fmt(salto)} ${un} en ${dias} día${dias === 1 ? '' : 's'}. ¿Seguro que está bien?` }
    return null
  }, [valor, u, ultima, activo, datos, l.dias, un])

  const tecla = (k: string) => {
    setError(null)
    setConfirmar(false)
    setValores((v) => {
      const t = v[u]
      if (k === '⌫') return { ...v, [u]: t.slice(0, -1) }
      if (k === ',') return t.includes(',') || !t ? v : { ...v, [u]: t + ',' }
      if (t.replace(',', '').length >= 9) return v
      return { ...v, [u]: t === '0' ? k : t + k }
    })
  }
  // Tablet con teclado físico: también sirve
  useEffect(() => {
    const oir = (ev: KeyboardEvent) => {
      if (listo) return
      if (/^[0-9]$/.test(ev.key)) tecla(ev.key)
      else if (ev.key === 'Backspace') tecla('⌫')
      else if ((ev.key === ',' || ev.key === '.') && u === 'horas') tecla(',')
      else if (ev.key === 'Enter') void siguiente()
    }
    window.addEventListener('keydown', oir)
    return () => window.removeEventListener('keydown', oir)
  })

  const siguiente = async () => {
    if (valor == null || enviando) return
    if (aviso?.tipo === 'error') return setError(aviso.t)
    if (aviso?.tipo === 'confirmar' && !confirmar) return setConfirmar(true)
    if (paso < pasos.length - 1) { setPaso(paso + 1); setConfirmar(false); return }
    setEnviando(true)
    try {
      const fecha = new Date().toISOString()
      const km = pasos.includes('km') ? Number(valores.km.replace(',', '.')) : null
      const horas = pasos.includes('horas') ? Number(valores.horas.replace(',', '.')) : null
      await guardar('lecturas', { activo_id: activo.id, fecha, km, horas, notas: 'Técnico de campo' })
      await parchar('activos', activo.id, {
        km_actual: km != null ? Math.max(activo.km_actual ?? 0, km) : activo.km_actual,
        horas_actual: horas != null ? Math.max(activo.horas_actual ?? 0, horas) : activo.horas_actual,
        lectura_at: fecha,
      })
      setListo([km != null ? `${fmt(km)} km` : null, horas != null ? `${fmt(horas)} h` : null].filter(Boolean).join(' · '))
    } catch (x) {
      setError(mensajeError(x))
    } finally {
      setEnviando(false)
    }
  }

  if (listo) {
    return (
      <div className="campo pila campo-listo">
        <div className="campo-check" aria-hidden>✔</div>
        <h1 className="campo-hola">Guardado</h1>
        <p className="campo-valor-listo">{activo.codigo} · {listo}</p>
        <button className="campo-grande primario" onClick={onOtra}>🔢 Otra lectura</button>
        <button className="campo-grande" onClick={onInicio}>🏠 Inicio</button>
      </div>
    )
  }

  const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', u === 'horas' ? ',' : '', '0', '⌫']
  return (
    <div className="campo pila">
      <BotonVolver onClick={onOtra} texto="Elegir otro equipo" />
      <div>
        <h1 className="campo-hola">{activo.codigo} · {u === 'km' ? 'Odómetro' : 'Horómetro'}</h1>
        <p className="sec campo-sub">
          Última: <b>{fmt(ultima)} {un}</b>{l.dias != null ? ` · hace ${l.dias === 0 ? 'menos de 1 día' : `${l.dias} días`}` : ''}
          {pasos.length > 1 && ` · paso ${paso + 1} de ${pasos.length}`}
        </p>
      </div>
      <PanelAyuda clave="lectura_campo" grande />
      <div className={'campo-pantalla' + (aviso?.tipo === 'error' ? ' mal' : '')} aria-live="polite">
        {texto ? texto.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : <span className="sec">Escribe los {un === 'km' ? 'km' : 'horas'}</span>} <small>{un}</small>
      </div>
      {(error || (aviso && valor != null)) && (
        <div className={'campo-aviso ' + (aviso?.tipo === 'confirmar' && !error ? 'ambar' : 'rojo')}>
          {error ?? aviso!.t}
          {confirmar && ' Toca ✔ otra vez para confirmar.'}
        </div>
      )}
      <div className="campo-teclado">
        {teclas.map((k, i) => (k ? <button key={i} className={'campo-tecla' + (k === '⌫' ? ' borrar' : '')} onClick={() => tecla(k)} aria-label={k === '⌫' ? 'Borrar' : k}>{k}</button> : <span key={i} />))}
      </div>
      <div className="campo-acciones">
        {ultima != null && !texto && <button className="campo-grande" onClick={() => setValores((v) => ({ ...v, [u]: String(ultima).replace('.', ',') }))}>= Igual que la última (no se movió)</button>}
        <button className="campo-grande ok" disabled={valor == null || enviando || aviso?.tipo === 'error'} onClick={() => void siguiente()}>
          {enviando ? 'Guardando…' : paso < pasos.length - 1 ? 'Siguiente →' : confirmar ? '✔ Sí, guardar' : '✔ Guardar'}
        </button>
      </div>
    </div>
  )
}
