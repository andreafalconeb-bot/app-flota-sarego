// Vida útil de cada lubricante y previsión de compras (Andrea, 6/dic/2026):
// barra con el % de vida restante y la fecha aproximada del cambio, y la
// previsión de los próximos N días (30 por defecto) de lubricantes, grasa
// y neumáticos, proyectando el uso de cada activo. Para neumáticos se
// compara con el stock: es una ayuda para la compra.
import { previsionFiltros } from '../lib/filtros'
import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEmpresa } from '../lib/empresa'
import { COMPONENTES, FILTROS_DE_COMPONENTE, TIPOS_FILTRO, etiqueta } from '../lib/catalogos'
import { dinero, fecha, nombreNeumatico, numero } from '../lib/formato'
import { nombrePosicion, posicionesDe } from '../lib/ejes'
import { USO_MAXIMO_DIA, claveFluido, existenciasFluidos, filtrosDePrevision, lecturasActivo, previsionFluidos, previsionNeumaticos, ritmoBruto, vidaFluido } from '../lib/calculos'
import type { Activo, Compartimiento } from '../lib/tipos'
import { Bloqueado } from './costoCompleto'
import { Pill, Vacio, num } from './ui'

/** Barra de vida útil restante del lubricante o grasa de un compartimiento. */
export function BarraVida({ comp, activo }: { comp: Compartimiento; activo: Activo }) {
  const { datos } = useEmpresa()
  const v = vidaFluido(comp, activo, datos)
  if (!v) return null
  const u = activo.medidor === 'horas' ? 'horas' : 'km'
  const bruto = ritmoBruto(lecturasActivo(activo, datos, u))
  const dudoso = bruto != null && bruto > USO_MAXIMO_DIA[u] ? bruto : null
  const pct = Math.round(v.pct * 100)
  const tono = pct <= 10 ? 'critico' : pct <= 30 ? 'alerta' : 'ok'
  return (
    <div className="vida" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Vida útil restante ${pct} %`}>
      <div className="vida-barra"><span className={'vida-' + tono} style={{ width: `${Math.max(pct, 2)}%` }} /></div>
      <span className="chico">
        Le queda <b>{pct} %</b> de vida útil
        {v.fecha ? <> · cambio aprox. el <b>{fecha(v.fecha)}</b></> : dudoso ? <span style={{ color: 'var(--critico)' }}> · sus lecturas dan {numero(dudoso)} {activo.medidor === 'horas' ? 'h' : 'km'} por día, que no es creíble: revisa el registro de lecturas</span> : ' · sin lecturas suficientes para estimar la fecha'}
        <span className="sec"> ({v.manda === 'dias' ? 'por días' : activo.medidor === 'horas' ? 'por horas' : 'por km'})</span>
      </span>
    </div>
  )
}

/** Botón + selector de días que abre una previsión. */
function ConDias({ titulo, children }: { titulo: string; children: (dias: number) => React.ReactNode }) {
  const [abierto, setAbierto] = useState(false)
  const [dias, setDias] = useState('30')
  const n = Math.max(1, Math.min(365, Math.round(num(dias) ?? 30)))
  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <button className={abierto ? '' : 'primario'} onClick={() => setAbierto(!abierto)}>{abierto ? 'Cerrar previsión' : titulo}</button>
        {abierto && (
          <label className="fila chico">
            Próximos <input inputMode="numeric" value={dias} onChange={(e) => setDias(e.target.value)} style={{ width: 70 }} /> días
          </label>
        )}
      </div>
      {abierto && children(n)}
    </section>
  )
}

const cant = (v: number, u: string) => `${numero(v, 1)} ${u}`

/** Lubricante y grasa que hacen falta en los próximos días. */
export function PrevisionFluidos() {
  return (
    <ConDias titulo="Previsión de lubricantes, grasa y filtros">
      {(dias) => (
        <Bloqueado que="La previsión de compras" funcion="prevision">
          <CuerpoFluidos dias={dias} />
        </Bloqueado>
      )}
    </ConDias>
  )
}

function CuerpoFluidos({ dias }: { dias: number }) {
  const e = useEmpresa()
  const r = useMemo(() => previsionFluidos(e.datos, dias), [e.datos, dias])
  const [abierto, setAbierto] = useState<string | null>(null)
  const grupos = useMemo(() => {
    const m = new Map<string, { producto: string; codigo: string | null; unidad: string; cantidad: number; costo: number; sinPrecio: boolean; items: typeof r.necesidades }>()
    for (const x of r.necesidades) {
      const k = `${x.producto}|${x.unidad}`
      const g = m.get(k) ?? { producto: x.producto, codigo: x.codigo, unidad: x.unidad, cantidad: 0, costo: 0, sinPrecio: false, items: [] }
      g.cantidad += x.cantidad
      g.costo += x.costo ?? 0
      g.sinPrecio ||= x.costo == null
      g.items.push(x)
      m.set(k, g)
    }
    return [...m.values()].sort((a, b) => b.cantidad - a.cantidad)
  }, [r])
  const total = grupos.reduce((t, g) => t + g.costo, 0)
  const base = `/e/${e.empresa!.id}`
  // Inventario (0186): lo que hay de cada producto, sumando todos los sitios
  const hay = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of existenciasFluidos(e.datos.fluidoMovimientos)) m.set(x.clave, (m.get(x.clave) ?? 0) + x.cantidad)
    return m
  }, [e.datos.fluidoMovimientos])
  const conInventario = e.datos.fluidoMovimientos.some((m) => m.clase !== 'filtro')
  return (
    <div className="pila" style={{ gap: 10 }}>
      <span className="chico sec">
        Cambios que tocan en los próximos {dias} días al ritmo de uso de cada activo, y rellenos estimados con lo que se rellenó en los últimos 6 meses.
        El costo usa el último precio pagado por Lt o Kg en cada compartimiento.
      </span>
      {grupos.length === 0 ? (
        <Vacio>No se prevén cambios ni rellenos en esos días.</Vacio>
      ) : (
        <table>
          <thead><tr><th>Producto</th><th className="num">Cantidad</th>{conInventario && <th className="num">En inventario</th>}<th className="num">Costo estimado</th><th className="num">Activos</th></tr></thead>
          <tbody>
            {grupos.map((g) => (
              <Fragment key={g.producto + g.unidad}>
                <tr className="clic" onClick={() => setAbierto(abierto === g.producto ? null : g.producto)}>
                  <td><b>{abierto === g.producto ? '▾' : '▸'} {g.producto}</b></td>
                  <td className="num"><b>{cant(g.cantidad, g.unidad)}</b></td>
                  {conInventario && (() => {
                    const h = Math.max(0, hay.get(claveFluido({ producto: g.producto, producto_codigo: g.codigo })) ?? 0)
                    return <td className="num">{cant(h, g.unidad)}{h + 0.0005 < g.cantidad && <div className="chico" style={{ color: 'var(--critico)' }}>comprar {cant(g.cantidad - h, g.unidad)}</div>}</td>
                  })()}
                  <td className="num">{dinero(g.costo)}{g.sinPrecio && <div className="sec chico">falta precio de algunos</div>}</td>
                  <td className="num">{new Set(g.items.map((x) => x.activo.id)).size}</td>
                </tr>
                {abierto === g.producto && (
                  <tr>
                    <td colSpan={conInventario ? 5 : 4} style={{ background: 'var(--superficie-2)' }}>
                      <table>
                        <tbody>
                          {g.items.map((x, i) => (
                            <tr key={i}>
                              <td className="chico">{x.clase === 'cambio' ? fecha(x.fecha) : 'en el periodo'}</td>
                              <td><Link to={`${base}/activos/${x.activo.id}`}>{x.activo.codigo}</Link></td>
                              <td className="chico">{etiqueta(COMPONENTES, x.comp.componente)}</td>
                              <td className="chico">{x.clase === 'cambio' ? (x.veces > 1 ? `${x.veces} cambios` : 'Cambio') : 'Rellenos estimados'}</td>
                              <td className="num chico">{cant(x.cantidad, x.unidad)}</td>
                              <td className="num chico">{x.costo != null ? dinero(x.costo) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            <tr style={{ background: 'var(--superficie-2)' }}><td><b>Total estimado</b></td><td />{conInventario && <td />}<td className="num"><b>{dinero(total)}</b></td><td /></tr>
          </tbody>
        </table>
      )}
      <FiltrosPrevistos necesidades={r.necesidades} dias={dias} />
      {r.sinDatos.length > 0 && (
        <details className="chico">
          <summary>{r.sinDatos.length} compartimientos no se pueden prever (sin cambios registrados o sin intervalo)</summary>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {r.sinDatos.map((x) => <li key={x.comp.id}>{x.activo.codigo} · {etiqueta(COMPONENTES, x.comp.componente)}: {x.motivo}</li>)}
          </ul>
        </details>
      )}
    </div>
  )
}

/** Neumáticos que hacen falta en los próximos días, contra el stock. */
export function PrevisionNeumaticos() {
  return (
    <ConDias titulo="Previsión de neumáticos">
      {(dias) => (
        <Bloqueado que="La previsión de compras" funcion="prevision">
          <CuerpoNeumaticos dias={dias} />
        </Bloqueado>
      )}
    </ConDias>
  )
}

function CuerpoNeumaticos({ dias }: { dias: number }) {
  const e = useEmpresa()
  const r = useMemo(() => previsionNeumaticos(e.datos, dias, undefined, (a) => posicionesDe(a.configuracion)), [e.datos, dias])
  const faltan = r.stock.filter((s) => s.faltan > 0)
  const vacias = r.necesidades.filter((x) => x.motivo === 'vacia')
  const sinStockVacias = vacias.filter((x) => (r.stock.find((s) => s.medida === x.medida)?.faltan ?? 0) > 0)
  const base = `/e/${e.empresa!.id}`
  return (
    <div className="pila" style={{ gap: 10 }}>
      <span className="chico sec">
        Los montados que llegan a 1,5 mm en los próximos {dias} días al ritmo de uso de su activo, y las posiciones vacías, contra el inventario por medida
        (nuevos o renovados, y usados con banda útil).
      </span>
      {faltan.length > 0 && (
        <div className="aviso error pila" style={{ gap: 4 }} role="alert">
          <b>El stock no cubre lo que hace falta:</b>
          {faltan.map((s) => <span key={s.medida}>Comprar <b>{s.faltan}</b> de <b className="mono">{s.medida}</b> (hacen falta {s.necesarios}, hay {s.nuevos + s.usados}).</span>)}
        </div>
      )}
      {sinStockVacias.length > 0 && (
        <div className="aviso error chico" role="alert">
          <b>Vehículos sin neumáticos para montar:</b> {sinStockVacias.map((x) => `${x.activo.codigo} (${nombrePosicion(x.posicion)}, ${x.medida})`).join(' · ')}.
        </div>
      )}
      {r.stock.length === 0 ? (
        <Vacio>No se prevé cambiar neumáticos en esos días.</Vacio>
      ) : (
        <table>
          <thead><tr><th>Medida</th><th className="num">Hacen falta</th><th className="num">Nuevos en stock</th><th className="num">Usados útiles</th><th className="num">Faltan</th></tr></thead>
          <tbody>
            {r.stock.map((s) => (
              <tr key={s.medida}>
                <td className="mono"><b>{s.medida}</b></td>
                <td className="num">{s.necesarios}</td>
                <td className="num">{s.nuevos}</td>
                <td className="num">{s.usados}</td>
                <td className="num">{s.faltan > 0 ? <Pill tono="critico">{s.faltan}</Pill> : <Pill tono="ok">0</Pill>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {r.necesidades.length > 0 && (
        <details className="chico">
          <summary>Detalle: {r.necesidades.length} {r.necesidades.length === 1 ? 'neumático' : 'neumáticos'} a cambiar o montar</summary>
          <table>
            <tbody>
              {r.necesidades.map((x, i) => (
                <tr key={i}>
                  <td>{fecha(x.fecha)}</td>
                  <td><Link to={`${base}/activos/${x.activo.id}?p=neumaticos`}>{x.activo.codigo}</Link></td>
                  <td>{nombrePosicion(x.posicion)}</td>
                  <td>{x.neumatico ? nombreNeumatico(x.neumatico) : '—'}</td>
                  <td className="mono">{x.medida}</td>
                  <td>{x.motivo === 'vacia' ? <Pill tono="alerta">Posición vacía</Pill> : 'Llega a 1,5 mm'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {r.sinNeumaticos.length > 0 && (
        <span className="chico sec">
          Sin neumáticos registrados (no se pueden prever): {r.sinNeumaticos.map((a) => a.codigo).join(', ')}. Cárgalos en la pestaña Neumáticos de cada activo.
        </span>
      )}
      {r.sinProyeccion > 0 && <span className="chico sec">{r.sinProyeccion} neumáticos montados todavía no tienen desgaste medido suficiente: no se pueden prever. Hazles inspección de profundidad.</span>}
    </div>
  )
}

/** Filtros que hacen falta: los que acompañan a los cambios previstos y los de cambio propio que tocan, contra el inventario. */
function FiltrosPrevistos({ necesidades, dias }: { necesidades: ReturnType<typeof previsionFluidos>['necesidades']; dias: number }) {
  const e = useEmpresa()
  const filtros = useMemo(() => previsionFiltros(e.datos, filtrosDePrevision(necesidades, e.datos.filtros, e.datos.compartimientos), dias), [necesidades, e.datos, dias])
  const cambiosSinFiltros = necesidades.filter((x) => x.clase === 'cambio' && (FILTROS_DE_COMPONENTE[x.comp.componente] ?? []).length > 0 && !e.datos.filtros.some((f) => f.compartimiento_id === x.comp.id))
  const llevaInventario = e.datos.fluidoMovimientos.some((m) => m.clase === 'filtro')
  const faltan = filtros.filter((f) => f.faltan > 0)
  if (!filtros.length && !necesidades.some((x) => x.clase === 'cambio')) return null
  return (
    <div className="pila" style={{ gap: 6 }}>
      <b className="chico">Filtros</b>
      {llevaInventario && faltan.length > 0 && (
        <div className="aviso alerta chico">Comprar antes del servicio: {faltan.map((f) => `${f.faltan} × ${f.marca} ${f.referencia}`).join(' · ')}.</div>
      )}
      {filtros.length === 0 ? (
        <span className="chico sec">Ninguno de los compartimientos con cambio previsto tiene sus filtros anotados (marca + referencia).</span>
      ) : (
        <table>
          <thead><tr><th>Tipo</th><th>Marca y referencia</th><th className="num">Hacen falta</th>{llevaInventario && <><th className="num">Hay</th><th className="num">Comprar</th></>}<th>Para</th></tr></thead>
          <tbody>
            {filtros.map((f) => (
              <tr key={f.clave}>
                <td className="chico">{etiqueta(TIPOS_FILTRO, f.tipo)}</td>
                <td className="mono"><b>{f.marca} {f.referencia}</b></td>
                <td className="num"><b>{f.cantidad}</b></td>
                {llevaInventario && <><td className="num">{f.hay}</td><td className="num"><b style={f.faltan ? { color: 'var(--critico)' } : undefined}>{f.faltan || '—'}</b></td></>}
                <td className="chico">{f.usos.map((u) => `${u.activo.codigo}${u.propio ? ' (cambio propio)' : ''} ${fecha(u.fecha)}`).join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!llevaInventario && filtros.length > 0 && <span className="chico sec">Lleva el inventario de filtros (más abajo) para saber cuáles comprar antes del servicio.</span>}
      {cambiosSinFiltros.length > 0 && filtros.length > 0 && (
        <span className="chico sec">Sin filtros anotados: {cambiosSinFiltros.map((x) => `${x.activo.codigo} · ${etiqueta(COMPONENTES, x.comp.componente)}`).join(', ')}.</span>
      )}
    </div>
  )
}
