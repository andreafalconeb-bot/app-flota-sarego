// Hoja de servicio impresa, una por activo (Andrea, 2/ene/2027). A4 en blanco y
// negro: aguanta fotocopias. Cada número va en casillas y cada opción se encierra
// o se marca, para que después la lea la IA; el QR dice de qué activo es.
import { useEffect, useMemo, useState } from 'react'
import type { Empresa } from '../lib/tipos'
import { PLANTILLAS } from '../lib/ejes'
import { COMPONENTES, TIPOS, TIPOS_FILTRO, esGrasa, etiqueta } from '../lib/catalogos'
import { fecha, numero } from '../lib/formato'
import { codigoHoja, contenidoQR, type DatosHoja } from '../lib/hojaServicio'
import './hojaServicio.css'

function Cajas({ n, coma }: { n: number; coma?: number }) {
  return (
    <span className="hs-cajas">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="hs-c">{coma === i && <b>,</b>}<i /></span>
      ))}
    </span>
  )
}
const Chk = ({ t }: { t: string }) => <span className="hs-chk"><i />{t}</span>

// El generador de QR se carga solo al abrir las hojas (no pesa en el resto de la app)
type Escritor = { encode: (t: string, f: number, w: number, h: number, o: Map<number, unknown>) => { getWidth(): number; getHeight(): number; get(x: number, y: number): boolean } }
let qrLib: Promise<{ w: Escritor; formato: number; margen: number }> | null = null
export function cargarQR() {
  qrLib ??= import('@zxing/library').then((m) => ({ w: new m.QRCodeWriter() as unknown as Escritor, formato: m.BarcodeFormat.QR_CODE, margen: m.EncodeHintType.MARGIN }))
  return qrLib
}

function Qr({ texto }: { texto: string }) {
  const [lib, setLib] = useState<Awaited<ReturnType<typeof cargarQR>> | null>(null)
  useEffect(() => { void cargarQR().then(setLib) }, [])
  const svg = useMemo(() => {
    if (!lib) return null
    const m = lib.w.encode(texto, lib.formato, 0, 0, new Map([[lib.margen, 0]]))
    let p = ''
    for (let y = 0; y < m.getHeight(); y++) for (let x = 0; x < m.getWidth(); x++) if (m.get(x, y)) p += `M${x} ${y}h1v1h-1z`
    return { w: m.getWidth(), h: m.getHeight(), p }
  }, [texto, lib])
  if (!svg) return null
  return <svg viewBox={`0 0 ${svg.w} ${svg.h}`} shapeRendering="crispEdges"><path d={svg.p} /></svg>
}

function Diagrama({ h }: { h: DatosHoja }) {
  const p = PLANTILLAS[h.activo.configuracion ?? '']
  if (!p?.ejes.length) return null
  const num = new Map(h.posiciones.map((x) => [x.pos, x.neumatico?.numero]))
  const gap = 70, y0 = 46, H = y0 + p.ejes.length * gap + (p.repuesto ? 56 : 10)
  return (
    <svg className="hs-diagrama" viewBox={`0 0 196 ${H}`}>
      <rect x="62" y="8" width="66" height="30" rx="8" className="hs-cab" />
      <text x="95" y="28" className="hs-t-cab">FRENTE</text>
      <rect x="78" y="38" width="34" height={p.ejes.length * gap - 30} className="hs-chasis" />
      {p.ejes.map((e, i) => {
        const y = y0 + i * gap + 14
        const xs = e.posiciones.length === 2 ? [30, 138] : [8, 40, 128, 160]
        return (
          <g key={i}>
            <line x1="24" x2="166" y1={y + 14} y2={y + 14} className="hs-eje" />
            <text x="194" y={y + 4} className="hs-t-eje">Eje {i + 1}</text>
            {e.posiciones.map((pos, j) => (
              <g key={pos}>
                <rect x={xs[j]} y={y} width="22" height="28" rx="4" className="hs-llanta" />
                <text x={xs[j] + 11} y={y + 18} className="hs-t-pos">{pos}</text>
                {num.get(pos) && <text x={xs[j] + 11} y={y + 40} className="hs-t-num">N.º {num.get(pos)}</text>}
              </g>
            ))}
          </g>
        )
      })}
      {p.repuesto && (() => {
        const y = y0 + p.ejes.length * gap
        return (
          <g>
            <circle cx="95" cy={y + 18} r="14" className="hs-llanta" />
            <text x="95" y={y + 22} className="hs-t-pos">R</text>
            {num.get('R') && <text x="95" y={y + 44} className="hs-t-num">N.º {num.get('R')}</text>}
          </g>
        )
      })()}
    </svg>
  )
}

const dec = (v: number | null | undefined) => (v == null ? '—' : String(Math.round(v * 10) / 10).replace('.', ','))
const sinMarca = (s: string | null) => (s ?? '—').replace(/^[^·]*·\s*/, '')

/** Una hoja (1 o 2 páginas A4) para un activo. `numero` null = se imprimió sin internet. */
export function HojaServicio({ h, empresa, numero: nHoja, impresa, vista }: { h: DatosHoja; empresa: Empresa; numero: number | null; impresa: string; vista?: boolean }) {
  const a = h.activo
  const cod = codigoHoja(nHoja)
  const conCauchos = h.posiciones.length > 0
  const tot = conCauchos ? 2 : 1
  const horas = h.unidad === 'h'

  const Cab = ({ pag }: { pag: number }) => (
    <header className="hs-cabecera">
      <div className="hs-logo">{empresa.logo ? <img src={empresa.logo} alt="" /> : <b>{empresa.nombre}</b>}</div>
      <div className="hs-empresa">
        <b>{empresa.nombre}</b>
        <span>{[empresa.rif && `RIF ${empresa.rif}`, empresa.direccion, empresa.telefono].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="hs-titulo">
        <span>HOJA DE SERVICIO</span>
        <b>{cod || (vista ? 'HS-······' : 'N.º ________')}</b>
        <small>Página {pag} de {tot}</small>
      </div>
      <div className="hs-qr"><Qr texto={contenidoQR(nHoja, a.id)} /></div>
    </header>
  )
  const Pie = ({ pag }: { pag: number }) => (
    <>
      <footer className="hs-pie">
        <span>{cod || 'Sin número'} · {a.codigo} · impresa {fecha(impresa)}</span>
        <span>Página {pag} de {tot}</span>
        <span>Cuídalo IA</span>
      </footer>
      <i className="hs-fid f1" /><i className="hs-fid f2" /><i className="hs-fid f3" /><i className="hs-fid f4" />
    </>
  )
  const centro = h.sitio ? `${h.sitio.nombre}${h.sitio.centro_costo ? ` · ${h.sitio.centro_costo}` : ''}` : '____________________'

  const DatosActivo = () => (
    <>
      <section className="hs-bloque hs-trabajo">
        <div><label>Centro de costo</label><b>{centro}</b></div>
        <div><label>Fecha</label><Cajas n={2} /><b className="hs-sep">/</b><Cajas n={2} /><b className="hs-sep">/</b><Cajas n={4} /></div>
        <div><label>Hora inicio</label><Cajas n={2} /><b className="hs-sep">:</b><Cajas n={2} /></div>
        <div><label>Hora fin</label><Cajas n={2} /><b className="hs-sep">:</b><Cajas n={2} /></div>
      </section>
      <section className="hs-bloque hs-activo">
        <div className="hs-cod"><label>Activo</label><b>{a.codigo}</b><span>{etiqueta(TIPOS, a.tipo)}</span></div>
        <dl>
          <div><dt>Marca y modelo</dt><dd>{[a.marca, a.modelo, a.anio].filter(Boolean).join(' ') || '—'}</dd></div>
          <div><dt>Placa</dt><dd>{a.placa || '—'}</dd></div>
          <div><dt>Serial / VIN</dt><dd>{a.serial || '____________'}</dd></div>
          <div><dt>Configuración</dt><dd>{h.configuracion ?? '—'}</dd></div>
          {h.medidas && <div className="hs-ancho"><dt>Medidas por eje</dt><dd>{h.medidas}</dd></div>}
        </dl>
        <div className="hs-lectura">
          <label>{horas ? 'Horómetro' : 'Odómetro'} al llegar <em>obligatorio</em></label>
          {horas ? <Cajas n={6} coma={5} /> : <Cajas n={7} />} <b>{h.unidad}</b>
          <small>Última registrada: {numero(h.lectura)} {h.unidad}{a.lectura_at ? ` · ${fecha(a.lectura_at)}` : ''}</small>
          {a.medidor === 'km_horas' && <div className="hs-lectura2"><label>Horómetro</label><Cajas n={6} coma={5} /> <b>h</b><small>Última: {numero(a.horas_actual)} h</small></div>}
        </div>
      </section>
    </>
  )

  const secLub = conCauchos ? 3 : 1
  return (
    <>
      {conCauchos && (
        <section className="hs-pagina">
          <Cab pag={1} />
          <DatosActivo />
          <h2><span>1</span>Neumáticos: presión, profundidad y válvula</h2>
          <div className="hs-cauchos">
            <Diagrama h={h} />
            <table className="hs-tabla hs-neus">
              <colgroup><col style={{ width: '9mm' }} /><col style={{ width: '31mm' }} /><col style={{ width: '10mm' }} /><col style={{ width: '15mm' }} /><col style={{ width: '15mm' }} /><col style={{ width: '38mm' }} /><col style={{ width: '17mm' }} /><col style={{ width: '10mm' }} /></colgroup>
              <thead><tr><th>Pos.</th><th>Neumático<br /><small>y profundidad anterior</small></th><th>Ideal<br />psi</th><th>Encontr.<br />psi</th><th>Dejada<br />psi</th><th>Profundidad mm<br /><small>Exterior · Centro · Interior</small></th><th>Válvula<br /><small>encierra</small></th><th>Obs.</th></tr></thead>
              <tbody>
                {h.posiciones.map((p) => (
                  <tr key={p.pos}>
                    <td className="hs-pos">{p.pos}</td>
                    <td className="hs-neu">
                      {p.neumatico ? (
                        <>
                          <b>N.º {p.neumatico.numero ?? '—'}</b>{p.neumatico.marca_fuego ? ` · ${p.neumatico.marca_fuego}` : ''}
                          {p.anterior != null && <em>ant. {dec(p.anterior)}</em>}
                          <small>{[p.neumatico.marca, p.neumatico.medida].filter(Boolean).join(' · ')}</small>
                        </>
                      ) : <small>vacía · anota el N.º si montas</small>}
                    </td>
                    <td className="hs-pre">{p.ideal ?? '—'}</td>
                    <td><Cajas n={3} /></td>
                    <td><Cajas n={3} /></td>
                    <td className="hs-prof"><Cajas n={3} coma={2} /><Cajas n={3} coma={2} /><Cajas n={3} coma={2} /></td>
                    <td className="hs-letras"><span>OK</span><span>T</span><span>D</span><span>E</span></td>
                    <td><Cajas n={2} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hs-leyenda"><b>Válvula (encierra una):</b> OK bien · T le faltaba la tapa · D dañada, se cambió · E extensión floja. <b>Obs.:</b> CO corte · IM impacto · DI desgaste irregular · BU bulto · CL clavo · RE reparado · RI rin golpeado. Profundidad con medidor, en la ranura principal.</p>

          <h2><span>2</span>Movimientos: rotación, montaje y desmontaje</h2>
          <table className="hs-tabla hs-movs">
            <thead><tr><th>Movimiento<br /><small>encierra</small></th><th>Neumático N.º</th><th>De pos.</th><th>A pos.</th><th>Prof. mm</th><th>Motivo</th><th>Si sale, va a<br /><small>encierra</small></th></tr></thead>
            <tbody>
              {[1, 2, 3].map((i) => (
                <tr key={i}>
                  <td className="hs-letras"><span>ROTAR</span><span>MONTAR</span><span>DESMONTAR</span></td>
                  <td><Cajas n={5} /></td><td><Cajas n={3} /></td><td><Cajas n={3} /></td><td><Cajas n={3} coma={2} /></td><td><Cajas n={2} /></td>
                  <td className="hs-letras"><span>INVENTARIO</span><span>REPARACIÓN</span><span>DESECHO</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hs-leyenda"><b>Motivo:</b> RP rotación programada · DE desgaste · PI pinchazo · CO corte · FC falla de carcasa · BP baja presión · DI desgaste irregular. Al desmontar, la profundidad es obligatoria.</p>
          <Pie pag={1} />
        </section>
      )}

      <section className="hs-pagina">
        <Cab pag={tot} />
        {conCauchos ? (
          <section className="hs-bloque hs-mini"><b>{a.codigo}</b> · {etiqueta(TIPOS, a.tipo)}{a.placa ? ` · ${a.placa}` : ''} · Centro de costo: <b>{centro}</b></section>
        ) : <DatosActivo />}
        <h2><span>{secLub}</span>Lubricación y filtros</h2>
        <table className="hs-tabla hs-lub">
          <thead><tr><th>Compartimiento</th><th>Lubricante en uso</th><th>Próximo cambio</th><th>Trabajo</th><th>Cantidad</th></tr></thead>
          <tbody>
            {h.compartimientos.map(({ c, vence, venceFecha, filtros }) => {
              const u = esGrasa(c.componente) ? 'Kg' : 'Lt'
              return [
                <tr key={c.id}>
                  <td><b>{etiqueta(COMPONENTES, c.componente)}</b>{c.capacidad_l ? <small>Capacidad {numero(c.capacidad_l)} {u}</small> : null}</td>
                  <td>{sinMarca(c.producto)}<small>¿Otro producto? ______________</small></td>
                  <td className="hs-pre">{vence != null ? `${numero(vence)} ${h.unidad}` : '—'}{venceFecha && <small>o {fecha(venceFecha)}</small>}</td>
                  <td className="hs-valv"><Chk t="Cambio" /><Chk t="Agregar" /><Chk t="Revisado" /></td>
                  <td className="hs-cant"><Cajas n={4} coma={3} /> {u}</td>
                </tr>,
                ...filtros.map((f) => (
                  <tr key={f.id} className="hs-filtro">
                    <td colSpan={3}>↳ Filtro {etiqueta(TIPOS_FILTRO, f.tipo).toLowerCase()}: <b>{f.marca} {f.referencia}</b>{f.cantidad > 1 ? ` × ${f.cantidad}` : ''}</td>
                    <td className="hs-valv"><Chk t="Cambiado" /></td><td />
                  </tr>
                )),
              ]
            })}
            {h.otrosFiltros.map((f) => (
              <tr key={f.id} className="hs-filtro">
                <td colSpan={3}>Filtro {etiqueta(TIPOS_FILTRO, f.tipo).toLowerCase()}: <b>{f.marca} {f.referencia}</b>{f.cantidad > 1 ? ` × ${f.cantidad}` : ''}</td>
                <td className="hs-valv"><Chk t="Cambiado" /></td><td />
              </tr>
            ))}
            <tr>
              <td><b>Engrase general</b></td><td colSpan={2}><small>Puntos de engrase del equipo</small></td>
              <td className="hs-valv"><Chk t="Hecho" /></td><td className="hs-cant"><Cajas n={4} coma={3} /> Kg</td>
            </tr>
          </tbody>
        </table>
        <p className="hs-leyenda"><b>Cambio:</b> se vació y se llenó. <b>Agregar:</b> relleno por nivel. <b>Revisado:</b> nivel bien, no se agregó nada. Sale del inventario del centro de costo; si fue una compra en el momento, anótala abajo con su factura.</p>

        <h2><span>{secLub + 1}</span>Otros trabajos y repuestos</h2>
        <table className="hs-tabla hs-otros">
          <thead><tr><th>Descripción del trabajo o repuesto</th><th>Cantidad</th><th>N.º factura (si se compró)</th></tr></thead>
          <tbody>{[1, 2, 3, 4].map((i) => <tr key={i}><td /><td /><td /></tr>)}</tbody>
        </table>
        <div className="hs-obs"><label>Observaciones y hallazgos</label></div>
        <section className="hs-firmas">
          <div><label>Técnico (nombre y firma)</label></div>
          <div><label>Recibe / supervisor</label></div>
          <div className="hs-oficina"><label>Para la oficina</label><Chk t="Cargada en Cuídalo IA" /><small>Fecha ____/____ · Por ________</small></div>
        </section>
        <Pie pag={tot} />
      </section>
    </>
  )
}
