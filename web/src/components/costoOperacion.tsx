// Costo de operación por km o por hora de un activo, y proyección de
// duración de sus neumáticos (regla de tres km / mm hasta 1,5 mm).
import { Fragment, useMemo, useState } from 'react'
import { useEmpresa } from '../lib/empresa'
import { COMPONENTES, CUENTAS, etiqueta } from '../lib/catalogos'
import { dinero, fecha, hoyISO, nombreNeumatico, numero } from '../lib/formato'
import { nombrePosicion } from '../lib/ejes'
import { MM_PROYECCION_FIRME, REMANENTE_MM, completitud, costoKmActivo, costoOperacion, naturalezaDe, perdidaPorPresion, type RubroKm, proyeccionNeumatico, type ProyeccionNeumatico, type Rubro, type Unidad } from '../lib/calculos'
import type { Activo, Neumatico } from '../lib/tipos'
import { Metrica, Pill, SoloPago, Vacio } from './ui'

export const PERIODOS_COSTO: Record<string, string> = { '2': 'Últimos 3 meses', '5': 'Últimos 6 meses', '11': 'Últimos 12 meses', todo: 'Todo el historial' }

/** Primer día del mes, `meses` atrás; null = todo el historial. */
export function desdePeriodo(periodo: string): string | null {
  if (periodo === 'todo') return null
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - Number(periodo))
  return d.toISOString().slice(0, 10)
}

export const un = (u: Unidad) => (u === 'km' ? 'km' : 'h')
export const porUn = (u: Unidad) => (u === 'km' ? 'por km' : 'por hora')

/**
 * Costo por unidad con los decimales que hacen falta para que las líneas
 * sumen a la vista (Andrea, 30/nov/2026: 6 × 0,002 no daba el 0,011 del
 * total): 4 decimales por debajo de US$ 0,10 por km, 3 por debajo de
 * US$ 1 y 2 desde ahí.
 */
export function dineroUnidad(v: number | null | undefined): string {
  if (v == null) return '—'
  const a = Math.abs(v)
  const dec = a < 0.1 ? 4 : a < 1 ? 3 : 2
  return `US$ ${new Intl.NumberFormat('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(v)}`
}

const RUBROS: Record<Rubro, string> = {
  combustible: 'Combustible',
  fluidos: 'Lubricantes, grasa y filtros',
  neumaticos: 'Neumáticos (desgaste medido)',
  mantenimiento: 'Mantenimiento',
}

export function TarjetaCostoOperacion({ activo }: { activo: Activo }) {
  const e = useEmpresa()
  const [periodo, setPeriodo] = useState('5')
  const desde = desdePeriodo(periodo)
  const c = useMemo(() => costoOperacion(activo, e.datos, desde, hoyISO()), [activo, e.datos, desde])
  if (!e.tiene('costo_por_hora')) return <SoloPago que={`El costo de operación ${porUn(activo.medidor === 'horas' ? 'horas' : 'km')}`} />
  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <h2>Gasto real del periodo {activo.medidor === 'horas' ? 'por hora' : 'por km'}</h2>
        <select value={periodo} onChange={(x) => setPeriodo(x.target.value)} style={{ maxWidth: 200 }}>
          {Object.entries(PERIODOS_COSTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {!c ? (
        <Vacio>
          Sin recorrido en el periodo para dividir. Registra las lecturas de {activo.medidor === 'horas' ? 'horómetro' : 'odómetro'} (la app las pide cada 7 días).
        </Vacio>
      ) : (
        <>
          <div className="grid grid-3">
            <Metrica valor={dineroUnidad(c.porUnidad)} etiqueta={`Costo total ${porUn(c.unidad)}`} />
            <Metrica valor={dinero(c.total)} etiqueta="Gastado en el periodo" />
            <Metrica valor={`${numero(c.uso)} ${un(c.unidad)}`} etiqueta={`Trabajados del ${fecha(c.desde)} al ${fecha(c.hasta)}`} />
          </div>
          <div className="sec chico">
            Cálculo: {dinero(c.total)} ÷ {numero(c.uso)} {un(c.unidad)} = <b>{dineroUnidad(c.porUnidad)} {porUn(c.unidad)}</b>. Lo trabajado es la
            diferencia entre la última lectura antes del periodo y la mayor lectura dentro de él.
          </div>
          {c.partes.length === 0 ? (
            <Vacio>Sin gastos registrados en el periodo.</Vacio>
          ) : (
            <div className="tabla-wrap">
              <table>
                <thead>
                  <tr><th>Rubro</th><th className="num">Gastado</th><th className="num">{porUn(c.unidad).replace('por ', 'Por ')}</th><th className="num">%</th></tr>
                </thead>
                <tbody>
                  {c.partes.map((p) => (
                    <tr key={p.rubro + (p.cuenta ?? '')}>
                      <td>{p.rubro === 'mantenimiento' ? <>{RUBROS.mantenimiento}: {etiqueta(CUENTAS, p.cuenta!)}</> : RUBROS[p.rubro]}</td>
                      <td className="num">{dinero(p.monto)}</td>
                      <td className="num">{dineroUnidad(p.porUnidad)}</td>
                      <td className="num">{numero((p.monto / c.total) * 100, 1)} %</td>
                    </tr>
                  ))}
                  <tr style={{ background: 'var(--superficie-2)' }}>
                    <td><b>Total</b></td>
                    <td className="num"><b>{dinero(c.total)}</b></td>
                    <td className="num"><b>{dineroUnidad(c.porUnidad)}</b></td>
                    <td className="num">100 %</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          <ul className="sec chico" style={{ margin: 0, paddingLeft: 18 }}>
            <li>
              Neumáticos: cada mm gastado y medido en este activo vale costo del neumático ÷ (profundidad de nuevo − {numero(REMANENTE_MM, 1)} mm).
              El desgaste después de la última medición entra cuando se vuelve a medir.
            </li>
            {c.fortuito > 0 && <li>Además hubo {dinero(c.fortuito)} en gastos fortuitos (choque, daño, robo…): son reales, pero no entran en el costo por km.</li>}
            {c.cargasSinCosto > 0 && <li>{c.cargasSinCosto} {c.cargasSinCosto === 1 ? 'carga de combustible no tiene costo y no suma' : 'cargas de combustible no tienen costo y no suman'}.</li>}
            {c.neumaticosSinCosto > 0 && <li>{c.neumaticosSinCosto} {c.neumaticosSinCosto === 1 ? 'neumático gastó banda pero no tiene costo o profundidad de nuevo: no suma' : 'neumáticos gastaron banda pero no tienen costo o profundidad de nuevo: no suman'}.</li>}
            {c.gastoCuentaNeumaticos > 0 && (
              <li>
                Hay {dinero(c.gastoCuentaNeumaticos)} en la cuenta Neumáticos y rines. Si alguno es la compra de un caucho que ya tiene su costo cargado, se está contando dos veces:
                deja ahí solo reparaciones, renovaciones y rines.
              </li>
            )}
          </ul>
        </>
      )}
    </section>
  )
}

/** Texto corto de la proyección para listas. */
export function textoProyeccion(p: ProyeccionNeumatico): string {
  if (p.llego) return `Llegó a ${numero(REMANENTE_MM, 1)} mm`
  const queda = p.restanteHoy ?? p.restante
  return `Quedan ~${numero(queda)} ${un(p.unidad)}`
}

/** Proyección de duración de los neumáticos montados en el activo. */
export function ProyeccionNeumaticos({ activo, montados }: { activo: Activo; montados: Map<string, Neumatico> }) {
  const e = useEmpresa()
  const filas = useMemo(
    () => [...montados.entries()].sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true })).map(([pos, n]) => ({ pos, n, ...proyeccionNeumatico(n, e.datos) })),
    [montados, e.datos],
  )
  const verCostos = !e.reportesBloqueados
  if (!filas.length) return null
  const u = activo.medidor === 'horas' ? 'h' : 'km'
  return (
    <section className="tarjeta pila">
      <h2>Proyección de duración</h2>
      <span className="sec chico">
        Regla de tres: {u} recorridos ÷ mm gastados = {u} por mm. Con eso se calcula cuánto le falta hasta {numero(REMANENTE_MM, 1)} mm, el remanente para
        sustituirlo o mandarlo a renovar si la carcasa está buena.
      </span>
      <div className="tabla-wrap">
        <table>
          <thead>
            <tr>
              <th>Posición</th><th>Neumático</th><th className="num">Última medida</th><th className="num">{u} por mm</th>
              <th className="num">Vida proyectada</th><th>Le queda</th>{verCostos && <th className="num">Costo {u === 'km' ? 'por km' : 'por hora'}</th>}
            </tr>
          </thead>
          <tbody>
            {filas.map(({ pos, n, proyeccion: p, motivo }) => (
              <tr key={pos}>
                <td>{nombrePosicion(pos)}</td>
                <td>{nombreNeumatico(n)}<div className="sec chico">{[n.marca, n.medida].filter(Boolean).join(' · ')}</div></td>
                {!p ? (
                  <td colSpan={verCostos ? 5 : 4} className="sec chico">{motivo}</td>
                ) : (
                  <>
                    <td className="num">
                      {numero(p.mmUltima, 1)} mm<div className="sec chico">{fecha(p.fechaUltima)}</div>
                      {p.mmHoy != null && p.mmHoy < p.mmUltima && <div className="sec chico">hoy ~{numero(p.mmHoy, 1)} mm</div>}
                    </td>
                    <td className="num">
                      {numero(p.porMm)}
                      <div className="sec chico">{numero(p.usoMedido)} {un(p.unidad)} ÷ {numero(p.mmGastados, 1)} mm</div>
                    </td>
                    <td className="num">
                      {p.vidaTotal != null ? `${numero(p.vidaTotal)} ${un(p.unidad)}` : '—'}
                      {p.mmNuevo != null && <div className="sec chico">de {numero(p.mmNuevo, 1)} a {numero(REMANENTE_MM, 1)} mm</div>}
                    </td>
                    <td>
                      {p.llego ? (
                        <Pill tono="critico">Sustituir o renovar</Pill>
                      ) : (
                        <>
                          <b>~{numero(p.restanteHoy ?? p.restante)} {un(p.unidad)}</b>
                          {p.lecturaRetiro != null && <div className="sec chico">a los {numero(p.lecturaRetiro)} {un(p.unidad)} del activo</div>}
                          {p.fechaRetiro && <div className="sec chico">cerca del {fecha(p.fechaRetiro)}</div>}
                        </>
                      )}
                      {p.preliminar && <div><Pill tono="alerta">Preliminar</Pill> <span className="sec chico">menos de {MM_PROYECCION_FIRME} mm medidos</span></div>}
                      {p.tasaBandaAnterior && <div className="sec chico">Banda renovada: usa el desgaste de la banda anterior.</div>}
                    </td>
                    {verCostos && (
                      <td className="num">
                        {p.costoPorUnidad != null ? dineroUnidad(p.costoPorUnidad) : <span className="sec chico">{(n.renovaciones ?? 0) > 0 ? 'renovado' : 'sin costo'}</span>}
                      </td>
                    )}
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Dinero perdido por presión fuera de la ideal en este activo (curva TMC). */
export function PerdidaPresionActivo({ activo }: { activo: Activo }) {
  const e = useEmpresa()
  const [periodo, setPeriodo] = useState('5')
  const desde = desdePeriodo(periodo)
  const r = useMemo(() => perdidaPorPresion(e.datos, desde, hoyISO()).get(activo.id) ?? null, [e.datos, desde, activo.id])
  if (e.reportesBloqueados) return null
  const porNeumatico = new Map<string, { pos: string; uso: number; dinero: number; peor: number; tramos: number; sinCosto: boolean }>()
  for (const t of r?.tramos ?? []) {
    const f = porNeumatico.get(t.neumaticoId) ?? { pos: t.posicion, uso: 0, dinero: 0, peor: 1, tramos: 0, sinCosto: false }
    f.pos = t.posicion
    f.uso += t.uso
    f.dinero += t.dinero ?? 0
    f.sinCosto ||= t.dinero == null && t.desgasteExtra > 0
    if (Math.abs(1 - t.proporcion) > Math.abs(1 - f.peor)) f.peor = t.proporcion
    f.tramos++
    porNeumatico.set(t.neumaticoId, f)
  }
  const filas = [...porNeumatico.entries()].sort((a, b) => b[1].dinero - a[1].dinero)
  const dias = desde ? (Date.now() - new Date(desde).getTime()) / 86_400_000 : null
  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <h2>Dinero perdido por presión</h2>
        <select value={periodo} onChange={(x) => setPeriodo(x.target.value)} style={{ maxWidth: 200 }}>
          {Object.entries(PERIODOS_COSTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {!r || !r.tramos.length ? (
        <Vacio>Hacen falta dos inspecciones de presión (o un montaje y una inspección) con {activo.medidor === 'horas' ? 'horómetro' : 'odómetro'} para calcularlo.</Vacio>
      ) : (
        <>
          <div className="grid grid-3">
            <Metrica valor={dinero(r.total)} etiqueta="Perdido en el periodo" tono={r.total > 0 ? 'alerta' : undefined} />
            <Metrica valor={dinero(r.desgaste)} etiqueta="Neumáticos gastados de más" />
            <Metrica valor={dinero(r.combustible)} etiqueta="Combustible de más (estimado)" />
          </div>
          {dias != null && dias > 20 && r.total > 0 && (
            <div className="aviso alerta chico">A este ritmo son cerca de <b>{dinero((r.total / dias) * 365)} al año</b> solo en este activo.</div>
          )}
          <div className="tabla-wrap">
            <table>
              <thead>
                <tr><th>Neumático</th><th>Posición</th><th className="num">Peor presión</th><th className="num">Recorrido</th><th className="num">Perdido</th></tr>
              </thead>
              <tbody>
                {filas.map(([id, f]) => {
                  const n = e.datos.neumaticos.find((x) => x.id === id)
                  const pct = Math.round((f.peor - 1) * 100)
                  return (
                    <tr key={id}>
                      <td>{n ? nombreNeumatico(n) : '—'}</td>
                      <td>{nombrePosicion(f.pos)}</td>
                      <td className="num">
                        {pct === 0 ? 'en la ideal' : <Pill tono={pct <= -20 ? 'critico' : pct < -5 || pct > 10 ? 'alerta' : undefined}>{pct > 0 ? '+' : ''}{pct} %</Pill>}
                      </td>
                      <td className="num">{numero(f.uso)} {un(r.unidad)}</td>
                      <td className="num">{f.sinCosto && !f.dinero ? <span className="sec chico">sin costo</span> : dinero(f.dinero)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <ul className="sec chico" style={{ margin: 0, paddingLeft: 18 }}>
            <li>
              Presión con que rodó cada tramo: el promedio entre la que se dejó en la inspección anterior y la que se encontró en esta (la primera vez, la encontrada).
            </li>
            <li>
              Desgaste (curva TMC): 10 % bajo = 12 % menos vida; 20 % bajo = 30 % menos; 10 % alto = 5 % más desgaste. Lo perdido es ese desgaste de más al costo
              por {un(r.unidad)} de cada neumático.
            </li>
            <li>Combustible: 0,5 % más por cada 10 % de baja presión promedio del activo, a su costo de combustible por {un(r.unidad)} (las fuentes dan de 0,2 a 1 %).</li>
            {r.sinCosto > 0 && <li>Hay neumáticos sin costo cargado: su desgaste de más no se puede pasar a dinero.</li>}
          </ul>
        </>
      )}
    </section>
  )
}

const RUBROS_KM: Record<RubroKm, string> = {
  neumaticos: 'Neumáticos',
  aceites: 'Lubricantes y grasa (cambios)',
  rellenos: 'Rellenos y engrase',
  combustible: 'Combustible',
  mantenimiento: 'Mantenimiento',
  fijos: 'Costos fijos (operador, seguro…)',
  depreciacion: 'Depreciación',
  indirectos: 'Indirectos de la empresa',
}

/** Costo por km y cada 1.000 km, para el dueño. */
export function textoCostoKm(v: number, u: Unidad): string {
  return u === 'km' ? `${dineroUnidad(v)} por km · ${dinero(v * 1000)} cada 1.000 km` : `${dinero(v)} por hora`
}

/**
 * Cuánto le cuesta al dueño cada km (u hora) de este activo: neumáticos y
 * aceites proyectados (no dependen del mes) y lo demás real.
 */
export function TarjetaCostoKm({ activo }: { activo: Activo }) {
  const e = useEmpresa()
  const completo = e.tiene('costo_completo')
  const c = useMemo(() => costoKmActivo(activo, e.datos, undefined, { completo }), [activo, e.datos, completo])
  const comp = useMemo(() => completitud(activo, e.datos), [activo, e.datos])
  if (!e.tiene('costo_por_hora')) {
    return (
      <section className="tarjeta pila">
        <h2>Cuánto cuesta cada km de {activo.codigo}</h2>
        <span className="sec chico">
          Neumáticos, lubricantes y grasa proyectados, combustible y mantenimiento reales, costos fijos del operador y el seguro, depreciación, indirectos de la
          empresa y el costo por km cargado con el retorno vacío. Todo en dólares.
        </span>
        <SoloPago que="El costo por km completo" />
      </section>
    )
  }
  const u = un(c.unidad)
  const rubros = (Object.keys(RUBROS_KM) as RubroKm[]).filter((r) => c.lineas.some((l) => l.rubro === r))
  return (
    <section className="tarjeta pila costo-km">
      <div>
        <h2>Cuánto cuesta cada {c.unidad === 'km' ? 'km' : 'hora'} de {activo.codigo}</h2>
        <span className="sec chico">Neumáticos, lubricantes y grasa proyectados (no dependen de si este mes tocó comprar); combustible y mantenimiento, lo real.</span>
      </div>
      {c.lineas.length === 0 ? (
        <Vacio>Todavía no hay datos para calcularlo: registra lecturas, cambios de lubricante con su costo y neumáticos con su costo.</Vacio>
      ) : (
        <>
          <div className="costo-km-total">
            <b>{c.unidad === 'km' ? dineroUnidad(c.porUnidad) : dinero(c.porUnidad)}</b>
            <span>por {c.unidad === 'km' ? 'km' : 'hora'}</span>
            {c.unidad === 'km' && <span className="sec">· {dinero(c.porUnidad * 1000)} cada 1.000 km</span>}
          </div>
          {c.porUnidadCargado != null && (
            <div className="chico">
              Por km <b>cargado</b>: <b>{dineroUnidad(c.porUnidadCargado)}</b> ({numero(activo.pct_retorno_vacio, 0)} % de sus km va vacío). Esa es la base para el precio del flete.
            </div>
          )}
          {c.usoMes != null && <span className="sec chico">Trabaja unos {numero(c.usoMes)} {u} al mes. Si trabaja más, los fijos se reparten en más km y el costo por km baja.</span>}
          <div className="completitud">
            <span className="chico">Tu costo por {u} está <b>{comp.pct} % completo</b>{comp.pct < 100 ? ': el real es mayor.' : '.'}</span>
            <div className="barra"><span style={{ width: `${comp.pct}%` }} /></div>
            {comp.pct < 100 && <span className="sec chico">Falta: {comp.items.filter((i) => !i.listo).map((i) => i.texto.toLowerCase()).join(' · ')}.</span>}
          </div>
          {!completo && <SoloPago que="Sumar los costos fijos, la depreciación, los indirectos y el retorno vacío" />}
          <div className="barra-rubros" aria-hidden="true">
            {rubros.map((r) => {
              const v = c.lineas.filter((l) => l.rubro === r).reduce((t, l) => t + l.porUnidad, 0)
              return <span key={r} className={'rubro-' + r} style={{ width: `${(v / c.porUnidad) * 100}%` }} title={RUBROS_KM[r]} />
            })}
          </div>
          <div className="tabla-wrap">
            <table>
              <thead>
                <tr><th>Rubro</th><th>Cómo se calcula</th><th className="num">Por {u}</th><th className="num">%</th></tr>
              </thead>
              <tbody>
                {rubros.map((r) => {
                  const ls = c.lineas.filter((l) => l.rubro === r)
                  const v = ls.reduce((t, l) => t + l.porUnidad, 0)
                  return (
                    <Fragment key={r}>
                      <tr style={{ background: 'var(--superficie-2)' }}>
                        <td><span className={'punto-rubro rubro-' + r} /> <b>{RUBROS_KM[r]}</b></td>
                        <td className="sec chico">{ls.every((l) => l.tipo === 'proyectado') ? 'Proyectado' : ls.every((l) => l.tipo === 'real') ? 'Real' : 'Proyectado y real'}</td>
                        <td className="num"><b>{c.unidad === 'km' ? dineroUnidad(v) : dinero(v)}</b></td>
                        <td className="num">{numero((v / c.porUnidad) * 100, 1)} %</td>
                      </tr>
                      {ls.map((l, i) => (
                        <tr key={i}>
                          <td className="chico" style={{ paddingLeft: 24 }}>{r === 'aceites' ? etiqueta(COMPONENTES, l.detalle) : l.detalle}</td>
                          <td className="sec chico">{l.base}{l.estimado && <> <Pill tono="alerta">estimado</Pill></>}</td>
                          <td className="num chico">{c.unidad === 'km' ? dineroUnidad(l.porUnidad) : dinero(l.porUnidad)}</td>
                          <td />
                        </tr>
                      ))}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
          <span className="sec chico">Cada línea va redondeada; los subtotales y el total se calculan sin redondear, así que la suma a la vista puede diferir en el último decimal.</span>
          {c.perdidaPresion != null && (
            <div className="aviso alerta chico">
              De ese costo, <b>{c.unidad === 'km' ? dineroUnidad(c.perdidaPresion) : dinero(c.perdidaPresion)} por {u}</b> se pierden por rodar con presión fuera de la ideal (últimos 6 meses):
              neumáticos gastados de más y combustible. Con las presiones al día, cada {c.unidad === 'km' ? '1.000 km' : '100 h'} costaría {dinero(c.perdidaPresion * (c.unidad === 'km' ? 1000 : 100))} menos.
            </div>
          )}
        </>
      )}
      {c.fortuitos.length > 0 && (
        <div className="tarjeta pila" style={{ margin: 0, borderStyle: 'dashed' }}>
          <b>Gastos fortuitos: {dinero(c.fortuitos.reduce((t, x) => t + x.monto, 0))} en los últimos 12 meses</b>
          <span className="sec chico">Son reales, pero no vienen del uso: le pasarían igual a un camión nuevo o usado. Por eso no entran en el costo por km.</span>
          <ul className="chico" style={{ margin: 0, paddingLeft: 18 }}>
            {c.fortuitos.map((x) => (
              <li key={x.id}>{fecha(x.fecha)} · {x.descripcion} · <b>{dinero(x.monto)}</b>{naturalezaDe(x).motivo ? <span className="sec"> ({naturalezaDe(x).motivo})</span> : null}</li>
            ))}
          </ul>
        </div>
      )}
      {c.faltan.length > 0 && (
        <details className="chico">
          <summary>Falta en el cálculo ({c.faltan.length}): el costo real es mayor</summary>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {c.faltan.map((f, i) => (
              <li key={i}>{RUBROS_KM[f.rubro]} · {f.rubro === 'aceites' ? etiqueta(COMPONENTES, f.detalle) : f.detalle}: {f.motivo}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
