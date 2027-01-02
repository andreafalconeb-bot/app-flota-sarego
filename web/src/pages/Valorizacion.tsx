// Valorización de las órdenes de servicio para contabilidad (Andrea, 2/ene/2027; 0010).
// La mano de obra la especifica la oficina con el analista: la app no la calcula.
import { useMemo, useState } from 'react'
import { useEmpresa } from '../lib/empresa'
import { CUENTAS, TIPOS_COSTO, etiqueta } from '../lib/catalogos'
import { dinero, fecha, hoyISO } from '../lib/formato'
import { etiquetaOrden } from '../lib/ordenes'
import type { Costo } from '../lib/tipos'
import { CLASES, csvContable, cuentaSugerida, ordenesDelPeriodo, resumenContable, valorizar, type Valorizacion as V } from '../lib/valorizacion'
import { CampoMonto, type MontoEnDolares } from '../components/costoCompleto'
import { Campo, ErrorMsg, Modal, Pill, Selector, Vacio, mensajeError } from '../components/ui'
import { PanelAyuda } from '../components/ayuda'

const primeroDelMes = () => hoyISO().slice(0, 8) + '01'

export default function Valorizacion() {
  const e = useEmpresa()
  const d = e.datos
  const [desde, setDesde] = useState(primeroDelMes())
  const [hasta, setHasta] = useState(hoyISO())
  const [estado, setEstado] = useState<'todas' | 'por' | 'listas'>('todas')
  const [sitio, setSitio] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)

  const todas = useMemo(() => ordenesDelPeriodo(d, desde, hasta), [d, desde, hasta])
  const lista = todas.filter((v) => (estado === 'todas' || (estado === 'por' ? !v.valorizada : v.valorizada)) && (!sitio || (v.sitio?.id ?? '-') === sitio))
  const resumen = useMemo(() => resumenContable(lista), [lista])
  const porValorizar = todas.filter((v) => !v.valorizada).length
  const totalListas = lista.filter((v) => v.valorizada).reduce((t, v) => t + v.total, 0)

  if (!e.verCostos) return <Vacio>Esta pantalla es de la oficina: tu usuario no ve costos.</Vacio>

  const exportar = () => {
    const blob = new Blob([csvContable(lista)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `valorizacion-${desde}-a-${hasta}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const actual = abierta ? todas.find((v) => v.orden.id === abierta) : null

  return (
    <div className="pila">
      <div className="fila-entre">
        <h1>Valorización</h1>
        <button onClick={exportar} disabled={!lista.some((v) => v.valorizada)}>⬇ Exportar para contabilidad (Excel)</button>
      </div>
      <p className="chico" style={{ margin: 0 }}>
        Cada orden de servicio (una hoja) suma sus materiales, que ya traen su costo, y la mano de obra que la oficina anota con el analista.
        Al marcarla <b>valorizada</b> queda en su campamento (centro de costo) y sale en el archivo para contabilidad.
      </p>
      <PanelAyuda clave="valorizacion" />

      <section className="tarjeta fila" style={{ flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
        <Campo etiqueta="Desde"><input type="date" value={desde} onChange={(x) => setDesde(x.target.value)} /></Campo>
        <Campo etiqueta="Hasta"><input type="date" value={hasta} onChange={(x) => setHasta(x.target.value)} /></Campo>
        <Campo etiqueta="Estado">
          <Selector valor={estado} onCambio={(v) => setEstado(v as typeof estado)} opciones={{ todas: 'Todas', por: 'Por valorizar', listas: 'Valorizadas' }} />
        </Campo>
        <Campo etiqueta="Campamento">
          <Selector valor={sitio} onCambio={setSitio} opciones={{ ...Object.fromEntries(d.sitios.map((s) => [s.id, s.nombre])), '-': 'Sin campamento' }} vacio="Todos" />
        </Campo>
        <span className="chico">{porValorizar ? <Pill tono="ambar">{porValorizar} por valorizar</Pill> : <Pill tono="ok">Todo valorizado</Pill>}</span>
      </section>

      <section className="tarjeta pila">
        <h2>Órdenes</h2>
        {!lista.length ? <Vacio>No hay órdenes de servicio en estas fechas. Las crea cada servicio de lubricación o movimiento de cauchos, o una hoja cargada.</Vacio> : (
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Fecha</th><th>Orden</th><th>Activo</th><th>Campamento</th><th>Trabajos</th><th className="num">Materiales</th><th className="num">Mano de obra</th><th className="num">Total</th><th>Estado</th></tr></thead>
              <tbody>
                {lista.map((v) => (
                  <tr key={v.orden.id} className="clic" onClick={() => setAbierta(v.orden.id)}>
                    <td>{fecha(v.orden.fecha)}</td>
                    <td>{etiquetaOrden(v.orden)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}><b>{v.activo?.codigo ?? '—'}</b></td>
                    <td>{v.sitio?.nombre ?? <span className="chico">Sin campamento</span>}</td>
                    <td className="chico">{v.trabajos.length ? v.trabajos.slice(0, 2).join(' · ') + (v.trabajos.length > 2 ? ` · +${v.trabajos.length - 2}` : '') : '—'}</td>
                    <td className="num">{dinero(v.materiales)}</td>
                    <td className="num">{v.manoObra ? dinero(v.manoObra) : <span className="chico">—</span>}</td>
                    <td className="num"><b>{dinero(v.total)}</b></td>
                    <td>{v.valorizada ? <Pill tono="ok">Valorizada</Pill> : <Pill tono="ambar">Por valorizar</Pill>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!!resumen.length && (
        <section className="tarjeta pila">
          <h2>Por centro de costo y cuenta <span className="chico">(solo lo valorizado · {dinero(totalListas)})</span></h2>
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Centro de costo</th><th>Código</th><th>Cuenta</th><th className="num">Materiales</th><th className="num">Mano de obra</th><th className="num">Otros</th><th className="num">Total</th></tr></thead>
              <tbody>
                {resumen.map((f) => (
                  <tr key={f.centro + f.cuenta}>
                    <td>{f.centro}</td><td>{f.codigo || '—'}</td><td>{etiqueta(CUENTAS, f.cuenta)}</td>
                    <td className="num">{dinero(f.materiales)}</td><td className="num">{dinero(f.manoObra)}</td><td className="num">{dinero(f.otros)}</td><td className="num"><b>{dinero(f.total)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {actual && <Orden v={actual} onCerrar={() => setAbierta(null)} />}
    </div>
  )
}

function Orden({ v, onCerrar }: { v: V; onCerrar: () => void }) {
  const e = useEmpresa()
  const [error, setError] = useState<string | null>(null)
  const [nueva, setNueva] = useState(false)
  // Se recalcula con los datos del momento (al agregar una línea cambia).
  const w = valorizar(e.datos.ordenes.find((o) => o.id === v.orden.id) ?? v.orden, e.datos)
  const sinCampamento = !w.activo?.sitio_id && !w.valorizada

  const marcar = async (si: boolean) => {
    setError(null)
    try {
      await e.parchar('ordenes', w.orden.id, si ? { valorizada_at: new Date().toISOString(), sitio_id: w.activo?.sitio_id ?? null } : { valorizada_at: null, sitio_id: null })
      if (si) onCerrar()
    } catch (x) { setError(mensajeError(x)) }
  }
  const quitar = async (id: string) => {
    if (!confirm('¿Quitar esta línea de la orden?')) return
    try { await e.borrar('costos', id) } catch (x) { setError(mensajeError(x)) }
  }

  return (
    <Modal abierto ayuda="valorizacion" titulo={`${etiquetaOrden(w.orden)} · ${w.activo?.codigo ?? ''} · ${fecha(w.orden.fecha)}`} onCerrar={onCerrar} ancho="grande"
      pie={<>
        <ErrorMsg error={error} />
        {w.valorizada
          ? <button onClick={() => void marcar(false)} disabled={!e.puedeEscribir}>Reabrir para corregir</button>
          : <button className="primario" onClick={() => void marcar(true)} disabled={!e.puedeEscribir || !w.lineas.length}>✓ Marcar valorizada</button>}
      </>}>
      <div className="pila">
        <div className="fila" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span>Campamento: <b>{w.sitio?.nombre ?? 'Sin campamento'}</b>{w.sitio?.centro_costo ? ` · ${w.sitio.centro_costo}` : ''}</span>
          {w.valorizada ? <Pill tono="ok">Valorizada el {fecha(w.orden.valorizada_at!)}</Pill> : <Pill tono="ambar">Por valorizar</Pill>}
        </div>
        {sinCampamento && <div className="aviso">El activo no tiene campamento: la orden irá a "Sin campamento". Se lo pones en Activos → el activo → Datos → Editar.</div>}

        <div>
          <b>Trabajos</b>
          {w.trabajos.length ? <ul style={{ margin: '4px 0' }}>{w.trabajos.map((t, i) => <li key={i}>{t}</li>)}</ul> : <p className="chico">Sin servicios ni movimientos de cauchos.</p>}
        </div>

        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Tipo</th><th>Descripción</th><th>Cuenta</th><th className="num">US$</th><th></th></tr></thead>
            <tbody>
              {w.lineas.map((l) => (
                <tr key={l.id}>
                  <td>{CLASES[l.clase]}</td>
                  <td>{l.descripcion}{l.origen === 'servicio' && <span className="chico"> · del servicio</span>}</td>
                  <td>{etiqueta(CUENTAS, l.cuenta)}</td>
                  <td className="num">{dinero(l.monto)}</td>
                  <td>{l.origen === 'gasto' && !w.valorizada && <button className="chico" onClick={() => void quitar(l.id)}>Quitar</button>}</td>
                </tr>
              ))}
              {!w.lineas.length && <tr><td colSpan={5} className="chico">Sin costos todavía.</td></tr>}
            </tbody>
            <tfoot>
              <tr><td colSpan={3}>Materiales {dinero(w.materiales)} · Mano de obra {dinero(w.manoObra)} · Otros {dinero(w.otros)}</td><td className="num"><b>{dinero(w.total)}</b></td><td></td></tr>
            </tfoot>
          </table>
        </div>
        <p className="chico" style={{ margin: 0 }}>
          Los materiales salen del servicio (del inventario a costo promedio, o la compra puntual) y se corrigen en el servicio.
          La mano de obra y lo demás lo anota la oficina con el analista: entra también en el costo por km del activo.
        </p>
        {!w.valorizada && (nueva
          ? <NuevaLinea v={w} onListo={() => setNueva(false)} />
          : <div><button onClick={() => setNueva(true)} disabled={!e.puedeEscribir}>+ Mano de obra u otro gasto</button></div>)}
      </div>
    </Modal>
  )
}

function NuevaLinea({ v, onListo }: { v: V; onListo: () => void }) {
  const e = useEmpresa()
  const [tipo, setTipo] = useState<Costo['tipo']>('mano_obra')
  const [descripcion, setDescripcion] = useState('')
  const [proveedor, setProveedor] = useState('')
  const [factura, setFactura] = useState('')
  const [cuenta, setCuenta] = useState(cuentaSugerida(v))
  const [monto, setMonto] = useState<MontoEnDolares>({ usd: null, monto_bs: null, tasa_bcv: null })
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const guardar = async () => {
    setError(null)
    if (!descripcion.trim()) return setError('Escribe qué se está cobrando (por ejemplo: "Rotación y calibración, 2 técnicos").')
    if (monto.usd == null || !(monto.usd > 0)) return setError('Pon el monto en US$ (o en Bs con la tasa BCV).')
    setGuardando(true)
    try {
      await e.guardar('costos', {
        activo_id: v.orden.activo_id, orden_id: v.orden.id, fecha: v.orden.fecha, cuenta, tipo,
        descripcion: descripcion.trim(), proveedor: proveedor.trim() || null, factura: factura.trim() || null,
        monto: monto.usd, monto_bs: monto.monto_bs ?? null, tasa_bcv: monto.tasa_bcv ?? null, km: null, horas: null,
        naturaleza: 'uso', naturaleza_motivo: 'trabajo de una orden de servicio',
      } as Partial<Costo>)
      onListo()
    } catch (x) { setError(mensajeError(x)) } finally { setGuardando(false) }
  }

  const delServicio = v.lineas.filter((l) => l.origen === 'servicio' && l.clase === 'mano_obra').reduce((t, l) => t + l.monto, 0)
  return (
    <section className="tarjeta pila" style={{ background: 'var(--fondo, #f7f9fb)' }}>
      {delServicio > 0 && <div className="aviso">El servicio ya trae {dinero(delServicio)} de mano de obra. Anota aquí solo lo que falte, para no cobrarla dos veces.</div>}
      <div className="grid grid-2">
        <Campo etiqueta="Tipo"><Selector valor={tipo} onCambio={(x) => setTipo(x as Costo['tipo'])} opciones={TIPOS_COSTO} /></Campo>
        <Campo etiqueta="Cuenta"><Selector valor={cuenta} onCambio={setCuenta} opciones={CUENTAS} /></Campo>
        <Campo etiqueta="Descripción"><input value={descripcion} onChange={(x) => setDescripcion(x.target.value)} placeholder="Rotación y calibración, 2 técnicos, 1,5 h" /></Campo>
        <CampoMonto etiqueta="Monto sin IVA" fechaFactura={v.orden.fecha} valor={monto} onCambio={setMonto} />
        <Campo etiqueta="Proveedor (vacío = personal propio)"><input value={proveedor} onChange={(x) => setProveedor(x.target.value)} /></Campo>
        <Campo etiqueta="N.º de factura (si la hay)"><input value={factura} onChange={(x) => setFactura(x.target.value)} /></Campo>
      </div>
      <ErrorMsg error={error} />
      <div className="fila">
        <button className="primario" onClick={() => void guardar()} disabled={guardando}>{guardando ? 'Guardando…' : 'Agregar a la orden'}</button>
        <button onClick={onListo}>Cancelar</button>
      </div>
    </section>
  )
}
