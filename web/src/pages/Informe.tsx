// Informe mensual al dueño de la flota (Andrea, 30/nov/2026): una página
// para leer o guardar en PDF (Descargar PDF = imprimir → Guardar como
// PDF). Todo en US$. La productividad de cada activo queda para después.
import { useMemo, useState } from 'react'
import { useEmpresa } from '../lib/empresa'
import { dinero, fecha, numero } from '../lib/formato'
import { informeMensual, type RubroInforme } from '../lib/calculos'
import { dineroUnidad } from '../components/costoOperacion'
import { Bloqueado } from '../components/costoCompleto'

const RUBROS: Record<RubroInforme, string> = {
  combustible: 'Combustible',
  aceites: 'Lubricantes, grasa y filtros',
  neumaticos: 'Neumáticos (desgaste y reparaciones)',
  mantenimiento: 'Mantenimiento por uso',
  fijos: 'Fijos, depreciación e indirectos',
}

const nombreMes = (mes: string) => {
  const t = new Intl.DateTimeFormat('es-VE', { month: 'long', year: 'numeric' }).format(new Date(mes + '-15T12:00:00'))
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function meses(): string[] {
  const d = new Date()
  return Array.from({ length: 12 }, (_, i) => {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 15)
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`
  })
}

export default function Informe() {
  const e = useEmpresa()
  const lista = meses()
  // Por defecto, el último mes cerrado
  const [mes, setMes] = useState(lista[1])
  const completo = e.tiene('costo_completo')
  const inf = useMemo(() => informeMensual(e.datos, mes, { completo }), [e.datos, mes, completo])
  if (e.reportesBloqueados) return <div className="aviso error">El informe vuelve cuando sincronices este equipo con internet.</div>
  const variacion = inf.flota.porKm != null && inf.anterior.porKm ? inf.flota.porKm / inf.anterior.porKm - 1 : null
  const maxRubro = Math.max(1, ...Object.values(inf.flota.rubros))
  const conKm = inf.filas.filter((f) => f.unidad === 'km')
  const conHoras = inf.filas.filter((f) => f.unidad === 'horas')

  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="titulo-pagina no-imprimir">
        <div>
          <h1>Informe mensual</h1>
          <div className="sec chico">Para el dueño de la flota: cuánto cuesta cada km y qué hay que atender. Se guarda como PDF desde el botón.</div>
        </div>
        <div className="fila">
          <select value={mes} onChange={(x) => setMes(x.target.value)} style={{ maxWidth: 200 }}>
            {lista.map((m) => <option key={m} value={m}>{nombreMes(m)}</option>)}
          </select>
          {e.tiene('costo_por_hora') && <button className="primario" onClick={() => window.print()}>Descargar PDF</button>}
        </div>
      </div>
      <Bloqueado que="El informe mensual">
        <article className="informe">
          <header className="informe-cab">
            <div>
              <div className="sec chico">Informe de costos de la flota</div>
              <h1 style={{ margin: 0 }}>{e.empresa!.nombre}</h1>
              <div><b>{nombreMes(mes)}</b> · del {fecha(inf.desde)} al {fecha(inf.hasta)}</div>
            </div>
            <div className="sec chico" style={{ textAlign: 'right' }}>
              Flota SAREGO<br />Todo en US$<br />Emitido el {fecha(new Date().toISOString().slice(0, 10))}
            </div>
          </header>

          <section className="grid grid-4 informe-cifras">
            <div className="metrica"><div className="v">{inf.flota.porKm != null ? dineroUnidad(inf.flota.porKm) : '—'}</div><div className="e">Costo por km de la flota{variacion != null && <> · {variacion > 0 ? '▲' : '▼'} {numero(Math.abs(variacion) * 100, 0)} % vs. mes anterior</>}</div></div>
            <div className="metrica"><div className="v">{dinero(inf.flota.total)}</div><div className="e">Gasto del mes por uso</div></div>
            <div className="metrica"><div className="v">{numero(inf.flota.km)} km</div><div className="e">Recorridos por la flota</div></div>
            <div className="metrica"><div className="v">{dinero(inf.flota.perdidaPresion)}</div><div className="e">Perdido por presión fuera de la ideal</div></div>
          </section>

          {inf.alertas.length > 0 && (
            <section className="pila" style={{ gap: 6 }}>
              <h2>Lo que hay que atender</h2>
              <ul className="informe-alertas">
                {inf.alertas.map((a, i) => <li key={i} className={'tono-' + a.tono}>{a.texto}</li>)}
              </ul>
            </section>
          )}

          <section className="pila" style={{ gap: 6 }}>
            <h2>En qué se fue el dinero</h2>
            <table>
              <tbody>
                {(Object.keys(RUBROS) as RubroInforme[]).filter((k) => inf.flota.rubros[k] > 0).sort((p, q) => inf.flota.rubros[q] - inf.flota.rubros[p]).map((k) => (
                  <tr key={k}>
                    <td style={{ width: '38%' }}>{RUBROS[k]}</td>
                    <td><div className="barra-h" style={{ width: `${(inf.flota.rubros[k] / maxRubro) * 100}%` }} /></td>
                    <td className="num">{dinero(inf.flota.rubros[k])}</td>
                    <td className="num">{inf.flota.km ? dineroUnidad(inf.flota.rubros[k] / inf.flota.km) : '—'}/km</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!inf.completo && <span className="sec chico">Sin los costos fijos (chofer, seguro), la depreciación ni los indirectos: son de la versión completa. El costo real es mayor.</span>}
            {inf.flota.fortuito > 0 && <span className="sec chico">Aparte: {dinero(inf.flota.fortuito)} en gastos fortuitos, que no entran en el costo por km.</span>}
          </section>

          {conKm.length > 0 && <TablaActivos titulo="Costo de cada vehículo" filas={conKm} un="km" />}
          {conHoras.length > 0 && <TablaActivos titulo="Costo de cada equipo (por hora)" filas={conHoras} un="h" />}

          <section className="sec chico pila" style={{ gap: 4 }}>
            <b>Cómo se calcula</b>
            <span>
              <b>Gasto del mes por uso</b>: combustible, lubricantes y grasa, desgaste medido de neumáticos y sus reparaciones, mantenimiento por uso
              {inf.completo ? ', costos fijos, depreciación e indirectos de la empresa' : ''}, en US$. Los gastos fortuitos (choques, robos) van aparte.
              <b> Costo por km del mes</b> = gasto del mes ÷ km recorridos en el mes: sube los meses en que tocó cambiar lubricante o comprar.
              <b> Costo por km estructural</b>: neumáticos (costo ÷ vida proyectada) y lubricantes (cambio ÷ intervalo) repartidos en el tiempo; es la base
              para el precio del flete. <b>Completo</b>: cuánto de los datos necesarios está cargado.
            </span>
            <span>Facturas en Bs pasadas a US$ con la tasa BCV del día de la factura. Montos sin IVA (crédito fiscal), salvo que la empresa no lo recupere.</span>
          </section>
        </article>
      </Bloqueado>
    </div>
  )
}

function TablaActivos({ titulo, filas, un }: { titulo: string; filas: ReturnType<typeof informeMensual>['filas']; un: string }) {
  return (
    <section className="pila" style={{ gap: 6 }}>
      <h2>{titulo}</h2>
      <div className="tabla-wrap">
        <table className="informe-tabla">
          <thead>
            <tr>
              <th>Activo</th><th className="num">{un === 'km' ? 'Km' : 'Horas'} del mes</th><th className="num">Gasto del mes</th>
              <th className="num">Por {un} del mes</th><th className="num">Por {un} estructural</th>{un === 'km' && <th className="num">Por km cargado</th>}<th className="num">Completo</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.activo.id}>
                <td><b>{f.activo.codigo}</b><div className="sec chico">{[f.activo.marca, f.activo.modelo, f.activo.placa].filter(Boolean).join(' · ')}</div></td>
                <td className="num">{f.uso != null ? numero(f.uso) : <span className="sec">sin lecturas</span>}</td>
                <td className="num">{dinero(f.total)}{f.fortuito > 0 && <div className="sec chico">+ {dinero(f.fortuito)} fortuito</div>}</td>
                <td className="num"><b>{f.porUnidad != null ? dineroUnidad(f.porUnidad) : '—'}</b></td>
                <td className="num">{f.estructural != null ? dineroUnidad(f.estructural) : '—'}</td>
                {un === 'km' && <td className="num">{f.cargado != null ? dineroUnidad(f.cargado) : '—'}</td>}
                <td className="num">{f.completitud} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
