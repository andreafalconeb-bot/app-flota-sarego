import { useEffect, useState } from 'react'
import { canalB2b } from '../lib/canal'
import { useEmpresa } from '../lib/empresa'
import { COMPONENTES, etiqueta } from '../lib/catalogos'
import { fecha, hoyISO } from '../lib/formato'
import type { Activo } from '../lib/tipos'
import { Campo, ErrorMsg, Modal, Pill, mensajeError, num } from './ui'
import { CampoBotella } from './CampoBotella'
import type { EstadoBotella } from '../lib/botella'

// Andrea (8/dic/2026): la botella del laboratorio, el activo y el
// compartimiento los asocia el cliente o el personal de SAREGO. Con el
// número de botella, el informe PDF del laboratorio cae solo en este
// compartimiento y el resultado aparece aquí (migración 0164).

interface Pendiente {
  muestra_id: string
  numero: string
  activo_id: string
  compartimiento_id: string | null
  componente: string
  numero_botella: string
  fecha_toma: string | null
  estado: string
  mia: boolean
}

const ESTADO: Record<string, string> = {
  programada: 'programada',
  kit_entregado: 'kit entregado',
  tomada: 'tomada',
  enviada: 'enviada al laboratorio',
  recibida_lab: 'en el laboratorio',
}

const diasDesde = (f: string | null) => (f ? Math.round((Date.now() - new Date(f + 'T12:00:00').getTime()) / 86400000) : null)

export function MuestrasLaboratorio({ activo }: { activo: Activo }) {
  const e = useEmpresa()
  const comps = e.datos.compartimientos.filter((c) => c.activo_id === activo.id)
  const [pendientes, setPendientes] = useState<Pendiente[]>([])
  const [abierto, setAbierto] = useState(false)
  const [quitar, setQuitar] = useState<Pendiente | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const cargar = async () => {
    if (!e.empresa || !e.online) return
    const data = await canalB2b<Pendiente[]>('muestras_pendientes', { p_empresa: e.empresa.id }).catch(() => [])
    setPendientes((data ?? []).filter((p) => p.activo_id === activo.id))
  }
  useEffect(() => {
    void cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.empresa?.id, e.online, activo.id])

  const nombreComp = (p: Pendiente) => {
    const c = comps.find((x) => x.id === p.compartimiento_id)
    return etiqueta(COMPONENTES, c?.componente ?? p.componente)
  }
  const puede = e.puedeEscribir && e.online && !!e.empresa?.b2b_proyecto_id

  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <h3 style={{ margin: 0 }}>Muestras enviadas al laboratorio</h3>
        {e.puedeEscribir && comps.length > 0 && (
          <button className="primario chico" disabled={!puede} onClick={() => setAbierto(true)}>Registrar botella</button>
        )}
      </div>
      <span className="sec chico">
        Al tomar una muestra, registra aquí el número de la botella (está en la etiqueta, p. ej. p000020688) y el compartimiento. Se confirma dos veces: escaneando el código de la botella o escribiendo el número otra vez. Así el resultado del
        laboratorio llega solo a este activo.
        {!e.online && ' Necesitas internet para registrarla.'}
        {e.online && !e.empresa?.b2b_proyecto_id && ' Tu empresa todavía no está ligada a tu distribuidor para los análisis: pídeselo a tu ingeniero.'}
      </span>
      {msg && <div className="aviso ok chico" style={{ margin: 0 }}>{msg}</div>}
      {pendientes.length > 0 && (
        <div className="pila" style={{ gap: 6 }}>
          {pendientes.map((p) => {
            const d = diasDesde(p.fecha_toma)
            return (
              <div key={p.muestra_id} className="fila-entre chico">
                <span className="fila">
                  <b className="mono">{p.numero_botella}</b>
                  <span>{nombreComp(p)}</span>
                  <span className="sec">tomada {fecha(p.fecha_toma)} · {ESTADO[p.estado] ?? p.estado}</span>
                  {d != null && d > 20 && <Pill tono="alerta">{d} días sin resultado</Pill>}
                </span>
                {puede && <button className="chico" onClick={() => setQuitar(p)}>Quitar</button>}
              </div>
            )
          })}
        </div>
      )}
      {abierto && (
        <RegistrarBotella
          activo={activo}
          onCerrar={() => setAbierto(false)}
          onListo={(t) => {
            setAbierto(false)
            setMsg(t)
            void cargar()
          }}
        />
      )}
      {quitar && (
        <QuitarBotella
          p={quitar}
          onCerrar={() => setQuitar(null)}
          onListo={() => {
            setQuitar(null)
            setMsg('Botella quitada.')
            void cargar()
          }}
        />
      )}
    </section>
  )
}

function RegistrarBotella({ activo, onCerrar, onListo }: { activo: Activo; onCerrar: () => void; onListo: (t: string) => void }) {
  const e = useEmpresa()
  const comps = e.datos.compartimientos.filter((c) => c.activo_id === activo.id)
  const [f, setF] = useState({
    comp: comps.length === 1 ? comps[0].id : '',
    fecha: hoyISO(),
    km: activo.km_actual?.toString() ?? '',
    horas: activo.horas_actual?.toString() ?? '',
    usoAceite: '',
    notas: '',
  })
  const [bot, setBot] = useState<EstadoBotella | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const conKm = activo.medidor !== 'horas'
  const conHoras = activo.medidor !== 'km'
  const aceiteEnHoras = activo.medidor === 'horas'

  const guardar = async () => {
    if (!f.comp) return setError('Elige el compartimiento.')
    if (!bot?.valor || !bot.listo || !bot.via) return setError(bot?.problema ?? 'Escribe el número de la botella.')
    setError(null)
    setEnviando(true)
    let data: unknown = null
    let err: Error | null = null
    try { data = await canalB2b('registrar_muestra', {
      p_compartimiento: f.comp,
      p_botella: bot.valor,
      p_verificacion: bot.via,
      p_fecha: f.fecha || null,
      p_horas_equipo: conHoras ? num(f.horas) : null,
      p_km_equipo: conKm ? num(f.km) : null,
      p_horas_aceite: aceiteEnHoras ? num(f.usoAceite) : null,
      p_km_aceite: aceiteEnHoras ? null : num(f.usoAceite),
      p_notas: f.notas.trim() || null,
    }) } catch (x) { err = x instanceof Error ? x : new Error(String(x)) }
    setEnviando(false)
    if (err) return setError(mensajeError(new Error(err.message)))
    const r = data as { numero: number; nueva: boolean }
    onListo(`Botella ${bot.valor} registrada (muestra M-${String(r.numero).padStart(6, '0')}). El resultado aparecerá aquí cuando salga.`)
  }

  return (
    <Modal
      abierto
      titulo={`Registrar botella · ${activo.codigo}`}
      onCerrar={onCerrar}
      pie={
        <>
          <button onClick={onCerrar}>Cancelar</button>
          <button className="primario" disabled={enviando} onClick={() => void guardar()}>{enviando ? 'Guardando…' : 'Registrar'}</button>
        </>
      }
    >
      <div className="pila">
        <Campo etiqueta="Compartimiento">
          <select value={f.comp} onChange={(x) => setF({ ...f, comp: x.target.value })}>
            <option value="">Elige…</option>
            {comps.map((c) => <option key={c.id} value={c.id}>{etiqueta(COMPONENTES, c.componente)}{c.producto ? ' · ' + c.producto : ''}</option>)}
          </select>
        </Campo>
        <CampoBotella etiqueta="Nº de botella (en la etiqueta)" onCambio={setBot} />
        <div className="grid grid-2">
          <Campo etiqueta="Fecha de la toma"><input type="date" max={hoyISO()} value={f.fecha} onChange={(x) => setF({ ...f, fecha: x.target.value })} /></Campo>
          {conKm && <Campo etiqueta="Km del activo" calc><input inputMode="decimal" value={f.km} onChange={(x) => setF({ ...f, km: x.target.value })} /></Campo>}
          {conHoras && <Campo etiqueta="Horas del activo" calc><input inputMode="decimal" value={f.horas} onChange={(x) => setF({ ...f, horas: x.target.value })} /></Campo>}
          <Campo etiqueta={aceiteEnHoras ? 'Horas de uso del lubricante' : 'Km de uso del lubricante'} calc>
            <input inputMode="decimal" value={f.usoAceite} onChange={(x) => setF({ ...f, usoAceite: x.target.value })} />
          </Campo>
        </div>
        <Campo etiqueta="Observaciones"><textarea value={f.notas} onChange={(x) => setF({ ...f, notas: x.target.value })} placeholder="Tomada con el motor caliente, aceite oscuro…" /></Campo>
        <span className="sec chico">Las horas o km del lubricante son clave: sin ellas el laboratorio y tu distribuidor no pueden leer bien la tendencia.</span>
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}

function QuitarBotella({ p, onCerrar, onListo }: { p: Pendiente; onCerrar: () => void; onListo: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const quitar = async () => {
    if (!motivo.trim()) return setError('Escribe el motivo.')
    setEnviando(true)
    try {
      await canalB2b('quitar_botella', { p_muestra: p.muestra_id, p_motivo: motivo.trim() })
    } catch (x) {
      setEnviando(false)
      return setError(mensajeError(x))
    }
    setEnviando(false)
    onListo()
  }
  return (
    <Modal
      abierto
      titulo={`Quitar la botella ${p.numero_botella}`}
      onCerrar={onCerrar}
      pie={
        <>
          <button onClick={onCerrar}>Cancelar</button>
          <button className="peligro" disabled={enviando} onClick={() => void quitar()}>{enviando ? 'Quitando…' : 'Quitar'}</button>
        </>
      }
    >
      <div className="pila">
        <span className="chico">Úsalo si te equivocaste de botella, de activo o de compartimiento. Queda anotado con el motivo.</span>
        <Campo etiqueta="Motivo"><input value={motivo} onChange={(x) => setMotivo(x.target.value)} placeholder="Me equivoqué de compartimiento" /></Campo>
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}
