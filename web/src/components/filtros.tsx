// Filtros de cada compartimiento: MARCA + REFERENCIA (Andrea, 7/dic/2026)
// y sus equivalencias entre marcas (versión paga). Las equivalencias las
// busca la Edge Function flota-equivalencias (internet + IA, solo lo que
// aparece en las fuentes) y quedan "a verificar" hasta que el personal de
// SAREGO las confirma. Ver la migración 0154.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useEmpresa } from '../lib/empresa'
import { FILTROS_DE_COMPONENTE, TIPOS_FILTRO, etiqueta } from '../lib/catalogos'
import type { Activo, Compartimiento, Equivalencia, Filtro } from '../lib/tipos'
import { Ayuda, ErrorMsg, Modal, Pill, Vacio, mensajeError } from './ui'
import { Bloqueado } from './costoCompleto'

export const normalizarRef = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '')
export const textoFiltro = (f: { marca: string; referencia: string }) => `${f.marca.toUpperCase()} ${f.referencia.toUpperCase()}`

/** Filtros del compartimiento en su tarjeta, con editar y equivalencias. */
export function FiltrosCompartimiento({ activo, comp }: { activo: Activo; comp: Compartimiento }) {
  const e = useEmpresa()
  const [editar, setEditar] = useState(false)
  const [equiv, setEquiv] = useState<Filtro | null>(null)
  const lista = e.datos.filtros.filter((f) => f.compartimiento_id === comp.id)
  if (!lista.length && !e.puedeEscribir) return null
  return (
    <div className="fichas chico">
      <span className="sec">🔧 Filtros:</span>
      {lista.map((f) => (
        <span key={f.id} className="ficha" title={etiqueta(TIPOS_FILTRO, f.tipo)}>
          <span className="sec">{etiqueta(TIPOS_FILTRO, f.tipo)}</span> <b className="mono">{textoFiltro(f)}</b>{f.cantidad > 1 ? ` ×${f.cantidad}` : ''}
          <button type="button" className="enlace" aria-label={`Equivalencias de ${textoFiltro(f)}`} title="Equivalencias en otras marcas" onClick={() => setEquiv(f)}>⇄</button>
        </span>
      ))}
      {!lista.length && <span className="sec">sin anotar</span>}
      {e.puedeEscribir && <button type="button" className="chico" onClick={() => setEditar(true)}>{lista.length ? 'Editar filtros' : '+ Anotar filtros'}</button>}
      {editar && <FormFiltros activo={activo} comp={comp} onCerrar={() => setEditar(false)} />}
      {equiv && <Equivalencias filtro={equiv} onCerrar={() => setEquiv(null)} />}
    </div>
  )
}

type Fila = { id?: string; tipo: string; marca: string; referencia: string; cantidad: string }

function FormFiltros({ activo, comp, onCerrar }: { activo: Activo; comp: Compartimiento; onCerrar: () => void }) {
  const e = useEmpresa()
  const existentes = e.datos.filtros.filter((f) => f.compartimiento_id === comp.id)
  const sugeridos = FILTROS_DE_COMPONENTE[comp.componente] ?? []
  const [filas, setFilas] = useState<Fila[]>(() =>
    existentes.length
      ? existentes.map((f) => ({ id: f.id, tipo: f.tipo, marca: f.marca, referencia: f.referencia, cantidad: String(f.cantidad) }))
      : [{ tipo: sugeridos[0] ?? 'otro', marca: '', referencia: '', cantidad: '1' }],
  )
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const set = (i: number, k: keyof Fila, v: string) => setFilas(filas.map((f, j) => (j === i ? { ...f, [k]: v } : f)))
  const opciones = Object.fromEntries([...sugeridos, ...Object.keys(TIPOS_FILTRO).filter((k) => !sugeridos.includes(k))].map((k) => [k, TIPOS_FILTRO[k]]))

  const guardar = async () => {
    setError(null)
    const llenas = filas.filter((f) => f.marca.trim() || f.referencia.trim())
    const incompleta = llenas.find((f) => !f.marca.trim() || !f.referencia.trim())
    if (incompleta) return setError('Cada filtro lleva MARCA y REFERENCIA.')
    setEnviando(true)
    try {
      for (const f of llenas) {
        await e.guardar('filtros', {
          ...(f.id ? existentes.find((x) => x.id === f.id) : {}),
          activo_id: activo.id, compartimiento_id: comp.id, tipo: f.tipo,
          marca: f.marca.trim().toUpperCase(), referencia: f.referencia.trim().toUpperCase(),
          cantidad: Math.max(1, Math.round(Number(f.cantidad) || 1)), notas: null,
        })
      }
      for (const x of existentes.filter((x) => !llenas.some((f) => f.id === x.id))) await e.borrar('filtros', x.id)
      onCerrar()
    } catch (x) {
      setError(mensajeError(x))
    } finally {
      setEnviando(false)
    }
  }
  return (
    <Modal abierto titulo="Filtros del compartimiento" ancho="grande" onCerrar={onCerrar} pie={<><button onClick={onCerrar}>Cancelar</button><button className="primario" disabled={enviando} onClick={() => void guardar()}>Guardar</button></>}>
      <span className="sec chico">
        Anota MARCA + REFERENCIA tal como vienen en la caja o en el manual. La caja automática lleva su kit de filtros (filtro + empaque).{' '}
        <Ayuda texto="La referencia exacta permite pedir el filtro correcto y buscar sus equivalencias en otras marcas (versión completa)." />
      </span>
      <table>
        <thead><tr><th>Tipo</th><th>Marca</th><th>Referencia</th><th>Cant.</th><th /></tr></thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i}>
              <td><select value={f.tipo} onChange={(x) => set(i, 'tipo', x.target.value)}>{Object.entries(opciones).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
              <td><input value={f.marca} onChange={(x) => set(i, 'marca', x.target.value)} placeholder="Ej.: Fleetguard" /></td>
              <td><input value={f.referencia} onChange={(x) => set(i, 'referencia', x.target.value)} placeholder="Ej.: LF9009" className="mono" /></td>
              <td style={{ width: 70 }}><input inputMode="numeric" value={f.cantidad} onChange={(x) => set(i, 'cantidad', x.target.value)} /></td>
              <td><button type="button" className="chico" aria-label="Quitar" onClick={() => setFilas(filas.filter((_, j) => j !== i))}>✕</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="chico" style={{ alignSelf: 'flex-start' }} onClick={() => setFilas([...filas, { tipo: sugeridos.find((t) => !filas.some((f) => f.tipo === t)) ?? 'otro', marca: '', referencia: '', cantidad: '1' }])}>+ Otro filtro</button>
      <ErrorMsg error={error} />
    </Modal>
  )
}

/** Equivalencias de un filtro en otras marcas (versión paga). */
export function Equivalencias({ filtro, onCerrar }: { filtro: { marca: string; referencia: string }; onCerrar: () => void }) {
  const e = useEmpresa()
  const [lista, setLista] = useState<Equivalencia[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ref = normalizarRef(filtro.referencia)
  const sarego = e.rol === 'sarego'

  const cargar = async () => {
    const { data, error: err } = await supabase
      .from('flota_filtro_equivalencias')
      .select('id, marca, referencia, marca_eq, referencia_eq, fuente_url, fuente_texto, estado, origen, created_at')
      .or(`referencia_n.eq.${ref},referencia_eq_n.eq.${ref}`)
      .neq('estado', 'rechazada')
    if (err) return setError(navigator.onLine ? mensajeError(err) : 'Para ver las equivalencias hace falta internet.')
    // Se muestra siempre "la otra" referencia, sea cual sea el sentido
    setLista(((data ?? []) as Equivalencia[]).map((x) => (normalizarRef(x.referencia) === ref ? x : { ...x, marca: x.marca_eq, referencia: x.referencia_eq, marca_eq: x.marca, referencia_eq: x.referencia })))
  }
  useEffect(() => { void cargar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const buscar = async () => {
    setBuscando(true)
    setError(null)
    setAviso(null)
    try {
      const { data, error: err } = await supabase.functions.invoke('flota-equivalencias', { body: { empresa_id: e.empresa!.id, marca: filtro.marca, referencia: filtro.referencia } })
      if (err) {
        let m = err.message
        try { m = (await (err as { context?: Response }).context?.json())?.error ?? m } catch { /* sin cuerpo */ }
        throw new Error(m)
      }
      setAviso(data?.nueva_busqueda ? (data.encontradas ? `Encontré ${data.encontradas} equivalencias en internet: quedan "a verificar".` : 'No encontré equivalencias confiables en internet para esa referencia.') : 'Esta referencia ya se buscó hace poco: te muestro lo que hay.')
      await cargar()
    } catch (x) {
      setError(mensajeError(x))
    } finally {
      setBuscando(false)
    }
  }

  const cambiarEstado = async (x: Equivalencia, estado: 'verificada' | 'rechazada') => {
    const { error: err } = await supabase.from('flota_filtro_equivalencias').update({ estado, verificada_at: new Date().toISOString() }).eq('id', x.id)
    if (err) return setError(mensajeError(err))
    await cargar()
  }

  const verificadas = (lista ?? []).filter((x) => x.estado === 'verificada')
  const sugeridas = (lista ?? []).filter((x) => x.estado === 'sugerida')
  return (
    <Modal abierto titulo={`Equivalencias de ${textoFiltro(filtro)}`} ancho="grande" onCerrar={onCerrar}>
      <Bloqueado que="Las equivalencias de filtros" funcion="equivalencias">
        <div className="pila" style={{ gap: 10 }}>
          <div className="fila-entre">
            <span className="sec chico">Verificadas por SAREGO, y sugeridas con su fuente (a verificar antes de comprar).</span>
            <button className="primario" disabled={buscando || !navigator.onLine} onClick={() => void buscar()}>{buscando ? 'Buscando…' : 'Buscar con IA en internet'}</button>
          </div>
          {aviso && <div className="aviso chico" role="status">{aviso}</div>}
          {lista === null ? (
            <Vacio>Cargando…</Vacio>
          ) : !lista.length ? (
            <Vacio>Todavía no hay equivalencias para esta referencia. Búscalas con IA.</Vacio>
          ) : (
            <table>
              <thead><tr><th>Marca</th><th>Referencia</th><th>Estado</th><th>Fuente</th>{sarego && <th />}</tr></thead>
              <tbody>
                {[...verificadas, ...sugeridas].map((x) => (
                  <tr key={x.id}>
                    <td>{x.marca_eq}</td>
                    <td className="mono"><b>{x.referencia_eq}</b></td>
                    <td>{x.estado === 'verificada' ? <Pill tono="ok">Verificada</Pill> : <Pill tono="alerta">A verificar</Pill>}</td>
                    <td className="chico">
                      {x.fuente_url ? <a href={x.fuente_url} target="_blank" rel="noreferrer">{new URL(x.fuente_url).hostname}</a> : x.origen === 'sarego' ? 'SAREGO' : '—'}
                      {x.fuente_texto && <div className="sec">«{x.fuente_texto.slice(0, 140)}…»</div>}
                    </td>
                    {sarego && (
                      <td>
                        {x.estado === 'sugerida' && (
                          <div className="fila" style={{ gap: 4, flexWrap: 'nowrap' }}>
                            <button className="chico" onClick={() => void cambiarEstado(x, 'verificada')}>Verificar</button>
                            <button className="chico" onClick={() => void cambiarEstado(x, 'rechazada')}>Rechazar</button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <span className="chico sec">
            La IA solo propone referencias que aparecen escritas en las páginas que encontró, y la app descarta las que no están en la fuente citada. Aun así,
            confirma medidas, rosca y especificación antes de cambiar de marca.
          </span>
          <ErrorMsg error={error} />
        </div>
      </Bloqueado>
    </Modal>
  )
}
