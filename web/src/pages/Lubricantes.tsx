// Acumulado de lubricantes y grasa (Andrea, 6/dic/2026, versión pago):
// cuánto se usó y cuánto costó, por tipo, marca, producto y viscosidad.
// Al tocar una fila se ve dónde se usó: por activo y cada servicio. Es un
// costo sensible y el cliente tiene que poder ver el detalle.
import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEmpresa } from '../lib/empresa'
import { COMPONENTES, etiqueta } from '../lib/catalogos'
import { dinero, fecha, numero } from '../lib/formato'
import { agruparFluidos, usosDeFluidos, type AgruparFluidos, type GrupoFluido } from '../lib/calculos'
import { useCatalogoFluidos } from '../components/fluidos'
import { Bloqueado } from '../components/costoCompleto'
import { desdePeriodo } from '../components/costoOperacion'
import { Metrica, Pill, Vacio } from '../components/ui'
import { PrevisionFluidos } from '../components/prevision'
import { FiltrosPorReferencia, InventarioFluidos } from '../components/inventarioFluidos'

const PERIODOS: Record<string, string> = { '2': 'Últimos 3 meses', '5': 'Últimos 6 meses', '11': 'Últimos 12 meses', todo: 'Todo el historial' }
const POR: Record<AgruparFluidos, string> = { tipo: 'Tipo', marca: 'Marca', producto: 'Producto', viscosidad: 'Viscosidad' }

const cantidad = (g: { litros: number; kilos: number }) =>
  [g.litros ? `${numero(g.litros, 1)} Lt` : null, g.kilos ? `${numero(g.kilos, 1)} Kg` : null].filter(Boolean).join(' + ') || '—'

export default function Lubricantes() {
  const e = useEmpresa()
  const catalogo = useCatalogoFluidos()
  const [periodo, setPeriodo] = useState('5')
  const [por, setPor] = useState<AgruparFluidos>('tipo')
  const [abierto, setAbierto] = useState<string | null>(null)
  const desde = desdePeriodo(periodo)
  const hasta = new Date().toISOString().slice(0, 10)
  const usos = useMemo(() => usosDeFluidos(e.datos, desde, hasta, catalogo), [e.datos, desde, hasta, catalogo])
  const grupos = useMemo(() => agruparFluidos(usos, por), [usos, por])
  const total = grupos.reduce((t, g) => ({ litros: t.litros + g.litros, kilos: t.kilos + g.kilos, costo: t.costo + g.costo }), { litros: 0, kilos: 0, costo: 0 })
  const sarego = usos.filter((u) => u.sarego).reduce((t, u) => t + u.costo, 0)
  if (e.reportesBloqueados) return <div className="aviso error">Este reporte vuelve cuando sincronices este equipo con internet.</div>

  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="titulo-pagina">
        <div>
          <h1>Lubricantes, fluidos y grasas</h1>
          <div className="sec chico">Lo que hay en inventario, lo que se va a necesitar y lo usado con su costo (solo el producto: sin filtros ni mano de obra).</div>
        </div>
        <select value={periodo} onChange={(x) => setPeriodo(x.target.value)} style={{ maxWidth: 200 }}>
          {Object.entries(PERIODOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <InventarioFluidos />
      <PrevisionFluidos />
      <InventarioFluidos clase="filtro" />
      <FiltrosPorReferencia />
      <Bloqueado que="El acumulado de lubricantes y grasa" funcion="consumo_fluidos">
        <div className="grid grid-4">
          <Metrica valor={dinero(total.costo)} etiqueta="Costo de lubricantes y grasa" />
          <Metrica valor={`${numero(total.litros, 1)} Lt`} etiqueta="Lubricante" />
          <Metrica valor={`${numero(total.kilos, 1)} Kg`} etiqueta="Grasa" />
          <Metrica valor={total.costo ? `${numero((sarego / total.costo) * 100, 0)} %` : '—'} etiqueta="Del costo, productos del distribuidor" />
        </div>
        <div className="fila" role="group" aria-label="Agrupar por">
          <span className="chico sec">Agrupar por:</span>
          {(Object.keys(POR) as AgruparFluidos[]).map((k) => (
            <button key={k} type="button" className={'chico' + (por === k ? ' primario' : '')} aria-pressed={por === k} onClick={() => { setPor(k); setAbierto(null) }}>{POR[k]}</button>
          ))}
        </div>
        {grupos.length === 0 ? (
          <Vacio>Sin cambios, rellenos ni engrases en el periodo.</Vacio>
        ) : (
          <div className="tarjeta tabla-wrap" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr><th>{POR[por]}</th><th className="num">Cantidad</th><th className="num">Costo</th><th className="num">Costo por Lt / Kg</th><th className="num">Servicios</th><th className="num">% del costo</th></tr>
              </thead>
              <tbody>
                {grupos.map((g) => (
                  <Fragment key={g.clave}>
                    <tr className="clic" onClick={() => setAbierto(abierto === g.clave ? null : g.clave)} aria-expanded={abierto === g.clave}>
                      <td><b>{abierto === g.clave ? '▾' : '▸'} {g.clave}</b></td>
                      <td className="num">{cantidad(g)}</td>
                      <td className="num"><b>{dinero(g.costo)}</b></td>
                      <td className="num">{g.litros + g.kilos > 0 ? dinero(g.costo / (g.litros + g.kilos)) : '—'}</td>
                      <td className="num">{g.usos.length}</td>
                      <td className="num">{total.costo ? `${numero((g.costo / total.costo) * 100, 1)} %` : '—'}</td>
                    </tr>
                    {abierto === g.clave && (
                      <tr>
                        <td colSpan={6} style={{ background: 'var(--superficie-2)' }}>
                          <Detalle g={g} base={`/e/${e.empresa!.id}`} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
                <tr style={{ background: 'var(--superficie-2)' }}>
                  <td><b>Total</b></td>
                  <td className="num"><b>{cantidad(total)}</b></td>
                  <td className="num"><b>{dinero(total.costo)}</b></td>
                  <td colSpan={3} />
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <span className="sec chico">
          El tipo sale del compartimiento donde se usó. La viscosidad se lee del nombre del producto (15W-40, 80W-90, ISO VG 68, NLGI 2…); si no la dice, queda "Sin indicar".
          Lubricante en Lt y grasa en Kg: no se suman entre sí.
        </span>
      </Bloqueado>
    </div>
  )
}

/** Dónde se usó: resumen por activo y cada servicio. */
function Detalle({ g, base }: { g: GrupoFluido; base: string }) {
  const porActivo = new Map<string, { codigo: string; id: string | null; litros: number; kilos: number; costo: number }>()
  for (const u of g.usos) {
    const k = u.activo?.id ?? '—'
    const x = porActivo.get(k) ?? { codigo: u.activo?.codigo ?? '—', id: u.activo?.id ?? null, litros: 0, kilos: 0, costo: 0 }
    if (u.unidad === 'Kg') x.kilos += u.cantidad
    else x.litros += u.cantidad
    x.costo += u.costo
    porActivo.set(k, x)
  }
  return (
    <div className="pila" style={{ gap: 10, padding: '6px 4px' }}>
      <div className="fila" style={{ gap: 6 }}>
        {[...porActivo.values()].sort((a, b) => b.costo - a.costo).map((a) => (
          <span key={a.codigo} className="pill">{a.codigo}: {cantidad(a)} · {dinero(a.costo)}</span>
        ))}
      </div>
      <table>
        <thead>
          <tr><th>Fecha</th><th>Activo</th><th>Compartimiento</th><th>Servicio</th><th>Producto</th><th className="num">Cantidad</th><th className="num">Costo</th></tr>
        </thead>
        <tbody>
          {g.usos.map((u) => (
            <tr key={u.servicio.id}>
              <td className="chico">{fecha(u.servicio.fecha)}</td>
              <td>{u.activo ? <Link to={`${base}/activos/${u.activo.id}`}>{u.activo.codigo}</Link> : '—'}</td>
              <td className="chico">{u.componente ? etiqueta(COMPONENTES, u.componente) : 'General'}</td>
              <td className="chico">{u.servicio.tipo === 'cambio' ? 'Cambio' : u.servicio.tipo === 'relleno' ? 'Relleno' : 'Engrase'}</td>
              <td className="chico">{u.producto} {u.sarego ? <Pill tono="ok">Distribuidor</Pill> : <Pill>Otro proveedor</Pill>}<div className="sec">{u.viscosidad}</div></td>
              <td className="num chico">{numero(u.cantidad, 1)} {u.unidad}</td>
              <td className="num chico">{dinero(u.costo)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
