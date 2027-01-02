// Inventario de lubricantes, fluidos y grasas (Andrea, 31/dic/2026; migración 0186).
// Como los neumáticos, pero por cantidad: existencia por sitio en Lt o Kg y su
// costo promedio ponderado, sumando el libro de movimientos.
//   · Compra manual (otro proveedor o lo que no vino del ERP).
//   · Factura del distribuidor: la importa el personal autorizado y el cliente la
//     recibe eligiendo el sitio.
//   · Consumo: sale solo al registrar el servicio (formularios.tsx).
//   · Ajuste por conteo (con motivo) y traslado entre sitios.
import { Fragment, useMemo, useState } from 'react'
import { canalB2b } from '../lib/canal'
import { useEmpresa } from '../lib/empresa'
import { supabase } from '../lib/supabase'
import { claveFluido, existenciasFluidos, PRESENTACIONES_FLUIDO, type ExistenciaFluido } from '../lib/calculos'
import { dinero, fecha, hoyISO, numero } from '../lib/formato'
import type { Factura, Filtro, FluidoMovimiento, Orden } from '../lib/tipos'
import { claveFiltro, nombreFiltro, referenciasFiltro, type ReferenciaFiltro } from '../lib/filtros'
import { normalizarOrden, ordenDe, textoOrden } from '../lib/ordenes'
import { COMPONENTES, TIPOS_FILTRO, esGrasa, etiqueta, filtroPermitido } from '../lib/catalogos'
import { SelectorFluido, useCatalogoFluidos } from './fluidos'
import { Equivalencias } from './filtros'
import { CampoMonto, type MontoEnDolares } from './costoCompleto'
import { Pie, useEnvio } from './formularios'
import { Campo, ErrorMsg, Modal, Selector, Vacio, mensajeError, num } from './ui'

const U = (u: 'l' | 'kg' | 'und') => (u === 'kg' ? 'Kg' : u === 'und' ? 'und' : 'Lt')
export const cantidadFluido = (n: number, u: 'l' | 'kg' | 'und') => `${numero(n, Math.abs(n) < 10 && n % 1 ? 2 : 1)} ${U(u)}`
const TIPOS: Record<FluidoMovimiento['tipo'], string> = { compra: 'Compra', consumo: 'Consumo', ajuste: 'Ajuste', traslado: 'Traslado' }
const llave = (e: { sitio_id: string | null; clave: string }) => `${e.sitio_id ?? ''}|${e.clave}`

function useSitios() {
  const { datos } = useEmpresa()
  const nombres = useMemo(() => new Map(datos.sitios.map((s) => [s.id, s.nombre])), [datos.sitios])
  const opciones = useMemo(() => Object.fromEntries([...datos.sitios].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((s) => [s.id, s.nombre])), [datos.sitios])
  return { nombre: (id: string | null) => (id ? nombres.get(id) ?? 'Sitio borrado' : 'Sin sitio'), opciones, hay: datos.sitios.length > 0 }
}

/** Grasa si el producto es de una categoría de grasas (o el nombre lo dice). */
function pareceGrasa(texto: string, categoria?: string | null) {
  return /gras|grease|nlgi/i.test(`${categoria ?? ''} ${texto}`)
}

/** Inventario de lubricantes y fluidos o, con clase 'filtro', de filtros (Andrea, 2/ene/2027): mismo libro y mismo esquema. */
export function InventarioFluidos({ clase = 'fluido' }: { clase?: 'fluido' | 'filtro' } = {}) {
  const filtros = clase === 'filtro'
  const e = useEmpresa()
  const sitios = useSitios()
  const [sitio, setSitio] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [modal, setModal] = useState<null | 'compra' | 'ajuste' | 'traslado' | 'factura'>(null)
  const [base, setBase] = useState<ExistenciaFluido | null>(null)
  const [recibir, setRecibir] = useState<Factura | null>(null)
  const sarego = e.rol === 'sarego'
  const movs = useMemo(() => e.datos.fluidoMovimientos.filter((m) => (m.clase === 'filtro') === filtros), [e.datos.fluidoMovimientos, filtros])
  const todas = useMemo(() => existenciasFluidos(movs), [movs])
  const visibles = todas.filter((x) => (!sitio || (x.sitio_id ?? '') === (sitio === '-' ? '' : sitio)) && Math.abs(x.cantidad) > 0.0005)
  const valor = visibles.reduce((t, x) => t + x.valor, 0)
  const negativos = visibles.filter((x) => x.cantidad < 0)

  // Lo que espera recepción, por factura
  const porRecibir = useMemo(() => {
    const m = new Map<string, FluidoMovimiento[]>()
    for (const x of movs.filter((y) => y.estado === 'por_recibir' && y.factura_id)) m.set(x.factura_id!, [...(m.get(x.factura_id!) ?? []), x])
    return [...m.entries()].map(([id, lineas]) => ({ factura: e.datos.facturas.find((f) => f.id === id), id, lineas }))
  }, [movs, e.datos.facturas])

  const historial = (x: ExistenciaFluido) =>
    movs.filter((m) => m.estado !== 'por_recibir' && (m.sitio_id ?? '') === (x.sitio_id ?? '') && claveFluido(m) === x.clave)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.created_at ?? '').localeCompare(a.created_at ?? ''))

  const abrir = (m: typeof modal, x: ExistenciaFluido | null = null) => { setBase(x); setModal(m) }

  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <div>
          <h2>{filtros ? 'Inventario de filtros' : 'Inventario'}</h2>
          <span className="sec chico">{filtros ? 'Lo que hay en cada sitio, por unidades, con su costo promedio. Los filtros que se cambian en un servicio salen solos.' : 'Lo que hay en cada sitio, en Lt o Kg, con su costo promedio. Lo usado en un servicio sale solo.'}</span>
        </div>
        {e.puedeEscribir && e.rol !== 'campo' && (
          <div className="fila">
            <button className="primario" onClick={() => abrir('compra')}>+ Compra</button>
            <button onClick={() => abrir('ajuste')} disabled={!todas.length}>Ajuste por conteo</button>
            {sitios.hay && <button onClick={() => abrir('traslado')} disabled={!todas.length}>Traslado</button>}
            {sarego && !filtros && <button onClick={() => abrir('factura')}>Importar factura del distribuidor</button>}
          </div>
        )}
      </div>

      {porRecibir.length > 0 && (
        <div className="aviso alerta pila" style={{ gap: 6 }}>
          <b>Por recibir del distribuidor</b>
          {porRecibir.map((p) => (
            <div key={p.id} className="fila-entre">
              <span className="chico">
                Factura <b className="mono">{p.factura?.numero ?? '—'}</b>{p.factura ? ` del ${fecha(p.factura.fecha)}` : ''}:{' '}
                {p.lineas.map((l) => `${l.producto} ${cantidadFluido(l.cantidad, l.unidad)}`).join(' · ')}
                {' '}· {dinero(p.lineas.reduce((t, l) => t + l.cantidad * (l.costo_unitario ?? 0), 0))}
              </span>
              <span className="fila">
                {e.puedeEscribir && p.factura && <button className="primario chico" onClick={() => setRecibir(p.factura!)}>Recibir</button>}
                {sarego && (
                  <button className="chico" onClick={() => { if (confirm('¿Quitar lo que falta por recibir de esta factura?')) void Promise.all(p.lineas.map((l) => e.borrar('fluidoMovimientos', l.id))) }}>Quitar</button>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {sitios.hay && (
        <div className="fila chico">
          <span className="sec">Sitio:</span>
          <span style={{ width: 220 }}><Selector valor={sitio} onCambio={setSitio} opciones={{ ...sitios.opciones, '-': 'Sin sitio' }} vacio="Todos" /></span>
          <span className="sec">Valor del inventario: <b>{dinero(valor)}</b></span>
        </div>
      )}
      {negativos.length > 0 && (
        <div className="aviso error chico">
          {negativos.length === 1 ? 'Un producto quedó' : `${negativos.length} productos quedaron`} en negativo: se sacó más de lo que se anotó que entró.
          Registra la compra que falta o haz un ajuste por conteo.
        </div>
      )}

      {visibles.length === 0 ? (
        <Vacio>{todas.length ? 'No hay existencia en ese sitio.' : filtros ? 'Todavía no hay filtros en el inventario. Registra una compra.' : 'Todavía no hay inventario. Registra una compra o importa una factura del distribuidor.'}</Vacio>
      ) : (
        <div className="tabla-wrap">
          <table>
            <thead>
              <tr><th>Producto</th>{sitios.hay && <th>Sitio</th>}<th className="num">Existencia</th><th className="num">Costo promedio</th><th className="num">Valor</th><th /></tr>
            </thead>
            <tbody>
              {visibles.map((x) => {
                const k = llave(x)
                return (
                  <Fragment key={k}>
                    <tr className="clic" onClick={() => setAbierto(abierto === k ? null : k)} aria-expanded={abierto === k}>
                      <td><b>{abierto === k ? '▾' : '▸'} {x.producto}</b> {x.producto_codigo && <span className="pill ok">Distribuidor</span>}</td>
                      {sitios.hay && <td className="chico">{sitios.nombre(x.sitio_id)}</td>}
                      <td className="num"><b style={x.cantidad < 0 ? { color: 'var(--critico)' } : undefined}>{cantidadFluido(x.cantidad, x.unidad)}</b></td>
                      <td className="num">{x.costo_promedio != null ? `${dinero(x.costo_promedio)}/${U(x.unidad)}` : '—'}</td>
                      <td className="num">{dinero(x.valor)}</td>
                      <td className="num">
                        {e.puedeEscribir && e.rol !== 'campo' && <button className="chico" onClick={(ev) => { ev.stopPropagation(); abrir('ajuste', x) }}>Contar</button>}
                      </td>
                    </tr>
                    {abierto === k && (
                      <tr>
                        <td colSpan={sitios.hay ? 6 : 5} style={{ background: 'var(--superficie-2)' }}>
                          <Movimientos movs={historial(x)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <TodosLosMovimientos sitio={sitio} clase={clase} />

      {modal === 'compra' && (filtros ? <FormCompraFiltro onCerrar={() => setModal(null)} /> : <FormCompra onCerrar={() => setModal(null)} />)}
      {modal === 'ajuste' && <FormAjuste existencias={todas} inicial={base} onCerrar={() => setModal(null)} />}
      {modal === 'traslado' && <FormTraslado existencias={todas.filter((x) => x.cantidad > 0)} onCerrar={() => setModal(null)} />}
      {modal === 'factura' && <FormFacturaFluidos onCerrar={() => setModal(null)} />}
      {recibir && <RecibirFluidos factura={recibir} lineas={porRecibir.find((p) => p.id === recibir.id)?.lineas ?? []} onCerrar={() => setRecibir(null)} />}
    </section>
  )
}

function Movimientos({ movs }: { movs: FluidoMovimiento[] }) {
  const { datos } = useEmpresa()
  const sitios = useSitios()
  if (!movs.length) return <span className="sec chico">Sin movimientos.</span>
  const activoDe = (m: FluidoMovimiento) => {
    const s = m.servicio_id ? datos.servicios.find((x) => x.id === m.servicio_id) : null
    return s ? datos.activos.find((a) => a.id === s.activo_id)?.codigo : null
  }
  const otroSitio = (m: FluidoMovimiento) => {
    const par = m.traslado_id ? datos.fluidoMovimientos.find((x) => x.traslado_id === m.traslado_id && x.id !== m.id) : null
    return par ? sitios.nombre(par.sitio_id) : null
  }
  return (
    <table>
      <tbody>
        {movs.slice(0, 40).map((m) => (
          <tr key={m.id}>
            <td className="chico">{fecha(m.fecha)}</td>
            <td className="chico">{TIPOS[m.tipo]}</td>
            <td className="num chico" style={{ color: m.cantidad < 0 ? 'var(--critico)' : undefined }}>{m.cantidad > 0 ? '+' : ''}{cantidadFluido(m.cantidad, m.unidad)}</td>
            <td className="num chico">{m.costo_unitario != null ? `${dinero(m.costo_unitario)}/${U(m.unidad)}` : ''}</td>
            <td className="chico sec">
              {m.tipo === 'consumo' && (activoDe(m) ? `Servicio de ${activoDe(m)}` : 'Servicio')}
              {m.tipo === 'traslado' && (m.cantidad < 0 ? `Hacia ${otroSitio(m) ?? 'otro sitio'}` : `Desde ${otroSitio(m) ?? 'otro sitio'}`)}
              {m.tipo === 'compra' && [m.factura_id ? `Factura del distribuidor ${datos.facturas.find((f) => f.id === m.factura_id)?.numero ?? ''}` : m.proveedor, m.presentacion].filter(Boolean).join(' · ')}
              {m.motivo ? ` ${m.motivo}` : ''}
              {m.notas ? ` · ${m.notas}` : ''}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * Todos los movimientos con su orden de servicio (Andrea, 31/dic/2026): entradas,
 * salidas del inventario y compras puntuales de los servicios (van a gasto y no
 * pasan por el inventario, pero también llevan orden).
 */
interface FilaMov {
  id: string
  fecha: string
  creado: string
  tipo: string
  producto: string
  sitio: string | null
  cantidad: number
  unidad: 'l' | 'kg' | 'und'
  costo: number | null
  activo: string | null
  orden: Orden | null
  detalle: string
}

function TodosLosMovimientos({ sitio, clase = 'fluido' }: { sitio: string; clase?: 'fluido' | 'filtro' }) {
  const { datos } = useEmpresa()
  const sitios = useSitios()
  const [ver, setVer] = useState(false)
  const [buscar, setBuscar] = useState('')
  const [limite, setLimite] = useState(100)
  const filas = useMemo(() => {
    if (!ver) return []
    const servicio = new Map(datos.servicios.map((x) => [x.id, x]))
    const codigo = new Map(datos.activos.map((a) => [a.id, a.codigo]))
    const conConsumo = new Set(datos.fluidoMovimientos.filter((m) => m.servicio_id).map((m) => m.servicio_id!))
    const out: FilaMov[] = datos.fluidoMovimientos.filter((m) => m.estado !== 'por_recibir' && (m.clase === 'filtro') === (clase === 'filtro')).map((m) => {
      const sv = m.servicio_id ? servicio.get(m.servicio_id) : undefined
      const par = m.traslado_id ? datos.fluidoMovimientos.find((x) => x.traslado_id === m.traslado_id && x.id !== m.id) : null
      return {
        id: m.id, fecha: m.fecha, creado: m.created_at ?? '', tipo: m.tipo === 'consumo' ? 'Del inventario' : TIPOS[m.tipo],
        producto: m.producto, sitio: m.sitio_id, cantidad: m.cantidad, unidad: m.unidad,
        costo: m.costo_unitario != null ? Math.abs(m.cantidad) * m.costo_unitario : null,
        activo: sv ? codigo.get(sv.activo_id) ?? null : null,
        orden: ordenDe(datos, sv?.orden_id),
        detalle: [
          m.tipo === 'traslado' ? `${m.cantidad < 0 ? 'Hacia' : 'Desde'} ${par ? sitios.nombre(par.sitio_id) : 'otro sitio'}` : '',
          m.tipo === 'compra' ? [m.factura_id ? `Factura del distribuidor ${datos.facturas.find((f) => f.id === m.factura_id)?.numero ?? ''}` : m.proveedor, m.presentacion].filter(Boolean).join(' · ') : '',
          m.motivo ?? '', m.notas ?? '', sv?.notas ?? '',
        ].filter(Boolean).join(' · '),
      }
    })
    for (const sv of datos.servicios) {
      if (!sv.producto || !sv.litros || conConsumo.has(sv.id) || sv.tipo === 'filtro' || sv.tipo === 'muestra') continue
      const comp = datos.compartimientos.find((c) => c.id === sv.compartimiento_id)
      out.push({
        id: sv.id, fecha: sv.fecha, creado: sv.created_at ?? '', tipo: 'Compra puntual', producto: sv.producto, sitio: null,
        cantidad: -sv.litros, unidad: esGrasa(comp?.componente, sv.tipo) ? 'kg' : 'l', costo: sv.costo_lubricante || null,
        activo: codigo.get(sv.activo_id) ?? null, orden: ordenDe(datos, sv.orden_id), detalle: ['Gasto, fuera del inventario', sv.notas ?? ''].filter(Boolean).join(' · '),
      })
    }
    return out.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado.localeCompare(a.creado))
  }, [ver, datos, sitios, clase])
  if (!ver) return <div><button className="chico" onClick={() => setVer(true)}>Ver todos los movimientos y sus órdenes de servicio</button></div>
  const q = normalizarOrden(buscar).replace(/^OS-?/, '')
  const visibles = filas.filter((x) =>
    (!sitio || x.tipo === 'Compra puntual' || (x.sitio ?? '') === (sitio === '-' ? '' : sitio)) &&
    (!q || [x.orden?.numero != null ? String(x.orden.numero) : '', x.orden?.externa ?? '', x.producto, x.activo ?? '', x.detalle].some((t) => normalizarOrden(t).includes(q))),
  )
  return (
    <div className="pila" style={{ gap: 6 }}>
      <div className="fila-entre">
        <b>Todos los movimientos</b>
        <span className="fila chico">
          <input placeholder="Buscar orden, hoja, producto o activo" value={buscar} onChange={(ev) => setBuscar(ev.target.value)} style={{ width: 280 }} />
          <button className="chico" onClick={() => setVer(false)}>Ocultar</button>
        </span>
      </div>
      {visibles.length === 0 ? (
        <span className="sec chico">No hay movimientos{q ? ' con esa búsqueda' : ''}.</span>
      ) : (
        <div className="tabla-wrap">
          <table>
            <thead>
              <tr><th>Fecha</th><th>Movimiento</th><th>Producto</th>{sitios.hay && <th>Sitio</th>}<th className="num">Cantidad</th><th className="num">Costo</th><th>Activo</th><th>Orden interna</th><th>Hoja de servicio</th><th>Detalle</th></tr>
            </thead>
            <tbody>
              {visibles.slice(0, limite).map((x) => (
                <tr key={x.id}>
                  <td className="chico">{fecha(x.fecha)}</td>
                  <td className="chico">{x.tipo}</td>
                  <td className="chico">{x.producto}</td>
                  {sitios.hay && <td className="chico">{x.tipo === 'Compra puntual' ? '—' : sitios.nombre(x.sitio)}</td>}
                  <td className="num chico" style={{ color: x.cantidad < 0 ? 'var(--critico)' : undefined }}>{x.cantidad > 0 ? '+' : ''}{cantidadFluido(x.cantidad, x.unidad)}</td>
                  <td className="num chico">{x.costo != null ? dinero(x.costo) : ''}</td>
                  <td className="chico">{x.activo ?? ''}</td>
                  <td className="chico mono">{textoOrden(x.orden)}</td>
                  <td className="chico mono">{x.orden?.externa ?? ''}</td>
                  <td className="chico sec">{x.detalle}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {visibles.length > limite && <button className="chico" onClick={() => setLimite(limite + 200)}>Ver más ({visibles.length - limite})</button>}
    </div>
  )
}

// ------------------------------------------------------------
// Compra manual
// ------------------------------------------------------------
function FormCompra({ onCerrar }: { onCerrar: () => void }) {
  const { guardar } = useEmpresa()
  const sitios = useSitios()
  const catalogo = useCatalogoFluidos()
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const [prod, setProd] = useState<{ producto: string; codigo: string | null }>({ producto: '', codigo: null })
  const [unidad, setUnidad] = useState<'l' | 'kg'>('l')
  const [sitio, setSitio] = useState('')
  const [dia, setDia] = useState(hoyISO())
  const [pres, setPres] = useState('')
  const [unidades, setUnidades] = useState('1')
  const [cantidad, setCantidad] = useState('')
  const [monto, setMonto] = useState<MontoEnDolares>({ usd: null })
  const [proveedor, setProveedor] = useState('')
  const [notas, setNotas] = useState('')
  const presentaciones = PRESENTACIONES_FLUIDO[unidad]
  const elegida = presentaciones.find((p) => p.nombre === pres)
  const total = elegida ? (num(unidades) ?? 0) * elegida.cantidad : num(cantidad) ?? 0

  const elegir = (x: { producto: string; codigo: string | null }) => {
    setProd(x)
    const f = catalogo.find((c) => c.codigo === x.codigo)
    const g = pareceGrasa(x.producto, f?.categoria)
    setUnidad(g ? 'kg' : 'l')
    setPres('')
  }

  return (
    <Modal
      abierto
      titulo="Compra de lubricante, fluido o grasa"
      onCerrar={onCerrar}
      pie={<Pie onCerrar={onCerrar} enviando={enviando} onGuardar={() => void enviar(async () => {
        if (!prod.producto.trim()) return 'Elige el producto.'
        if (!(total > 0)) return 'Anota cuánto entró.'
        if (monto.usd == null || monto.usd < 0) return 'Anota el costo total de la compra (sin IVA).'
        if (sitios.hay && !sitio) return 'Elige el sitio donde queda.'
        await guardar('fluidoMovimientos', {
          sitio_id: sitio || null, tipo: 'compra', producto: prod.producto.trim(), producto_codigo: prod.codigo,
          unidad, cantidad: Math.round(total * 1000) / 1000, costo_unitario: Math.round((monto.usd / total) * 10000) / 10000,
          monto_bs: monto.monto_bs ?? null, tasa_bcv: monto.tasa_bcv ?? null,
          estado: 'recibido', fecha: dia, proveedor: proveedor.trim() || null,
          presentacion: elegida ? `${num(unidades)} × ${elegida.nombre}` : null, notas: notas.trim() || null,
          articulo_codigo: null, factura_id: null, servicio_id: null, traslado_id: null, motivo: null,
        } as Partial<FluidoMovimiento>)
      })} />}
    >
      <div className="pila">
        <div className="campo">
          <span>Producto</span>
          <SelectorFluido valor={prod} onCambio={elegir} />
        </div>
        <div className="grid grid-2">
          <Campo etiqueta="Se mide en">
            <Selector valor={unidad} onCambio={(v) => { setUnidad(v as 'l' | 'kg'); setPres('') }} opciones={{ l: 'Litros (lubricante o fluido)', kg: 'Kilos (grasa)' }} />
          </Campo>
          {sitios.hay && (
            <Campo etiqueta="Sitio donde queda">
              <Selector valor={sitio} onCambio={setSitio} opciones={sitios.opciones} vacio="Elige…" />
            </Campo>
          )}
          <Campo etiqueta="Fecha de la factura">
            <input type="date" value={dia} max={hoyISO()} onChange={(x) => setDia(x.target.value)} />
          </Campo>
          <Campo etiqueta="Presentación">
            <Selector valor={pres} onCambio={setPres} opciones={Object.fromEntries(presentaciones.map((p) => [p.nombre, p.nombre]))} vacio="Otra: anoto el total" />
          </Campo>
          {elegida ? (
            <Campo etiqueta={`Cuántos (${elegida.nombre})`} calc>
              <input inputMode="decimal" value={unidades} onChange={(x) => setUnidades(x.target.value)} />
            </Campo>
          ) : (
            <Campo etiqueta={`Total que entró (${U(unidad)})`} calc>
              <input inputMode="decimal" value={cantidad} onChange={(x) => setCantidad(x.target.value)} />
            </Campo>
          )}
          <Campo etiqueta="Proveedor">
            <input value={proveedor} onChange={(x) => setProveedor(x.target.value)} placeholder="Quién lo vendió" />
          </Campo>
        </div>
        <CampoMonto etiqueta="Costo total, sin IVA" fechaFactura={dia} valor={monto} onCambio={setMonto} />
        {total > 0 && monto.usd != null && (
          <span className="sec chico">Entran <b>{cantidadFluido(total, unidad)}</b> a <b>{dinero(monto.usd / total)}/{U(unidad)}</b>.</span>
        )}
        <Campo etiqueta="Notas">
          <input value={notas} onChange={(x) => setNotas(x.target.value)} />
        </Campo>
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------
// Ajuste por conteo físico
// ------------------------------------------------------------
function FormAjuste({ existencias, inicial, onCerrar }: { existencias: ExistenciaFluido[]; inicial: ExistenciaFluido | null; onCerrar: () => void }) {
  const { guardar } = useEmpresa()
  const sitios = useSitios()
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const [k, setK] = useState(inicial ? llave(inicial) : '')
  const [contado, setContado] = useState('')
  const [motivo, setMotivo] = useState('')
  const [dia, setDia] = useState(hoyISO())
  const x = existencias.find((y) => llave(y) === k)
  const dif = x && num(contado) != null ? Math.round((num(contado)! - x.cantidad) * 1000) / 1000 : null
  return (
    <Modal
      abierto
      titulo="Ajuste por conteo"
      onCerrar={onCerrar}
      pie={<Pie onCerrar={onCerrar} enviando={enviando} onGuardar={() => void enviar(async () => {
        if (!x) return 'Elige el producto.'
        if (num(contado) == null || num(contado)! < 0) return 'Anota cuánto contaste.'
        if (!dif) return 'Lo contado es igual a lo que dice el inventario: no hay nada que ajustar.'
        if (motivo.trim().length < 5) return 'Explica el motivo del ajuste.'
        await guardar('fluidoMovimientos', {
          ...(x.unidad === 'und' ? { clase: 'filtro' as const } : {}), sitio_id: x.sitio_id, tipo: 'ajuste', producto: x.producto, producto_codigo: x.producto_codigo, unidad: x.unidad,
          cantidad: dif, costo_unitario: x.costo_promedio, estado: 'recibido', fecha: dia, motivo: motivo.trim(),
          proveedor: null, presentacion: null, articulo_codigo: null, factura_id: null, servicio_id: null, traslado_id: null, notas: null,
        } as Partial<FluidoMovimiento>)
      })} />}
    >
      <div className="pila">
        <Campo etiqueta="Producto">
          <Selector valor={k} onCambio={setK} vacio="Elige…" opciones={Object.fromEntries(existencias.map((y) => [llave(y), `${y.producto}${sitios.hay ? ` · ${sitios.nombre(y.sitio_id)}` : ''} (${cantidadFluido(y.cantidad, y.unidad)})`]))} />
        </Campo>
        <div className="grid grid-2">
          <Campo etiqueta={`Lo que contaste${x ? ` (${U(x.unidad)})` : ''}`} calc>
            <input inputMode="decimal" value={contado} onChange={(y) => setContado(y.target.value)} />
          </Campo>
          <Campo etiqueta="Fecha del conteo">
            <input type="date" value={dia} max={hoyISO()} onChange={(y) => setDia(y.target.value)} />
          </Campo>
        </div>
        {x && dif != null && dif !== 0 && (
          <span className={'aviso chico ' + (dif < 0 ? 'alerta' : '')}>
            El inventario dice {cantidadFluido(x.cantidad, x.unidad)}: {dif < 0 ? 'faltan' : 'sobran'} <b>{cantidadFluido(Math.abs(dif), x.unidad)}</b>
            {x.costo_promedio != null && <> ({dinero(Math.abs(dif) * x.costo_promedio)})</>}.
          </span>
        )}
        <Campo etiqueta="Motivo (obligatorio)">
          <input value={motivo} onChange={(y) => setMotivo(y.target.value)} placeholder="Ej.: conteo mensual, derrame, relleno sin registrar" />
        </Campo>
        <span className="sec chico">Si falta porque se usó en un vehículo, mejor registra el servicio o el relleno: así el costo va a ese activo.</span>
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------
// Traslado entre sitios
// ------------------------------------------------------------
function FormTraslado({ existencias, onCerrar }: { existencias: ExistenciaFluido[]; onCerrar: () => void }) {
  const { guardar } = useEmpresa()
  const sitios = useSitios()
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const [k, setK] = useState('')
  const [destino, setDestino] = useState('')
  const [cant, setCant] = useState('')
  const [dia, setDia] = useState(hoyISO())
  const x = existencias.find((y) => llave(y) === k)
  return (
    <Modal
      abierto
      titulo="Traslado entre sitios"
      onCerrar={onCerrar}
      pie={<Pie onCerrar={onCerrar} enviando={enviando} onGuardar={() => void enviar(async () => {
        const n = num(cant)
        if (!x) return 'Elige qué trasladas.'
        if (!destino || destino === (x.sitio_id ?? '')) return 'Elige un sitio de destino distinto.'
        if (!(n != null && n > 0)) return 'Anota cuánto trasladas.'
        if (n > x.cantidad + 0.0005) return `En ${sitios.nombre(x.sitio_id)} hay ${cantidadFluido(x.cantidad, x.unidad)}.`
        const traslado_id = crypto.randomUUID()
        const comun = { ...(x.unidad === 'und' ? { clase: 'filtro' as const } : {}), tipo: 'traslado', producto: x.producto, producto_codigo: x.producto_codigo, unidad: x.unidad, costo_unitario: x.costo_promedio, estado: 'recibido', fecha: dia, traslado_id, proveedor: null, presentacion: null, articulo_codigo: null, factura_id: null, servicio_id: null, motivo: null, notas: null }
        await guardar('fluidoMovimientos', { ...comun, sitio_id: x.sitio_id, cantidad: -n } as Partial<FluidoMovimiento>)
        await guardar('fluidoMovimientos', { ...comun, sitio_id: destino, cantidad: n } as Partial<FluidoMovimiento>)
      })} />}
    >
      <div className="pila">
        <Campo etiqueta="Qué y desde dónde">
          <Selector valor={k} onCambio={setK} vacio="Elige…" opciones={Object.fromEntries(existencias.map((y) => [llave(y), `${y.producto} · ${sitios.nombre(y.sitio_id)} (${cantidadFluido(y.cantidad, y.unidad)})`]))} />
        </Campo>
        <div className="grid grid-2">
          <Campo etiqueta="Hacia">
            <Selector valor={destino} onCambio={setDestino} opciones={sitios.opciones} vacio="Elige…" />
          </Campo>
          <Campo etiqueta={`Cantidad${x ? ` (${U(x.unidad)})` : ''}`} calc>
            <input inputMode="decimal" value={cant} onChange={(y) => setCant(y.target.value)} />
          </Campo>
          <Campo etiqueta="Fecha">
            <input type="date" value={dia} max={hoyISO()} onChange={(y) => setDia(y.target.value)} />
          </Campo>
        </div>
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------
// Factura del distribuidor (solo el personal autorizado)
// ------------------------------------------------------------
interface LineaErp {
  numero: string
  fecha: string
  cliente: string
  coincide_cliente: boolean | null
  articulo_codigo: string
  articulo_nombre: string
  producto_codigo: string
  marca: string
  nombre: string
  unidad: 'l' | 'kg' | 'und'
  por_unidad: number | null
  unidades: number
  valor_neto: number
}

function FormFacturaFluidos({ onCerrar }: { onCerrar: () => void }) {
  const { datos, guardar, empresa, online } = useEmpresa()
  const [buscar, setBuscar] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [lineas, setLineas] = useState<(LineaErp & { porUnidadTxt: string })[]>([])
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const [errorBusca, setErrorBusca] = useState<string | null>(null)
  const yaCargado = (l: LineaErp) => {
    const f = datos.facturas.find((x) => x.numero.replace(/^0+/, '') === l.numero.replace(/^0+/, ''))
    return !!f && datos.fluidoMovimientos.some((m) => m.factura_id === f.id && m.articulo_codigo === l.articulo_codigo)
  }

  const importar = async () => {
    setErrorBusca(null)
    setLineas([])
    if (!buscar.trim()) return setErrorBusca('Escribe el número de factura del ERP.')
    setBuscando(true)
    try {
      const data = await canalB2b<LineaErp[]>('factura_fluidos_erp', { p_empresa: empresa!.id, p_numero: buscar.trim() })
      const filas = (data ?? []) as LineaErp[]
      if (!filas.length) return setErrorBusca('Esa factura no tiene lubricantes, fluidos ni grasas del catálogo (o todavía no está sincronizada).')
      setLineas(filas.map((f) => ({ ...f, porUnidadTxt: f.por_unidad != null ? String(Math.round(f.por_unidad * 1000) / 1000) : '' })))
    } catch (x) {
      setErrorBusca(mensajeError(x))
    } finally {
      setBuscando(false)
    }
  }
  const primera = lineas[0]

  return (
    <Modal
      abierto
      ancho="grande"
      titulo="Importar factura del distribuidor"
      onCerrar={onCerrar}
      pie={<Pie onCerrar={onCerrar} enviando={enviando} deshabilitado={!lineas.length} texto="Cargar para que la reciban" onGuardar={() => void enviar(async () => {
        const nuevas = lineas.filter((l) => !yaCargado(l))
        if (!nuevas.length) return 'Todo lo de esa factura ya está cargado.'
        if (nuevas.some((l) => !(num(l.porUnidadTxt)! > 0))) return 'Cada línea necesita cuánto trae cada unidad (Lt o Kg).'
        const n = primera.numero
        const existente = datos.facturas.find((x) => x.numero.replace(/^0+/, '') === n.replace(/^0+/, ''))
        const facturaId = existente?.id ?? (await guardar('facturas', { numero: n, fecha: primera.fecha, estado: 'por_recibir', notas: null }))
        for (const l of nuevas) {
          const cantidad = Math.round(l.unidades * num(l.porUnidadTxt)! * 1000) / 1000
          await guardar('fluidoMovimientos', {
            sitio_id: null, tipo: 'compra', producto: l.nombre.toUpperCase().startsWith(l.marca.toUpperCase()) ? l.nombre : `${l.marca} · ${l.nombre}`,
            producto_codigo: l.producto_codigo, unidad: l.unidad, cantidad,
            costo_unitario: Math.round((l.valor_neto / cantidad) * 10000) / 10000, estado: 'por_recibir', fecha: l.fecha,
            proveedor: null, presentacion: `${numero(l.unidades)} × ${l.articulo_nombre}`, articulo_codigo: l.articulo_codigo,
            factura_id: facturaId, servicio_id: null, traslado_id: null, motivo: null, notas: null,
          } as Partial<FluidoMovimiento>)
        }
      })} />}
    >
      <div className="pila">
        <div className="fila">
          <input value={buscar} onChange={(x) => setBuscar(x.target.value)} placeholder="Número de factura del ERP" onKeyDown={(x) => { if (x.key === 'Enter') void importar() }} style={{ maxWidth: 260 }} />
          <button onClick={() => void importar()} disabled={buscando || !online}>{buscando ? 'Buscando…' : 'Traer del ERP'}</button>
          {!online && <span className="sec chico">Necesita internet.</span>}
        </div>
        <ErrorMsg error={errorBusca} />
        {primera && (
          <>
            <span className="chico">
              Factura <b className="mono">{primera.numero}</b> del {fecha(primera.fecha)} a <b>{primera.cliente}</b>
              {primera.coincide_cliente === false && <span className="aviso alerta chico"> Ojo: no es el cliente ligado a esta empresa.</span>}
            </span>
            <div className="tabla-wrap">
              <table>
                <thead><tr><th>Producto</th><th className="num">Unidades</th><th className="num">Cada una trae</th><th className="num">Total</th><th className="num">Costo</th></tr></thead>
                <tbody>
                  {lineas.map((l, i) => {
                    const pu = num(l.porUnidadTxt)
                    const total = pu ? l.unidades * pu : null
                    return (
                      <tr key={i}>
                        <td>
                          <b>{l.marca} · {l.nombre}</b>
                          <div className="sec chico">{l.articulo_codigo} · {l.articulo_nombre}{yaCargado(l) && ' · ya cargado'}</div>
                        </td>
                        <td className="num">{numero(l.unidades)}</td>
                        <td className="num">
                          <input inputMode="decimal" value={l.porUnidadTxt} style={{ width: 90 }} onChange={(x) => setLineas((ls) => ls.map((y, j) => (j === i ? { ...y, porUnidadTxt: x.target.value } : y)))} /> {U(l.unidad)}
                        </td>
                        <td className="num">{total ? cantidadFluido(total, l.unidad) : '—'}</td>
                        <td className="num">{dinero(l.valor_neto)}{total ? <div className="sec chico">{dinero(l.valor_neto / total)}/{U(l.unidad)}</div> : null}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <span className="sec chico">Queda "por recibir" hasta que la empresa la reciba y elija el sitio. Revisa cuánto trae cada presentación: es lo que entra al inventario.</span>
          </>
        )}
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------
// El cliente recibe lo de la factura
// ------------------------------------------------------------
function RecibirFluidos({ factura, lineas, onCerrar }: { factura: Factura; lineas: FluidoMovimiento[]; onCerrar: () => void }) {
  const { datos, online, sincronizarAhora } = useEmpresa()
  const sitios = useSitios()
  const [sitio, setSitio] = useState('')
  const { error, enviando, enviar } = useEnvio(onCerrar)
  return (
    <Modal
      abierto
      titulo={`Recibir factura ${factura.numero}`}
      onCerrar={onCerrar}
      pie={<Pie onCerrar={onCerrar} enviando={enviando} deshabilitado={!online} texto="Recibido" onGuardar={() => void enviar(async () => {
        if (sitios.hay && !sitio) return 'Elige el sitio donde queda.'
        const { error: e1 } = await supabase.rpc('flota_recibir_fluidos', { p_factura: factura.id, p_sitio: sitio || null })
        if (e1) throw e1
        // Si la factura no tiene neumáticos por recibir, queda recibida
        const neumaticos = datos.neumaticos.some((n) => n.factura_id === factura.id && n.estado === 'por_recibir')
        if (factura.estado === 'por_recibir' && !neumaticos) {
          const { error: e2 } = await supabase.rpc('flota_recibir_factura', { p_factura: factura.id, p_marcas: {}, p_nota: null })
          if (e2) throw e2
        }
        await sincronizarAhora()
      })} />}
    >
      <div className="pila">
        <table>
          <tbody>
            {lineas.map((l) => (
              <tr key={l.id}>
                <td>{l.producto}<div className="sec chico">{l.presentacion}</div></td>
                <td className="num"><b>{cantidadFluido(l.cantidad, l.unidad)}</b></td>
                <td className="num">{dinero(l.cantidad * (l.costo_unitario ?? 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {sitios.hay && (
          <Campo etiqueta="Sitio donde queda">
            <Selector valor={sitio} onCambio={setSitio} opciones={sitios.opciones} vacio="Elige…" />
          </Campo>
        )}
        <span className="sec chico">Revisa que llegó todo. Si algo no cuadra, no lo recibas y avísale a tu distribuidor.</span>
        {!online && <span className="aviso alerta chico">Necesita internet.</span>}
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------
// Filtros (Andrea, 2/ene/2027): mismo libro, por unidades y por MARCA + REFERENCIA
// ------------------------------------------------------------
function FormCompraFiltro({ onCerrar }: { onCerrar: () => void }) {
  const { guardar, datos } = useEmpresa()
  const sitios = useSitios()
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const refs = useMemo(() => referenciasFiltro(datos), [datos])
  const [elegida, setElegida] = useState('')
  const [marca, setMarca] = useState('')
  const [referencia, setReferencia] = useState('')
  const [sitio, setSitio] = useState('')
  const [dia, setDia] = useState(hoyISO())
  const [cantidad, setCantidad] = useState('')
  const [monto, setMonto] = useState<MontoEnDolares>({ usd: null })
  const [proveedor, setProveedor] = useState('')
  const [notas, setNotas] = useState('')
  const r = refs.find((x) => x.clave === elegida)
  const m = r ? r.marca : marca
  const ref = r ? r.referencia : referencia
  const n = num(cantidad) ?? 0
  return (
    <Modal
      abierto
      titulo="Compra de filtros"
      onCerrar={onCerrar}
      pie={<Pie onCerrar={onCerrar} enviando={enviando} onGuardar={() => void enviar(async () => {
        if (!m.trim() || !ref.trim()) return 'Elige el filtro o escribe su marca y referencia.'
        if (!(n > 0) || n % 1) return 'Anota cuántas unidades entraron (número entero).'
        if (monto.usd == null || monto.usd < 0) return 'Anota el costo total de la compra (sin IVA).'
        if (sitios.hay && !sitio) return 'Elige el sitio donde quedan.'
        await guardar('fluidoMovimientos', {
          clase: 'filtro', sitio_id: sitio || null, tipo: 'compra', producto: nombreFiltro(m, ref), producto_codigo: claveFiltro(m, ref),
          unidad: 'und', cantidad: n, costo_unitario: Math.round((monto.usd / n) * 10000) / 10000,
          monto_bs: monto.monto_bs ?? null, tasa_bcv: monto.tasa_bcv ?? null,
          estado: 'recibido', fecha: dia, proveedor: proveedor.trim() || null, presentacion: null, notas: notas.trim() || null,
          articulo_codigo: null, factura_id: null, servicio_id: null, traslado_id: null, motivo: null,
        } as Partial<FluidoMovimiento>)
      })} />}
    >
      <div className="pila">
        {refs.length > 0 && (
          <Campo etiqueta="Filtro">
            <Selector valor={elegida} onCambio={setElegida} vacio="Otro: escribo marca y referencia"
              opciones={Object.fromEntries(refs.map((x) => [x.clave, `${x.marca} ${x.referencia} · ${etiqueta(TIPOS_FILTRO, x.tipo)}${x.asignados.length ? ` · ${x.asignados.length} asignado${x.asignados.length > 1 ? 's' : ''}` : ''}`]))} />
          </Campo>
        )}
        {!r && (
          <div className="grid grid-2">
            <Campo etiqueta="Marca"><input value={marca} onChange={(x) => setMarca(x.target.value)} placeholder="Fleetguard, Donaldson…" /></Campo>
            <Campo etiqueta="Referencia"><input value={referencia} onChange={(x) => setReferencia(x.target.value)} placeholder="LF9009" /></Campo>
          </div>
        )}
        <div className="grid grid-2">
          {sitios.hay && (
            <Campo etiqueta="Sitio donde quedan">
              <Selector valor={sitio} onCambio={setSitio} opciones={sitios.opciones} vacio="Elige…" />
            </Campo>
          )}
          <Campo etiqueta="Fecha de la factura">
            <input type="date" value={dia} max={hoyISO()} onChange={(x) => setDia(x.target.value)} />
          </Campo>
          <Campo etiqueta="Unidades" calc>
            <input inputMode="decimal" value={cantidad} onChange={(x) => setCantidad(x.target.value)} />
          </Campo>
          <Campo etiqueta="Proveedor">
            <input value={proveedor} onChange={(x) => setProveedor(x.target.value)} placeholder="Quién lo vendió" />
          </Campo>
        </div>
        <CampoMonto etiqueta="Costo total, sin IVA" fechaFactura={dia} valor={monto} onCambio={setMonto} />
        {n > 0 && monto.usd != null && <span className="sec chico">Entran <b>{n} und</b> a <b>{dinero(monto.usd / n)}</b> cada uno.</span>}
        <Campo etiqueta="Notas"><input value={notas} onChange={(x) => setNotas(x.target.value)} /></Campo>
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}

/**
 * Filtros por referencia: dónde está asignado cada uno (uno o más activos, iguales o
 * distintos) y cuántos hay. "Asignar a activos" crea el filtro en los que falten.
 */
export function FiltrosPorReferencia() {
  const e = useEmpresa()
  const refs = useMemo(() => referenciasFiltro(e.datos), [e.datos])
  const [asignar, setAsignar] = useState<ReferenciaFiltro | 'nuevo' | null>(null)
  const [equiv, setEquiv] = useState<ReferenciaFiltro | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const codigo = (id: string) => e.datos.activos.find((a) => a.id === id)?.codigo ?? '—'
  const comp = (id: string | null) => {
    const c = id ? e.datos.compartimientos.find((x) => x.id === id) : null
    return c ? etiqueta(COMPONENTES, c.componente) : 'Otros filtros'
  }
  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <div>
          <h2>Filtros por referencia</h2>
          <span className="sec chico">Un mismo filtro puede servir a varios activos. Asígnalo a todos los que lo usan: así la previsión suma lo que hace falta y avisa antes de quedarse sin ellos. En ⇄ Equivalencias ves las referencias de otras marcas.</span>
        </div>
        {e.puedeEscribir && e.rol !== 'campo' && <button onClick={() => setAsignar('nuevo')}>+ Asignar un filtro a activos</button>}
      </div>
      {refs.length === 0 ? (
        <Vacio>Todavía no hay filtros anotados en los activos.</Vacio>
      ) : (
        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Filtro</th><th>Tipo</th><th className="num">Activos</th><th className="num">En inventario</th><th /></tr></thead>
            <tbody>
              {refs.map((r) => (
                <Fragment key={r.clave}>
                  <tr className="clic" onClick={() => setAbierto(abierto === r.clave ? null : r.clave)} aria-expanded={abierto === r.clave}>
                    <td className="mono"><b>{abierto === r.clave ? '▾' : '▸'} {r.marca} {r.referencia}</b></td>
                    <td className="chico">{etiqueta(TIPOS_FILTRO, r.tipo)}</td>
                    <td className="num">{new Set(r.asignados.map((x) => x.activo_id)).size}</td>
                    <td className="num"><b style={r.existencia <= 0 ? { color: 'var(--critico)' } : undefined}>{numero(r.existencia, 0)} und</b></td>
                    <td className="num"><span className="fila" style={{ justifyContent: 'flex-end' }}>
                      <button className="chico" onClick={(ev) => { ev.stopPropagation(); setEquiv(r) }}>⇄ Equivalencias</button>
                      {e.puedeEscribir && e.rol !== 'campo' && <button className="chico" onClick={(ev) => { ev.stopPropagation(); setAsignar(r) }}>Asignar</button>}
                    </span></td>
                  </tr>
                  {abierto === r.clave && (
                    <tr>
                      <td colSpan={5} style={{ background: 'var(--superficie-2)' }}>
                        {r.asignados.length ? (
                          <span className="chico">{r.asignados.map((x) => `${codigo(x.activo_id)} · ${comp(x.compartimiento_id)}${x.cantidad > 1 ? ` ×${x.cantidad}` : ''}`).join('  ·  ')}</span>
                        ) : <span className="sec chico">No está asignado a ningún activo.</span>}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {asignar && <AsignarFiltro inicial={asignar === 'nuevo' ? null : asignar} onCerrar={() => setAsignar(null)} />}
      {equiv && <Equivalencias filtro={equiv} onCerrar={() => setEquiv(null)} />}
    </section>
  )
}

function AsignarFiltro({ inicial, onCerrar }: { inicial: ReferenciaFiltro | null; onCerrar: () => void }) {
  const { guardar, datos } = useEmpresa()
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const [marca, setMarca] = useState(inicial?.marca ?? '')
  const [referencia, setReferencia] = useState(inicial?.referencia ?? '')
  const [tipo, setTipo] = useState(inicial?.tipo && inicial.tipo !== 'otro' ? inicial.tipo : 'aceite')
  const [cantidad, setCantidad] = useState('1')
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const clave = claveFiltro(marca, referencia)
  const activos = datos.activos.filter((a) => a.activo).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))
  const yaTiene = (id: string) => datos.filtros.some((f) => f.activo_id === id && claveFiltro(f.marca, f.referencia) === clave)
  // El compartimiento al que va: el primero que acepta ese tipo de filtro; si ninguno, "Otros filtros"
  const compPara = (activoId: string) => datos.compartimientos.find((c) => c.activo_id === activoId && filtroPermitido(c.componente, tipo))?.id ?? null
  const alternar = (id: string) => { const s = new Set(elegidos); if (s.has(id)) s.delete(id); else s.add(id); setElegidos(s) }
  return (
    <Modal
      abierto
      titulo="Asignar un filtro a activos"
      onCerrar={onCerrar}
      pie={<Pie onCerrar={onCerrar} enviando={enviando} onGuardar={() => void enviar(async () => {
        if (!marca.trim() || !referencia.trim()) return 'Escribe la marca y la referencia.'
        const n = num(cantidad)
        if (!(n! > 0) || n! % 1) return 'La cantidad por activo es un número entero.'
        const nuevos = [...elegidos].filter((id) => !yaTiene(id))
        if (!nuevos.length) return 'Marca al menos un activo que no lo tenga.'
        for (const id of nuevos) {
          await guardar('filtros', { activo_id: id, compartimiento_id: compPara(id), tipo, marca: marca.trim().toUpperCase(), referencia: referencia.trim().toUpperCase(), cantidad: n!, notas: null } as Partial<Filtro>)
        }
      })} />}
    >
      <div className="pila">
        <div className="grid grid-3">
          <Campo etiqueta="Marca"><input value={marca} onChange={(x) => setMarca(x.target.value)} disabled={!!inicial} /></Campo>
          <Campo etiqueta="Referencia"><input value={referencia} onChange={(x) => setReferencia(x.target.value)} disabled={!!inicial} /></Campo>
          <Campo etiqueta="Tipo"><Selector valor={tipo} onCambio={setTipo} opciones={TIPOS_FILTRO} /></Campo>
          <Campo etiqueta="Cantidad por activo" calc><input inputMode="decimal" value={cantidad} onChange={(x) => setCantidad(x.target.value)} /></Campo>
        </div>
        <span className="chico"><b>Activos que lo usan</b> <span className="sec">(pueden ser iguales o distintos)</span></span>
        <div className="fila" style={{ flexWrap: 'wrap' }}>
          {activos.map((a) => (
            <label key={a.id} className="check chico">
              <input type="checkbox" checked={yaTiene(a.id) || elegidos.has(a.id)} disabled={yaTiene(a.id)} onChange={() => alternar(a.id)} />
              <span><b>{a.codigo}</b> {[a.marca, a.modelo].filter(Boolean).join(' ')}{yaTiene(a.id) ? ' (ya lo tiene)' : ''}</span>
            </label>
          ))}
        </div>
        <span className="sec chico">Va al compartimiento que acepta ese tipo de filtro (motor para el de lubricante, por ejemplo); si el activo no tiene ninguno, queda en "Otros filtros". El intervalo propio se pone después en la ficha del activo.</span>
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}
