import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useEmpresa } from '../lib/empresa'
import { ESTADOS_NEUMATICO, RAZONES_DESECHO, etiqueta } from '../lib/catalogos'
import { dinero, fecha, serialNeumatico } from '../lib/formato'
import { nombrePosicion } from '../lib/ejes'
import { estadoProfundidad } from '../lib/calculos'
import { FormNeumatico } from '../components/formularios'
import { Pill, Vacio } from '../components/ui'
import { TarjetaFacturas } from '../components/facturas'
import { PrevisionNeumaticos } from '../components/prevision'
import { condiciones } from '../components/neumaticos'
import { claseNeumatico, profundidadIlogica, proyeccionNeumatico, resumenInventario, type FilaResumen } from '../lib/calculos'
import { dineroUnidad, textoProyeccion, un } from '../components/costoOperacion'
import type { Neumatico } from '../lib/tipos'

export default function Neumaticos() {
  const e = useEmpresa()
  const [estado, setEstado] = useState('')
  const [texto, setTexto] = useState('')
  const [editar, setEditar] = useState<Neumatico | 'nuevo' | null>(null)
  const base = `/e/${e.empresa!.id}`

  // Nuevo o usado, con la última profundidad conocida (compra, desmontaje o inspección)
  const conds = useMemo(() => condiciones(e.datos), [e.datos])
  const clase = (id: string) => claseNeumatico(e.datos.neumaticos.find((n) => n.id === id)!, conds.get(id)!)
  // Proyección de duración hasta 1,5 mm (regla de tres km / mm)
  const proyecciones = useMemo(() => new Map(e.datos.neumaticos.map((n) => [n.id, proyeccionNeumatico(n, e.datos).proyeccion])), [e.datos])
  const resumen = useMemo(() => resumenInventario(e.datos.neumaticos, clase), [e.datos, conds]) // eslint-disable-line react-hooks/exhaustive-deps

  const lista = e.datos.neumaticos
    .filter((n) => (!estado ? n.estado !== 'desecho' : n.estado === estado))
    .filter((n) => !texto || [serialNeumatico(n), n.marca_fuego, n.marca, n.medida, n.dot].some((x) => (x ?? '').toLowerCase().includes(texto.toLowerCase())))
    .sort((a, b) => (a.numero ?? Infinity) - (b.numero ?? Infinity))
  const cuenta = (s: string) => e.datos.neumaticos.filter((n) => n.estado === s).length

  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="titulo-pagina">
        <div>
          <h1>Neumáticos</h1>
          <div className="sec chico">
            {cuenta('montado')} montados · {cuenta('inventario')} en inventario · {cuenta('reparacion')} en reparación{cuenta('renovacion') > 0 && ` · ${cuenta('renovacion')} en renovación`}
            {cuenta('por_recibir') > 0 && ` · ${cuenta('por_recibir')} facturados por recibir`}
          </div>
        </div>
        {e.puedeEscribir && <button className="primario" onClick={() => setEditar('nuevo')}>+ Nuevo neumático</button>}
      </div>
      <div className="fila">
        <input placeholder="Serial, marca a fuego, marca, medida o DOT" value={texto} onChange={(x) => setTexto(x.target.value)} style={{ maxWidth: 300 }} />
        <select value={estado} onChange={(x) => setEstado(x.target.value)} style={{ maxWidth: 200 }}>
          <option value="">Todos menos desechados</option>
          {Object.entries(ESTADOS_NEUMATICO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <TarjetaFacturas />
      <PrevisionNeumaticos />
      {estado === 'inventario' && <ResumenInventario resumen={resumen} />}
      <p className="sec chico" style={{ margin: 0 }}>Para montar, rotar o inspeccionar, entra al activo y abre la pestaña Neumáticos.</p>
      {lista.length === 0 ? (
        <Vacio>{e.datos.neumaticos.length ? 'Ninguno coincide.' : 'Registra los neumáticos para seguirlos por posición. Cada uno lleva su serial; la marca a fuego es opcional.'}</Vacio>
      ) : (
        <div className="tarjeta tabla-wrap" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr><th>Serial</th><th>Marca a fuego / DOT</th><th>Neumático</th><th>Estado</th><th>Última profundidad</th><th>Proyección a 1,5 mm</th>{!e.reportesBloqueados && <th>Costo</th>}</tr>
            </thead>
            <tbody>
              {lista.map((n) => {
                const a = e.datos.activos.find((x) => x.id === n.activo_id)
                const c = conds.get(n.id)!
                const ep = estadoProfundidad(c.mm)
                return (
                  <tr key={n.id} className="clic" onClick={() => e.puedeEscribir && setEditar(n)}>
                    <td className="mono chico">{serialNeumatico(n)}</td>
                    <td><b className="mono">{n.marca_fuego ?? '—'}</b><div className="sec chico">DOT {n.dot ?? '—'}</div></td>
                    <td>{[n.marca, n.modelo].filter(Boolean).join(' ') || '—'}<div className="sec chico">{n.medida ?? ''}</div></td>
                    <td>
                      {n.estado === 'montado' && a ? (
                        <>
                          <Link to={`${base}/activos/${a.id}?p=neumaticos`} onClick={(x) => x.stopPropagation()}>{a.codigo}</Link>
                          <div className="sec chico">{nombrePosicion(n.posicion!)}</div>
                        </>
                      ) : (
                        <>
                          {n.estado === 'por_recibir' ? <Pill tono="alerta">{etiqueta(ESTADOS_NEUMATICO, n.estado)}</Pill> : etiqueta(ESTADOS_NEUMATICO, n.estado)}
                          {n.estado === 'desecho' && n.razon_desecho && <div className="sec chico">{etiqueta(RAZONES_DESECHO, n.razon_desecho)}</div>}
                          {n.estado === 'inventario' && (
                            <div>
                              {clase(n.id) === 'nuevo' ? <Pill tono="ok">Nuevo</Pill> : clase(n.id) === 'renovado' ? <Pill>Renovado ×{n.renovaciones}</Pill> : <Pill>Usado</Pill>}
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    <td>
                      {c.mm != null ? (
                        <>
                          <Pill tono={ep === 'critico' ? 'critico' : ep === 'alerta' ? 'alerta' : 'ok'}>{c.mm} mm</Pill>
                          {(() => {
                            const x = n.estado !== 'desecho' ? profundidadIlogica(n, e.datos) : null
                            return x ? <div><Pill tono="critico">🚨 Ilógica: mayor que {x.anterior} mm</Pill></div> : null
                          })()}
                          <div className="sec chico">
                            {c.origen === 'compra' ? 'de compra' : `${c.origen === 'inspeccion' ? 'inspección' : 'medida'} ${fecha(c.fecha!.slice(0, 10))}`}
                            {c.origen !== 'compra' && n.profundidad_inicial_mm ? ` · nuevo ${n.profundidad_inicial_mm} mm` : ''}
                          </div>
                        </>
                      ) : (
                        <span className="sec chico">—</span>
                      )}
                    </td>
                    <td>
                      {(() => {
                        const p = n.estado === 'desecho' ? null : proyecciones.get(n.id)
                        if (!p) return <span className="sec chico">—</span>
                        return (
                          <>
                            {p.llego ? <Pill tono="critico">{textoProyeccion(p)}</Pill> : textoProyeccion(p)}
                            <div className="sec chico">
                              {Math.round(p.porMm).toLocaleString('es-VE')} {un(p.unidad)}/mm{p.vidaTotal != null && ` · vida ${Math.round(p.vidaTotal).toLocaleString('es-VE')} ${un(p.unidad)}`}{p.preliminar && ' · preliminar'}
                            </div>
                          </>
                        )
                      })()}
                    </td>
                    {!e.reportesBloqueados && (
                      <td className="num">
                        {dinero(n.costo)}
                        {proyecciones.get(n.id)?.costoPorUnidad != null && <div className="sec chico">{dineroUnidad(proyecciones.get(n.id)!.costoPorUnidad)}/{un(proyecciones.get(n.id)!.unidad)}</div>}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {editar && <FormNeumatico neumatico={editar === 'nuevo' ? undefined : editar} abierto onCerrar={() => setEditar(null)} />}
    </div>
  )
}

/** Inventario disponible por medida: marcas con nuevos, usados y renovados. */
function ResumenInventario({ resumen }: { resumen: ReturnType<typeof resumenInventario> }) {
  const celdas = (f: FilaResumen, total = false) => (
    <>
      <td className="num">{f.nuevo || <span className="sec">0</span>}</td>
      <td className="num">{f.usado || <span className="sec">0</span>}</td>
      <td className="num">{f.renovado || <span className="sec">0</span>}</td>
      <td className="num">{total ? <b>{f.total}</b> : f.total}</td>
    </>
  )
  return (
    <section className="tarjeta pila">
      <h2>Inventario disponible por medida</h2>
      {resumen.length === 0 ? (
        <span className="sec chico">No hay neumáticos en inventario.</span>
      ) : (
        <div className="tabla-wrap">
          <table>
            <thead>
              <tr><th>Medida</th><th>Marca</th><th className="num">Nuevos</th><th className="num">Usados</th><th className="num">Renovados</th><th className="num">Total</th></tr>
            </thead>
            <tbody>
              {resumen.map((r) => (
                <Fragment key={r.medida}>
                  {r.marcas.map((f, i) => (
                    <tr key={f.marca}>
                      <td>{i === 0 ? <b className="mono">{r.medida}</b> : ''}</td>
                      <td>{f.marca}</td>
                      {celdas(f)}
                    </tr>
                  ))}
                  {r.marcas.length > 1 && (
                    <tr style={{ background: 'var(--superficie-2)' }}>
                      <td></td>
                      <td className="chico"><b>Total {r.medida}</b></td>
                      {celdas(r.total, true)}
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
