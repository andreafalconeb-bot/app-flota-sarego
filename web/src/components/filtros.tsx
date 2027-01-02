// Filtros de cada compartimiento: MARCA + REFERENCIA (Andrea, 7/dic/2026)
// y sus equivalencias entre marcas (versión paga). Las equivalencias las
// busca la Edge Function flota-equivalencias (internet + IA, solo lo que
// aparece en las fuentes) y quedan "a verificar" hasta que el personal de
// SAREGO las confirma. Ver la migración 0154.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useEmpresa } from '../lib/empresa'
import { COMPONENTES, FILTROS_DE_COMPONENTE, FILTROS_OTROS, TIPOS_FILTRO, etiqueta } from '../lib/catalogos'
import { filtrosDeCompartimiento, otrosFiltrosDelActivo } from '../lib/calculos'
import type { Activo, Compartimiento, Equivalencia, Filtro } from '../lib/tipos'
import { tieneIntervalo, vidaFiltro, type VidaFiltro } from '../lib/filtros'
import { fecha as fFecha, numero } from '../lib/formato'
import { FormServicio } from './formularios'
import { Ayuda, ErrorMsg, Modal, Pill, Vacio, mensajeError } from './ui'
import { Bloqueado } from './costoCompleto'

export const normalizarRef = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '')
export const textoFiltro = (f: { marca: string; referencia: string }) => `${f.marca.toUpperCase()} ${f.referencia.toUpperCase()}`

/**
 * Filtros del compartimiento en su tarjeta, compactos: "🔧 2 filtros ·
 * Ver". La lista, con equivalencias, se abre aparte (Andrea, 7/dic/2026:
 * "se llena demasiado la ficha").
 */
export function FiltrosCompartimiento({ activo, comp }: { activo: Activo; comp: Compartimiento }) {
  const e = useEmpresa()
  const [abierto, setAbierto] = useState(false)
  const permitidos = FILTROS_DE_COMPONENTE[comp.componente] ?? []
  if (!permitidos.length) return null
  const lista = filtrosDeCompartimiento(e.datos.filtros, comp)
  if (!lista.length && !e.puedeEscribir) return null
  return (
    <div className="fichas chico">
      <span className="sec">🔧 {lista.length ? `${lista.length} ${lista.length === 1 ? 'filtro' : 'filtros'}` : 'Filtros: sin anotar'}</span>
      <button type="button" className="chico" onClick={() => setAbierto(true)}>{lista.length ? 'Ver' : '+ Anotar'}</button>
      {abierto && <ListaFiltros activo={activo} comp={comp} titulo={`Filtros · ${etiqueta(COMPONENTES, comp.componente)}`} lista={lista} onCerrar={() => setAbierto(false)} />}
    </div>
  )
}

/** "Otros filtros" del activo: combustible, aire, cabina… (no son de un lubricante). */
export function OtrosFiltros({ activo }: { activo: Activo }) {
  const e = useEmpresa()
  const [abierto, setAbierto] = useState(false)
  const lista = otrosFiltrosDelActivo(e.datos.filtros, e.datos.compartimientos, activo.id)
  if (!lista.length && !e.puedeEscribir) return null
  return (
    <section className="tarjeta pila" style={{ margin: 0 }}>
      <div className="fila-entre">
        <h3>Otros filtros</h3>
        <button className="chico" onClick={() => setAbierto(true)}>{lista.length ? 'Ver y editar' : '+ Anotar'}</button>
      </div>
      <span className="chico sec">
        {lista.length
          ? lista.map((f) => `${etiqueta(TIPOS_FILTRO, f.tipo)}: ${textoFiltro(f)}${f.cantidad > 1 ? ` ×${f.cantidad}` : ''}`).join(' · ')
          : 'Combustible, separador de agua, aire, cabina… los que no son de un compartimiento de lubricante.'}
      </span>
      {abierto && <ListaFiltros activo={activo} comp={null} titulo="Otros filtros del activo" lista={lista} onCerrar={() => setAbierto(false)} />}
    </section>
  )
}

/** La lista de filtros con sus equivalencias, y el botón para editarla. */
function ListaFiltros({ activo, comp, titulo, lista, onCerrar }: { activo: Activo; comp: Compartimiento | null; titulo: string; lista: Filtro[]; onCerrar: () => void }) {
  const e = useEmpresa()
  const [editar, setEditar] = useState(lista.length === 0)
  const [equiv, setEquiv] = useState<Filtro | null>(null)
  const [cambiar, setCambiar] = useState<Filtro | null>(null)
  if (cambiar) return <FormServicio activo={activo} filtroInicial={cambiar.id} abierto onCerrar={onCerrar} />
  if (editar) return <FormFiltros activo={activo} comp={comp} lista={lista} onCerrar={onCerrar} />
  return (
    <Modal abierto titulo={titulo} onCerrar={onCerrar} pie={e.puedeEscribir ? <button className="primario" onClick={() => setEditar(true)}>Editar filtros</button> : undefined}>
      <table>
        <thead><tr><th>Tipo</th><th>Marca y referencia</th><th className="num">Cant.</th><th>Vida</th><th /></tr></thead>
        <tbody>
          {lista.map((f) => (
            <tr key={f.id}>
              <td className="chico">{etiqueta(TIPOS_FILTRO, f.tipo)}</td>
              <td className="mono"><b>{textoFiltro(f)}</b></td>
              <td className="num">{f.cantidad}</td>
              <td className="chico"><TextoVida v={vidaFiltro(f, activo, e.datos)} intervalo={tieneIntervalo(f)} /></td>
              <td className="fila">
                {e.puedeEscribir && <button type="button" className="chico" onClick={() => setCambiar(f)}>Cambiar</button>}
                <button type="button" className="chico" onClick={() => setEquiv(f)}>⇄ Equivalencias</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {equiv && <Equivalencias filtro={equiv} onCerrar={() => setEquiv(null)} />}
    </Modal>
  )
}

/** Vida del filtro: con intervalo propio, lo que le queda; sin él, sigue al lubricante. */
export function TextoVida({ v, intervalo }: { v: VidaFiltro; intervalo: boolean }) {
  const u = v.unidad === 'km' ? 'km' : 'h'
  const desde = v.desde != null ? `${numero(v.desde, 0)} ${u} desde el último cambio` : null
  if (!intervalo) return <span className="sec">Con el lubricante{desde ? ` · ${desde}` : v.ultimo ? '' : ' · sin cambio anotado'}</span>
  if (v.estado === 'sin_datos') return <span className="sec">Sin cambio anotado</span>
  const pct = Math.round((v.pct ?? 0) * 100)
  const color = v.estado === 'vencido' ? 'var(--critico)' : v.estado === 'proximo' ? 'var(--alerta)' : undefined
  return (
    <span>
      <b style={color ? { color } : undefined}>{v.estado === 'vencido' ? 'Le toca' : `${pct} %`}</b>
      {v.fecha && v.estado !== 'vencido' && <span className="sec"> · ≈ {fFecha(v.fecha)}</span>}
      {desde && <div className="sec">{desde}</div>}
    </span>
  )
}

type Fila = { id?: string; tipo: string; marca: string; referencia: string; cantidad: string; km: string; horas: string; dias: string }
const txtN = (n: number | null | undefined) => (n == null ? '' : String(n))
const numN = (t: string) => { const n = Number(t.replace(',', '.')); return t.trim() && n > 0 ? n : null }

/** Editar los filtros de un compartimiento (solo los de su área) o los "otros" del activo. */
function FormFiltros({ activo, comp, lista, onCerrar }: { activo: Activo; comp: Compartimiento | null; lista: Filtro[]; onCerrar: () => void }) {
  const e = useEmpresa()
  const permitidos = comp ? FILTROS_DE_COMPONENTE[comp.componente] ?? [] : FILTROS_OTROS
  const [filas, setFilas] = useState<Fila[]>(() =>
    lista.length
      ? lista.map((f) => ({ id: f.id, tipo: permitidos.includes(f.tipo) ? f.tipo : permitidos[0], marca: f.marca, referencia: f.referencia, cantidad: String(f.cantidad), km: txtN(f.intervalo_km), horas: txtN(f.intervalo_horas), dias: txtN(f.intervalo_dias) }))
      : [{ tipo: permitidos[0], marca: '', referencia: '', cantidad: '1', km: '', horas: '', dias: '' }],
  )
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const set = (i: number, k: keyof Fila, v: string) => setFilas(filas.map((f, j) => (j === i ? { ...f, [k]: v } : f)))
  const opciones = Object.fromEntries(permitidos.map((k) => [k, TIPOS_FILTRO[k]]))

  const guardar = async () => {
    setError(null)
    const llenas = filas.filter((f) => f.marca.trim() || f.referencia.trim())
    if (llenas.find((f) => !f.marca.trim() || !f.referencia.trim())) return setError('Cada filtro lleva MARCA y REFERENCIA.')
    setEnviando(true)
    try {
      for (const f of llenas) {
        // Un filtro de otra área anotado aquí antes pasa a su lugar al guardarlo
        const enOtros = !comp
        await e.guardar('filtros', {
          ...(f.id ? lista.find((x) => x.id === f.id) : {}),
          activo_id: activo.id, compartimiento_id: enOtros ? null : comp!.id, tipo: f.tipo,
          marca: f.marca.trim().toUpperCase(), referencia: f.referencia.trim().toUpperCase(),
          cantidad: Math.max(1, Math.round(Number(f.cantidad) || 1)), notas: null,
          intervalo_km: numN(f.km), intervalo_horas: numN(f.horas), intervalo_dias: numN(f.dias) != null ? Math.round(numN(f.dias)!) : null,
        })
      }
      for (const x of lista.filter((x) => !llenas.some((f) => f.id === x.id))) await e.borrar('filtros', x.id)
      onCerrar()
    } catch (x) {
      setError(mensajeError(x))
    } finally {
      setEnviando(false)
    }
  }
  return (
    <Modal abierto titulo={comp ? `Filtros · ${etiqueta(COMPONENTES, comp.componente)}` : 'Otros filtros del activo'} ancho="grande" onCerrar={onCerrar} pie={<><button onClick={onCerrar}>Cancelar</button><button className="primario" disabled={enviando} onClick={() => void guardar()}>Guardar</button></>}>
      <span className="sec chico">
        {comp
          ? <>Solo los filtros de este compartimiento ({permitidos.map((k) => TIPOS_FILTRO[k].toLowerCase()).join(', ')}). Combustible, aire y cabina van en "Otros filtros".</>
          : <>Los que no son de un compartimiento de lubricante: combustible, separador de agua, aire, cabina…</>}{' '}
        Anota MARCA + REFERENCIA tal como vienen en la caja o en el manual.{' '}
        <Ayuda texto="La referencia exacta permite pedir el filtro correcto y buscar sus equivalencias en otras marcas (versión completa)." />
      </span>
      <table>
        <thead><tr><th>Tipo</th><th>Marca</th><th>Referencia</th><th>Cant.</th><th>Cambio propio cada <Ayuda texto="Vacío: se cambia con el lubricante (viene marcado en el cambio y se puede desmarcar). Con un intervalo, el filtro es otro componente: tiene su propia vida y su propio cambio (por ejemplo, el de combustible)." /></th><th /></tr></thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i}>
              <td><select value={f.tipo} onChange={(x) => set(i, 'tipo', x.target.value)}>{Object.entries(opciones).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
              <td><input value={f.marca} onChange={(x) => set(i, 'marca', x.target.value)} placeholder="Ej.: Fleetguard" /></td>
              <td><input value={f.referencia} onChange={(x) => set(i, 'referencia', x.target.value)} placeholder="Ej.: LF9009" className="mono" /></td>
              <td style={{ width: 70 }}><input inputMode="numeric" value={f.cantidad} onChange={(x) => set(i, 'cantidad', x.target.value)} /></td>
              <td>
                <span className="fila" style={{ gap: 4, flexWrap: 'nowrap' }}>
                  {activo.medidor !== 'horas' && <input inputMode="numeric" aria-label="km" placeholder="km" value={f.km} onChange={(x) => set(i, 'km', x.target.value)} style={{ width: 80 }} />}
                  {activo.medidor !== 'km' && <input inputMode="numeric" aria-label="horas" placeholder="horas" value={f.horas} onChange={(x) => set(i, 'horas', x.target.value)} style={{ width: 70 }} />}
                  <input inputMode="numeric" aria-label="días" placeholder="días" value={f.dias} onChange={(x) => set(i, 'dias', x.target.value)} style={{ width: 60 }} />
                </span>
              </td>
              <td><button type="button" className="chico" aria-label="Quitar" onClick={() => setFilas(filas.filter((_, j) => j !== i))}>✕</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="chico" style={{ alignSelf: 'flex-start' }} onClick={() => setFilas([...filas, { tipo: permitidos.find((t) => !filas.some((f) => f.tipo === t)) ?? permitidos[0], marca: '', referencia: '', cantidad: '1', km: '', horas: '', dias: '' }])}>+ Otro filtro</button>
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
            <span className="sec chico">Verificadas por tu distribuidor, y sugeridas con su fuente (a verificar antes de comprar).</span>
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
                      {x.fuente_url ? <a href={x.fuente_url} target="_blank" rel="noreferrer">{new URL(x.fuente_url).hostname}</a> : x.origen === 'sarego' ? 'Tu distribuidor' : '—'}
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
