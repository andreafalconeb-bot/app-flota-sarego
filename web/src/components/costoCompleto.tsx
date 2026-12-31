// Costo por km completo (versión paga, 0144): todo en dólares, costos
// fijos y depreciación de cada activo, indirectos de la empresa y la
// calculadora de flete. La versión gratis lo ve, pero no lo puede usar.
import { useMemo, useState, type ReactNode } from 'react'
import { useEmpresa } from '../lib/empresa'
import { dinero, fecha, hoyISO, numero } from '../lib/formato'
import { type Funcion, CONCEPTOS_FIJOS, aDolares, calcularFlete, costoKmActivo, fijosDelActivo, tasaConocida, vigente } from '../lib/calculos'
import type { Activo, CostoFijo, EnBolivares } from '../lib/tipos'
import { AyudaCalculo, Campo, ErrorMsg, Modal, Pill, ResultadoCalculo, Selector, SoloPago, Vacio, mensajeError, num } from './ui'

// ------------------------------------------------------------
// Monto en dólares (con conversión desde Bs a la tasa BCV)
// ------------------------------------------------------------
export interface MontoEnDolares extends EnBolivares {
  usd: number | null
}

/**
 * Campo de monto: siempre en US$. Si la factura vino en Bs, se anota el
 * monto en Bs y la tasa BCV del día de la factura, y se guarda el US$ que
 * resulta (y el Bs y la tasa, para auditar).
 */
export function CampoMonto({ etiqueta, fechaFactura, valor, onCambio }: {
  etiqueta: string
  fechaFactura: string
  valor: MontoEnDolares
  onCambio: (v: MontoEnDolares) => void
}) {
  const { datos } = useEmpresa()
  const [enBs, setEnBs] = useState(valor.monto_bs != null)
  const [usd, setUsd] = useState(valor.usd != null && valor.monto_bs == null ? String(valor.usd) : '')
  const [bs, setBs] = useState(valor.monto_bs != null ? String(valor.monto_bs) : '')
  const conocida = tasaConocida(datos, fechaFactura.slice(0, 10))
  const [tasa, setTasa] = useState(valor.tasa_bcv != null ? String(valor.tasa_bcv) : conocida?.fecha === fechaFactura.slice(0, 10) ? String(conocida.tasa) : '')
  const [verNormas, setVerNormas] = useState(false)
  const enviar = (modo: boolean, u: string, b: string, t: string) => {
    if (!modo) onCambio({ usd: num(u), monto_bs: null, tasa_bcv: null })
    else {
      const nb = num(b)
      const nt = num(t)
      onCambio({ usd: nb != null && nt != null ? aDolares(nb, nt) : null, monto_bs: nb, tasa_bcv: nt })
    }
  }
  return (
    <div className="pila campo-monto" style={{ gap: 4 }}>
      <div className="fila-entre">
        <span className="chico">{etiqueta} <AyudaCalculo /></span>
        <span className="fila chico" role="group" aria-label="Moneda de la factura">
          <button type="button" className={'chico' + (!enBs ? ' primario' : '')} onClick={() => { setEnBs(false); enviar(false, usd, bs, tasa) }}>US$</button>
          <button type="button" className={'chico' + (enBs ? ' primario' : '')} onClick={() => { setEnBs(true); enviar(true, usd, bs, tasa) }}>Factura en Bs</button>
        </span>
      </div>
      {!enBs ? (
        <>
          <input inputMode="decimal" aria-label={`${etiqueta} en US$`} placeholder="US$ (admite operaciones: 350/1,16*2)" value={usd} onChange={(e) => { setUsd(e.target.value); enviar(false, e.target.value, bs, tasa) }} />
          <ResultadoCalculo texto={usd} prefijo="US$ " />
        </>
      ) : (
        <>
          <div className="fila" style={{ flexWrap: 'nowrap' }}>
            <span className="pila" style={{ gap: 2, flex: 1 }}>
              <input inputMode="decimal" aria-label="Monto en Bs" placeholder="Monto en Bs" value={bs} onChange={(e) => { setBs(e.target.value); enviar(true, usd, e.target.value, tasa) }} />
              <ResultadoCalculo texto={bs} prefijo="Bs " />
            </span>
            <input inputMode="decimal" aria-label="Tasa BCV del día de la factura" placeholder="Tasa BCV del día de la factura" value={tasa} onChange={(e) => { setTasa(e.target.value); enviar(true, usd, bs, e.target.value) }} />
          </div>
          <span className="chico sec">
            {num(bs) != null && num(tasa) != null ? <>= <b>{dinero(aDolares(num(bs)!, num(tasa)!))}</b> · </> : null}
            Tasa oficial BCV del {fecha(fechaFactura.slice(0, 10))} (día de la factura).
            {conocida && !tasa && <> Última anotada: {numero(conocida.tasa, 4)} ({fecha(conocida.fecha)}) <button type="button" className="chico" onClick={() => { setTasa(String(conocida.tasa)); enviar(true, usd, bs, String(conocida.tasa)) }}>usar</button></>}
            {' '}<button type="button" className="enlace chico" onClick={() => setVerNormas(true)}>Normas</button>
          </span>
        </>
      )}
      {verNormas && <NormasBs onCerrar={() => setVerNormas(false)} />}
    </div>
  )
}

/** Normas para llevar los gastos en Bs a dólares (para los analistas). */
export function NormasBs({ onCerrar }: { onCerrar: () => void }) {
  return (
    <Modal abierto titulo="Normas: gastos en Bs a dólares" onCerrar={onCerrar}>
      <div className="pila chico" style={{ gap: 8 }}>
        <p style={{ margin: 0 }}><b>En Cuídalo IA todo costo va en dólares.</b> Los bolívares solo sirven para convertir: nunca se suman ni se comparan Bs de fechas distintas.</p>
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
          <li><b>Factura en Bs:</b> se divide entre la <b>tasa oficial del BCV del día de emisión de la factura</b>. No la del día en que se pagó ni otra tasa.</li>
          <li><b>Factura en divisas:</b> se anota el monto en US$ tal cual.</li>
          <li><b>Pago mixto</b> (parte en US$ y parte en Bs): se registra la factura completa por su total; la parte en Bs se convierte con la tasa del día de la factura.</li>
          <li><b>Gasto sin factura</b> (propina, viático, peaje en efectivo): la tasa BCV del día en que se pagó, con una nota de qué fue.</li>
          <li><b>IVA: es crédito fiscal.</b> Se anota el monto <b>sin IVA</b>: el IVA se recupera y no es costo. Si la empresa no lo recupera, el dueño le indica a su equipo que lo sume al costo de los gastos, y entonces va con IVA.</li>
          <li><b>IGTF y comisiones bancarias</b> que se pagaron por el gasto: sí son costo; se suman al monto.</li>
          <li><b>Sueldos, seguros y demás fijos en Bs:</b> se convierten con la tasa del día en que se causan (nómina: el día del pago de la quincena o del mes) y se actualizan cuando cambian. No se deja un monto en US$ viejo si el sueldo en Bs subió.</li>
          <li><b>Valor de reposición del vehículo:</b> lo que costaría hoy uno equivalente, en US$, no lo que se pagó cuando se compró.</li>
          <li>La app guarda el monto en Bs y la tasa usada, para que se pueda revisar después.</li>
        </ol>
        <p className="sec" style={{ margin: 0 }}>Si tienes dudas con el tratamiento fiscal (IVA, retenciones), confírmalo con tu contador: estas normas son para calcular costos, no para la declaración.</p>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------
// Versión gratis: lo ve, pero no lo puede usar
// ------------------------------------------------------------
export function Bloqueado({ que, children, funcion = 'costo_completo' }: { que: string; children: ReactNode; funcion?: Funcion }) {
  const { tiene } = useEmpresa()
  if (tiene(funcion)) return <>{children}</>
  return (
    <div className="pila" style={{ gap: 8 }}>
      <SoloPago que={que} />
      <div className="bloqueado" aria-hidden="true" inert>{children}</div>
    </div>
  )
}

// ------------------------------------------------------------
// Costos fijos y depreciación de un activo
// ------------------------------------------------------------
export function TarjetaCostosFijos({ activo }: { activo: Activo }) {
  const e = useEmpresa()
  const hoy = hoyISO()
  const fijos = e.datos.costosFijos.filter((c) => c.activo_id === activo.id).sort((a, b) => Number(vigente(b, hoy)) - Number(vigente(a, hoy)) || b.desde.localeCompare(a.desde))
  const [nuevo, setNuevo] = useState(false)
  const [rep, setRep] = useState(activo.valor_reposicion_usd != null ? String(activo.valor_reposicion_usd) : '')
  const [res, setRes] = useState(activo.valor_residual_usd != null ? String(activo.valor_residual_usd) : '')
  const [vida, setVida] = useState(activo.vida_util_anios != null ? String(activo.vida_util_anios) : '')
  const [vacio, setVacio] = useState(activo.pct_retorno_vacio != null ? String(activo.pct_retorno_vacio) : '')
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  const puede = e.puedeEscribir && e.tiene('costo_completo')
  const dep = fijosDelActivo({ ...activo, valor_reposicion_usd: num(rep), valor_residual_usd: num(res), vida_util_anios: num(vida) }, e.datos, hoy).depreciacion

  const guardarDatos = async () => {
    setError(null)
    setOk(false)
    // Un campo escrito que no es un número no se descarta en silencio
    const malos = ([['Valor de reposición', rep], ['Valor residual', res], ['Vida útil', vida], ['Retorno vacío', vacio]] as const).filter(([, t]) => t.trim() && num(t) == null)
    if (malos.length) return setError(`No entiendo el número en: ${malos.map(([n]) => n).join(', ')}.`)
    const v = num(vacio)
    if (v != null && (v < 0 || v >= 100)) return setError('El retorno vacío va de 0 a 99 %.')
    if (num(res) != null && num(rep) != null && num(res)! > num(rep)!) return setError('El valor residual no puede ser mayor que el de reposición.')
    try {
      await e.guardar('activos', { ...activo, valor_reposicion_usd: num(rep), valor_residual_usd: num(res), vida_util_anios: num(vida), pct_retorno_vacio: v })
      setOk(true)
    } catch (x) {
      setError(mensajeError(x))
    }
  }

  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <div>
          <h2>Costos fijos de {activo.codigo}</h2>
          <span className="sec chico">Lo que cuesta aunque esté parado. Se carga una vez al mes y la app lo reparte entre los km que trabaja.</span>
        </div>
        {puede && <button className="primario" onClick={() => setNuevo(true)}>+ Costo fijo</button>}
      </div>
      <Bloqueado que="Los costos fijos, la depreciación y el retorno vacío">
        <div className="grid grid-4">
          <Campo etiqueta="Valor de reposición (US$)" calc><input inputMode="decimal" value={rep} disabled={!puede} onChange={(x) => setRep(x.target.value)} placeholder="Lo que costaría hoy" /></Campo>
          <Campo etiqueta="Valor residual (US$)" calc><input inputMode="decimal" value={res} disabled={!puede} onChange={(x) => setRes(x.target.value)} placeholder="Al final de su vida útil" /></Campo>
          <Campo etiqueta="Vida útil (años)"><input inputMode="decimal" value={vida} disabled={!puede} onChange={(x) => setVida(x.target.value)} /></Campo>
          <Campo etiqueta="Retorno vacío (% de los km)"><input inputMode="decimal" value={vacio} disabled={!puede} onChange={(x) => setVacio(x.target.value)} placeholder="Ej.: 40" /></Campo>
        </div>
        <div className="fila-entre">
          <span className="sec chico">{dep ? <>Depreciación: {dep.base}.</> : 'La depreciación es el costo que más se olvida: el vehículo se está gastando su propio reemplazo.'}</span>
          {puede && <button onClick={() => void guardarDatos()}>Guardar</button>}
        </div>
        {ok && <span className="chico" role="status">Guardado.</span>}
        <ErrorMsg error={error} />
        {fijos.length === 0 ? (
          <Vacio>Sin costos fijos. Empieza por el operador (sueldo, prestaciones, viáticos) y el seguro.</Vacio>
        ) : (
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Concepto</th><th className="num">Al mes</th><th>Vigente</th><th /></tr></thead>
              <tbody>
                {fijos.map((c) => (
                  <FilaFijo key={c.id} c={c} puede={puede} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloqueado>
      {nuevo && <FormCostoFijo activoId={activo.id} onCerrar={() => setNuevo(false)} />}
    </section>
  )
}

function FilaFijo({ c, puede }: { c: CostoFijo; puede: boolean }) {
  const e = useEmpresa()
  const activo = vigente(c, hoyISO())
  const [editar, setEditar] = useState(false)
  return (
    <>
    <tr style={activo ? undefined : { opacity: 0.55 }}>
      <td>{CONCEPTOS_FIJOS[c.concepto]}{c.descripcion && <div className="sec chico">{c.descripcion}</div>}</td>
      <td className="num">{dinero(c.monto_mensual)}{c.monto_bs != null && <div className="sec chico">Bs {numero(c.monto_bs, 2)} ÷ {numero(c.tasa_bcv, 4)}</div>}</td>
      <td className="chico">desde {fecha(c.desde)}{c.hasta ? ` hasta ${fecha(c.hasta)}` : ''}</td>
      <td>
        {puede && (
          <div className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
            <button className="chico" onClick={() => setEditar(true)}>Editar</button>
            {activo && (
              <button className="chico" onClick={() => confirm('¿Ya no se paga desde hoy? Queda en el historial.') && void e.guardar('costosFijos', { ...c, hasta: hoyISO() })}>
                Terminar
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
    {editar && <FormCostoFijo activoId={c.activo_id} existente={c} onCerrar={() => setEditar(false)} />}
    </>
  )
}

/**
 * Alta o edición de un costo fijo mensual (de un activo, o indirecto de
 * la empresa si activoId es null). Editar cambia el registro tal cual
 * (Andrea, 2/dic/2026); si el monto cambió desde una fecha, conviene
 * "Terminar" el viejo y crear uno nuevo para no alterar los meses pasados.
 */
export function FormCostoFijo({ activoId, existente, onCerrar }: { activoId: string | null; existente?: CostoFijo; onCerrar: () => void }) {
  const e = useEmpresa()
  const indirecto = activoId == null
  const [concepto, setConcepto] = useState<string>(existente?.concepto ?? (indirecto ? 'oficina' : 'chofer'))
  const [descripcion, setDescripcion] = useState(existente?.descripcion ?? '')
  const [desde, setDesde] = useState(existente?.desde ?? hoyISO())
  const [hasta, setHasta] = useState(existente?.hasta ?? '')
  const [monto, setMonto] = useState<MontoEnDolares>(existente ? { usd: existente.monto_mensual, monto_bs: existente.monto_bs ?? null, tasa_bcv: existente.tasa_bcv ?? null } : { usd: null })
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const opciones = Object.fromEntries(
    Object.entries(CONCEPTOS_FIJOS).filter(([k]) => (indirecto ? ['administracion', 'oficina', 'otro'].includes(k) : !['administracion', 'oficina'].includes(k))),
  )
  const guardar = async () => {
    if (monto.usd == null) return setError(monto.monto_bs != null ? 'Anota la tasa BCV.' : 'Falta el monto mensual.')
    if (hasta && hasta < desde) return setError('"Hasta" no puede ser antes de "Desde".')
    setEnviando(true)
    try {
      await e.guardar('costosFijos', { ...(existente ?? {}), activo_id: activoId, concepto, descripcion: descripcion.trim() || null, monto_mensual: monto.usd, monto_bs: monto.monto_bs ?? null, tasa_bcv: monto.tasa_bcv ?? null, desde, hasta: hasta || null })
      onCerrar()
    } catch (x) {
      setError(mensajeError(x))
    } finally {
      setEnviando(false)
    }
  }
  return (
    <Modal
      abierto
      titulo={`${existente ? 'Editar' : 'Nuevo'} ${indirecto ? 'costo indirecto de la empresa' : 'costo fijo del activo'}`}
      onCerrar={onCerrar}
      pie={<><button onClick={onCerrar}>Cancelar</button><button className="primario" disabled={enviando} onClick={() => void guardar()}>Guardar</button></>}
    >
      <div className="grid grid-2">
        <Campo etiqueta="Concepto"><Selector valor={concepto} onCambio={setConcepto} opciones={opciones} /></Campo>
        <Campo etiqueta="Desde"><input type="date" value={desde} onChange={(x) => setDesde(x.target.value)} /></Campo>
        {existente && <Campo etiqueta="Hasta (vacío = vigente)"><input type="date" value={hasta} onChange={(x) => setHasta(x.target.value)} /></Campo>}
      </div>
      <Campo etiqueta="Detalle (opcional)"><input value={descripcion} onChange={(x) => setDescripcion(x.target.value)} placeholder={concepto === 'chofer' ? 'Ej.: sueldo + prestaciones + viáticos' : ''} /></Campo>
      <CampoMonto etiqueta="Monto al mes" fechaFactura={desde} valor={monto} onCambio={setMonto} />
      {concepto === 'chofer' && <span className="chico sec">Suma todo lo que cuesta el operador al mes: sueldo, bonos, prestaciones, vacaciones, utilidades, cesta ticket y viáticos fijos.</span>}
      {concepto === 'financiamiento' && <span className="chico sec">La cuota del crédito o, si el vehículo está pagado, lo que rendiría ese dinero (costo del capital).</span>}
      {existente && <span className="chico sec">Editar cambia este registro en todos los meses donde aplica. Si el monto cambió desde una fecha (p. ej. aumento de sueldo), mejor "Terminar" el anterior y crear uno nuevo: así los meses pasados conservan su costo.</span>}
      <ErrorMsg error={error} />
    </Modal>
  )
}

/** Costos indirectos de la empresa: se reparten entre los activos según lo que trabaja cada uno. */
export function TarjetaIndirectos() {
  const e = useEmpresa()
  const [nuevo, setNuevo] = useState(false)
  const hoy = hoyISO()
  const lista = e.datos.costosFijos.filter((c) => c.activo_id == null).sort((a, b) => Number(vigente(b, hoy)) - Number(vigente(a, hoy)))
  const total = lista.filter((c) => vigente(c, hoy)).reduce((t, c) => t + c.monto_mensual, 0)
  const puede = e.puedeEscribir && e.tiene('costo_completo')
  return (
    <section className="tarjeta pila">
      <div className="fila-entre">
        <div>
          <h2>Costos indirectos de la empresa</h2>
          <span className="sec chico">Oficina, administración, contador, despachador… Se reparten entre los activos según los km u horas que trabaja cada uno.</span>
        </div>
        {puede && <button className="primario" onClick={() => setNuevo(true)}>+ Indirecto</button>}
      </div>
      <Bloqueado que="Los costos indirectos">
        {lista.length === 0 ? (
          <Vacio>Sin costos indirectos. Son los que más se escapan del precio del flete.</Vacio>
        ) : (
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Concepto</th><th className="num">Al mes</th><th>Vigente</th><th /></tr></thead>
              <tbody>{lista.map((c) => <FilaFijo key={c.id} c={c} puede={puede} />)}</tbody>
            </table>
          </div>
        )}
        {total > 0 && <span className="chico">Total vigente: <b>{dinero(total)} al mes</b>.</span>}
      </Bloqueado>
      {nuevo && <FormCostoFijo activoId={null} onCerrar={() => setNuevo(false)} />}
    </section>
  )
}

// ------------------------------------------------------------
// Calculadora de flete
// ------------------------------------------------------------
export function CalculadoraFlete() {
  const e = useEmpresa()
  const activos = e.datos.activos.filter((a) => a.activo && a.medidor !== 'horas')
  const [activoId, setActivoId] = useState(activos[0]?.id ?? '')
  const [f, setF] = useState({ kmIda: '', regreso: 'vacio', kmRegreso: '', peajes: '', viaticos: '', diasEspera: '', margen: '20' })
  const activo = activos.find((a) => a.id === activoId)
  const costo = useMemo(() => (activo ? costoKmActivo(activo, e.datos, undefined, { completo: true }) : null), [activo, e.datos])
  const fijosMes = useMemo(() => {
    if (!activo) return 0
    const x = fijosDelActivo(activo, e.datos, hoyISO())
    return x.fijos.reduce((t, c) => t + c.mensual, 0) + (x.depreciacion?.mensual ?? 0) + (x.indirecto?.mensual ?? 0)
  }, [activo, e.datos])
  const kmIda = num(f.kmIda) ?? 0
  const kmVacio = f.regreso === 'vacio' ? (num(f.kmRegreso) ?? kmIda) : 0
  const r = costo && costo.porUnidad > 0 && kmIda > 0
    ? calcularFlete(costo.porUnidad, fijosMes, { kmIda, kmVacio, peajes: num(f.peajes) ?? 0, viaticos: num(f.viaticos) ?? 0, diasEspera: num(f.diasEspera) ?? 0, margen: (num(f.margen) ?? 0) / 100 })
    : null
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v })
  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="titulo-pagina">
        <div>
          <h1>Calculadora de flete</h1>
          <div className="sec chico">El precio mínimo para no perder plata y el sugerido con tu margen, con el costo por km real del camión.</div>
        </div>
      </div>
      <Bloqueado que="La calculadora de flete">
        <div className="grid grid-2">
          <section className="tarjeta pila">
            <Campo etiqueta="Camión"><Selector valor={activoId} onCambio={setActivoId} opciones={Object.fromEntries(activos.map((a) => [a.id, a.codigo]))} /></Campo>
            <div className="grid grid-2">
              <Campo etiqueta="Km de ida (cargado)"><input inputMode="decimal" value={f.kmIda} onChange={(x) => set('kmIda', x.target.value)} /></Campo>
              <Campo etiqueta="Regreso"><Selector valor={f.regreso} onCambio={(v) => set('regreso', v)} opciones={{ vacio: 'Vacío', cargado: 'Cargado (otro flete)' }} /></Campo>
              {f.regreso === 'vacio' && <Campo etiqueta="Km de regreso vacío"><input inputMode="decimal" value={f.kmRegreso} placeholder={f.kmIda || 'igual a la ida'} onChange={(x) => set('kmRegreso', x.target.value)} /></Campo>}
              <Campo etiqueta="Peajes (US$)" calc><input inputMode="decimal" value={f.peajes} onChange={(x) => set('peajes', x.target.value)} /></Campo>
              <Campo etiqueta="Viáticos del viaje (US$)" calc><input inputMode="decimal" value={f.viaticos} onChange={(x) => set('viaticos', x.target.value)} /></Campo>
              <Campo etiqueta="Días de espera (carga, descarga)"><input inputMode="decimal" value={f.diasEspera} onChange={(x) => set('diasEspera', x.target.value)} /></Campo>
              <Campo etiqueta="Margen (%)"><input inputMode="decimal" value={f.margen} onChange={(x) => set('margen', x.target.value)} /></Campo>
            </div>
          </section>
          <section className="tarjeta pila">
            {!costo || costo.porUnidad <= 0 ? (
              <Vacio>Este camión todavía no tiene costo por km. Carga sus lecturas, combustible, lubricantes, neumáticos y costos fijos.</Vacio>
            ) : !r ? (
              <Vacio>Anota los km de ida.</Vacio>
            ) : (
              <>
                <div className="costo-km-total"><b>{dinero(r.precio)}</b><span>precio sugerido</span></div>
                <span className="chico">Mínimo para no perder: <b>{dinero(r.costo)}</b> · {r.porKmCargado != null && <>{dinero(r.porKmCargado)} por km cargado</>}</span>
                <table>
                  <tbody>
                    <tr><td>Rodar {numero(kmIda + kmVacio)} km ({numero(kmIda)} cargado{kmVacio ? ` + ${numero(kmVacio)} vacío` : ''}) a {dinero(costo.porUnidad)} el km</td><td className="num">{dinero(r.rodar)}</td></tr>
                    {(num(f.peajes) ?? 0) > 0 && <tr><td>Peajes</td><td className="num">{dinero(num(f.peajes))}</td></tr>}
                    {(num(f.viaticos) ?? 0) > 0 && <tr><td>Viáticos</td><td className="num">{dinero(num(f.viaticos))}</td></tr>}
                    {r.espera > 0 && <tr><td>Fijos de {f.diasEspera} {num(f.diasEspera) === 1 ? 'día' : 'días'} de espera ({dinero(fijosMes)} al mes)</td><td className="num">{dinero(r.espera)}</td></tr>}
                    <tr style={{ background: 'var(--superficie-2)' }}><td><b>Costo del viaje</b></td><td className="num"><b>{dinero(r.costo)}</b></td></tr>
                    <tr><td>Margen {f.margen} %</td><td className="num">{dinero(r.precio - r.costo)}</td></tr>
                  </tbody>
                </table>
                {costo.faltan.length > 0 && (
                  <div className="aviso alerta chico">
                    El costo por km de este camión no está completo ({costo.faltan.length} datos faltan: {costo.faltan.slice(0, 3).map((x) => x.detalle).join(', ')}{costo.faltan.length > 3 ? '…' : ''}). El precio real es mayor.
                  </div>
                )}
                {kmVacio > 0 && <span className="chico sec">El regreso vacío se cobra en este flete: si consigues carga de regreso, ese flete paga esos km y este puede bajar.</span>}
              </>
            )}
          </section>
        </div>
      </Bloqueado>
      {activos.length === 0 && <Pill>Agrega un activo con odómetro para usar la calculadora.</Pill>}
    </div>
  )
}

