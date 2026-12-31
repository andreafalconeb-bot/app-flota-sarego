// Resumen semanal con IA (Andrea, 31/dic/2026; 0189): cada lunes a las 6 a. m. llega por
// correo a los administradores y a los correos que ellos agreguen (el gerente de
// mantenimiento, aunque no use la app). Aquí se ven los últimos, se configura a quién le
// llega y se genera uno al momento. Los hechos los calcula la app
// (lib/resumenSemanal.ts); la IA los ordena y no puede inventar cifras.
import { useState } from 'react'
import { useEmpresa } from '../lib/empresa'
import { supabase } from '../lib/supabase'
import { dinero, fecha, fechaHora, numero } from '../lib/formato'
import { hechosSemana, type Hechos, type ItemAgenda } from '../lib/resumenSemanal'
import { ErrorMsg, mensajeError, SoloPago, useCarga, Vacio } from '../components/ui'

interface Prioridad { cuando: 'hoy' | 'esta_semana' | 'proximas_semanas'; titulo: string; detalle: string; accion: string }
interface ResumenIA { titular: string; prioridades: Prioridad[]; bien: string; falta_cargar: string }
interface Fila { id: string; semana: string; origen: 'semanal' | 'manual'; hechos: Hechos; resumen: ResumenIA | null; ia_error: string | null; enviado_a: number; created_at: string }

const CUANDO: Record<Prioridad['cuando'], { nombre: string; tono: string }> = {
  hoy: { nombre: 'Hoy', tono: 'var(--critico, #c62828)' },
  esta_semana: { nombre: 'Esta semana', tono: 'var(--alerta, #ef6c00)' },
  proximas_semanas: { nombre: 'Próximas semanas', tono: 'var(--acento, #1565c0)' },
}

async function errorDeFuncion(err: unknown): Promise<string> {
  let m = mensajeError(err)
  try { m = (await (err as { context?: Response }).context?.json())?.error ?? m } catch { /* sin cuerpo */ }
  return m
}

const motivoSinIA = (e: string | null) =>
  !e ? null : e.startsWith('Números') ? 'Esta vez va sin la parte de la IA: escribió una cifra que no salía de tus datos y se descartó.' : 'Esta vez va sin la parte de la IA (no respondió bien). La agenda de abajo es la de la app.'

export default function Semanal() {
  const e = useEmpresa()
  const emp = e.empresa!
  const [sel, setSel] = useState<string | null>(null)
  const lista = useCarga(async () => {
    if (!e.online) return [] as Fila[]
    const { data, error } = await supabase.from('flota_resumenes')
      .select('id, semana, origen, hechos, resumen, ia_error, enviado_a, created_at')
      .eq('empresa_id', emp.id).order('created_at', { ascending: false }).limit(12)
    if (error) throw new Error(mensajeError(error))
    return (data ?? []) as Fila[]
  }, [emp.id, e.online])

  if (!e.tiene('resumen_ia')) return <SoloPago que="El resumen semanal con IA" />
  const filas = lista.datos ?? []
  const actual = filas.find((f) => f.id === sel) ?? filas[0] ?? null

  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="fila-entre">
        <div>
          <h1 className="titulo-pagina">Resumen semanal</h1>
          <span className="sec chico">
            Cada lunes a las 6 a. m. la inteligencia artificial ordena lo que hay que atender con los datos de la app y lo manda por correo.
            Las cifras salen de los cálculos de la app: si la IA escribe una que no está en tus datos, se descarta.
          </span>
        </div>
      </div>
      {!e.online && <div className="aviso">Sin internet: los resúmenes se ven y se generan con conexión.</div>}
      {e.esAdminEmpresa && e.online && <Generar onListo={(id) => { setSel(id); void lista.recargar() }} />}
      {e.esAdminEmpresa && e.online && <Configurar />}
      <ErrorMsg error={lista.error} />
      {filas.length > 1 && (
        <div className="fila" style={{ flexWrap: 'wrap', gap: 6 }}>
          {filas.map((f) => (
            <button key={f.id} className={'chico' + (f.id === actual?.id ? ' fila-activa' : '')} onClick={() => setSel(f.id)}>
              {f.origen === 'semanal' ? `Lunes ${fecha(f.semana)}` : `A pedido · ${fechaHora(f.created_at)}`}
            </button>
          ))}
        </div>
      )}
      {actual ? <Vista f={actual} /> : !lista.cargando && e.online && <Vacio>Todavía no hay resúmenes. El primero sale el lunes a las 6 a. m.{e.esAdminEmpresa ? ' O genera uno ahora.' : ''}</Vacio>}
    </div>
  )
}

function Generar({ onListo }: { onListo: (id: string) => void }) {
  const e = useEmpresa()
  const [enviarme, setEnviarme] = useState(false)
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const generar = async () => {
    setTrabajando(true)
    setError(null)
    setAviso(null)
    try {
      const hechos = hechosSemana(e.datos, e.empresa!.nombre, new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10))
      const { data, error: err } = await supabase.functions.invoke('flota-resumen-ia', { body: { accion: 'resumir', empresa: e.empresa!.id, hechos, enviarme } })
      if (err) throw new Error(await errorDeFuncion(err))
      setAviso(enviarme ? (data?.enviados ? 'Listo. También te lo mandé por correo.' : 'Listo, pero el correo no salió.') : 'Listo.')
      if (data?.id) onListo(data.id)
    } catch (x) {
      setError(mensajeError(x))
    } finally {
      setTrabajando(false)
    }
  }
  return (
    <div className="tarjeta pila" style={{ gap: 8 }}>
      <b>Generar ahora</b>
      <span className="sec chico">Con los datos de este equipo (sincroniza antes si cargaste algo en otro). Hasta 3 por día; el del lunes sale solo.</span>
      <label className="fila" style={{ gap: 6 }}>
        <input type="checkbox" checked={enviarme} onChange={(x) => setEnviarme(x.target.checked)} /> Mándamelo también por correo (solo a mí)
      </label>
      <div className="fila">
        <button disabled={trabajando} onClick={() => void generar()}>{trabajando ? 'La IA está trabajando… (hasta 1 minuto)' : 'Generar resumen'}</button>
      </div>
      <ErrorMsg error={error} />
      {aviso && <div className="aviso">{aviso}</div>}
    </div>
  )
}

function Configurar() {
  const e = useEmpresa()
  const emp = e.empresa!
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(emp.resumen_ia ?? true)
  const [correos, setCorreos] = useState<string[]>(() => [...(emp.correos_resumen ?? []), '', '', ''].slice(0, 3))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const guardar = async () => {
    setGuardando(true)
    setError(null)
    setAviso(null)
    const { error: err } = await supabase.rpc('flota_config_resumen', { p_empresa: emp.id, p_activo: activo, p_correos: correos.map((c) => c.trim()).filter(Boolean) })
    setGuardando(false)
    if (err) return setError(mensajeError(err))
    setAviso('Guardado.')
    await e.recargarEmpresa()
  }
  const extra = (emp.correos_resumen ?? []).length
  return (
    <div className="tarjeta pila" style={{ gap: 8 }}>
      <div className="fila-entre">
        <div>
          <b>A quién le llega</b>{' '}
          <span className="sec chico">
            {emp.resumen_ia === false ? 'Apagado.' : `A los administradores de la empresa${extra ? ` y ${extra} correo${extra > 1 ? 's' : ''} más` : ''}, cada lunes a las 6 a. m.`}
          </span>
        </div>
        <button className="chico" onClick={() => setAbierto(!abierto)}>{abierto ? 'Cerrar' : 'Cambiar'}</button>
      </div>
      {abierto && (
        <>
          <label className="fila" style={{ gap: 6 }}>
            <input type="checkbox" checked={activo} onChange={(x) => setActivo(x.target.checked)} /> Mandar el resumen cada lunes
          </label>
          <span className="sec chico">Además de los administradores, hasta 3 correos: por ejemplo, el gerente de mantenimiento, aunque no use la app.</span>
          {correos.map((c, i) => (
            <input key={i} type="email" inputMode="email" placeholder={i === 0 ? 'gerente.mantenimiento@tuempresa.com' : 'Otro correo (opcional)'} value={c}
              onChange={(x) => setCorreos(correos.map((y, j) => (j === i ? x.target.value : y)))} />
          ))}
          <div className="fila">
            <button disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </>
      )}
      <ErrorMsg error={error} />
      {aviso && <div className="aviso">{aviso}</div>}
    </div>
  )
}

function Agenda({ titulo, items }: { titulo: string; items: ItemAgenda[] }) {
  if (!items.length) return null
  return (
    <section className="pila" style={{ gap: 6 }}>
      <h3 style={{ margin: 0 }}>{titulo}</h3>
      <div className="tabla-wrap">
        <table>
          <thead><tr><th>Activo</th><th>Qué</th><th>Producto</th><th>Fecha</th><th className="num">Cantidad</th><th className="num">Costo</th></tr></thead>
          <tbody>
            {items.map((x, i) => (
              <tr key={i}>
                <td>{x.activo}</td><td>{x.que}</td><td>{x.producto}</td><td>{fecha(x.fecha)}</td>
                <td className="num">{x.cantidad != null ? `${numero(x.cantidad, 1)} ${x.unidad}` : '—'}</td>
                <td className="num">{x.costo_usd != null ? dinero(x.costo_usd) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Vista({ f }: { f: Fila }) {
  const h = f.hechos
  const r = f.resumen
  const sinIA = motivoSinIA(f.ia_error)
  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="tarjeta pila" style={{ gap: 8 }}>
        <span className="sec chico">
          {f.origen === 'semanal' ? `Lunes ${fecha(f.semana)}` : `Generado a pedido · ${fechaHora(f.created_at)}`}
          {f.enviado_a ? ` · enviado a ${f.enviado_a} correo${f.enviado_a > 1 ? 's' : ''}` : ''}
        </span>
        {r ? (
          <>
            <b style={{ fontSize: '1.1em' }}>{r.titular}</b>
            {(['hoy', 'esta_semana', 'proximas_semanas'] as const).map((c) => {
              const ps = r.prioridades.filter((p) => p.cuando === c)
              if (!ps.length) return null
              return (
                <section key={c} className="pila" style={{ gap: 6 }}>
                  <h3 style={{ margin: '6px 0 0', color: CUANDO[c].tono }}>{CUANDO[c].nombre}</h3>
                  {ps.map((p, i) => (
                    <div key={i} style={{ borderLeft: `3px solid ${CUANDO[c].tono}`, paddingLeft: 10 }}>
                      <b>{p.titulo}</b>
                      <div>{p.detalle}</div>
                      <div>👉 {p.accion}</div>
                    </div>
                  ))}
                </section>
              )
            })}
            {r.bien && <div>✅ {r.bien}</div>}
            {r.falta_cargar && <div>📝 {r.falta_cargar}</div>}
            <span className="sec chico">Lo ordenó la inteligencia artificial con los datos de la app. Es orientativo: la decisión es de tu empresa.</span>
          </>
        ) : (
          <div className="aviso">{sinIA ?? 'Sin la parte de la IA.'}</div>
        )}
      </div>

      {!!h.emergencias_abiertas?.length && (
        <div className="aviso error">🚨 {h.emergencias_abiertas.length} emergencia{h.emergencias_abiertas.length > 1 ? 's' : ''} sin atender: {h.emergencias_abiertas.map((x) => `${x.tipo} · ${x.activo}`).join('; ')}</div>
      )}
      <Agenda titulo="Cambios vencidos o para hoy" items={h.agenda.vencidos} />
      <Agenda titulo="Próximos 7 días" items={h.agenda.d7} />
      <Agenda titulo="De 8 a 15 días" items={h.agenda.d15} />
      <Agenda titulo="De 16 a 30 días" items={h.agenda.d30} />
      {h.costo_cambios_30d_usd != null && <span className="sec">Cambios de los próximos 30 días: <b>{dinero(h.costo_cambios_30d_usd)}</b> (solo los que tienen precio anotado).</span>}
      {!!h.neumaticos.al_remanente.length && (
        <section className="pila" style={{ gap: 6 }}>
          <h3 style={{ margin: 0 }}>Neumáticos que llegan a 1,5 mm (30 días)</h3>
          <div className="tabla-wrap"><table><thead><tr><th>Activo</th><th>Posición</th><th>Medida</th><th>Fecha</th></tr></thead>
            <tbody>{h.neumaticos.al_remanente.map((x, i) => <tr key={i}><td>{x.activo}</td><td>{x.posicion}</td><td>{x.medida}</td><td>{fecha(x.fecha)}</td></tr>)}</tbody></table></div>
        </section>
      )}
      {!!h.neumaticos.comprar.length && (
        <section className="pila" style={{ gap: 6 }}>
          <h3 style={{ margin: 0 }}>Neumáticos por comprar</h3>
          <div className="tabla-wrap"><table><thead><tr><th>Medida</th><th className="num">Hacen falta</th><th className="num">En inventario</th><th className="num">Comprar</th></tr></thead>
            <tbody>{h.neumaticos.comprar.map((x, i) => <tr key={i}><td>{x.medida}</td><td className="num">{x.necesarios}</td><td className="num">{x.en_inventario}</td><td className="num"><b>{x.faltan}</b></td></tr>)}</tbody></table></div>
        </section>
      )}
      {!!h.comprar_fluidos.length && (
        <section className="pila" style={{ gap: 6 }}>
          <h3 style={{ margin: 0 }}>Lubricantes y fluidos por comprar (30 días)</h3>
          <div className="tabla-wrap"><table><thead><tr><th>Producto</th><th className="num">Hace falta</th><th className="num">Hay</th><th className="num">Comprar</th></tr></thead>
            <tbody>{h.comprar_fluidos.map((x, i) => <tr key={i}><td>{x.producto}</td><td className="num">{numero(x.hace_falta, 1)} {x.unidad}</td><td className="num">{numero(x.hay, 1)}</td><td className="num"><b>{numero(x.comprar, 1)}</b></td></tr>)}</tbody></table></div>
        </section>
      )}
      {!!h.lecturas_atrasadas.length && (
        <section className="pila" style={{ gap: 6 }}>
          <h3 style={{ margin: 0 }}>Lecturas atrasadas</h3>
          <span>{h.lecturas_atrasadas.map((x) => `${x.activo} (${x.dias_sin_lectura == null ? 'nunca' : `${x.dias_sin_lectura} días`})`).join(' · ')}</span>
        </section>
      )}
    </div>
  )
}
