// Formularios de carga de Flota SAREGO. Todos guardan con useEmpresa(),
// que escribe primero en la base local y sube a la nube cuando puede.
import { useMemo, useState } from 'react'
import { CampoOrden } from './ordenes'
import { asegurarOrden, hojaDelDia, resolverOrden } from '../lib/ordenes'
import { useEmpresa } from '../lib/empresa'
import { hoyISO, nombreNeumatico, numero, serialNeumatico } from '../lib/formato'
import { ADITIVOS, COMBUSTIBLES, COMPONENTES, CUENTAS, MEDIDORES, TIPOS_COSTO, compartimientosSugeridos, esGrasa, etiqueta, claseFluido, FLUIDOS, nombreFluido, tiposServicio, unidadFluido, TIPOS_FILTRO, FILTROS_CON_MOTOR } from '../lib/catalogos'
import { vidaFluido, claveFluido, existenciasFluidos, filtrosDeCompartimiento, otrosFiltrosDelActivo, coherenciaLectura, lecturasActivo, unidadPrincipal, aDolares, marcasParaLote, reconocerNaturaleza, tasaConocida, type Naturaleza } from '../lib/calculos'
import { CampoMonto, NormasBs, type MontoEnDolares } from './costoCompleto'
import { PLANTILLAS, ejeDe, plantillaPorTipo } from '../lib/ejes'
import { ID_LISTA_MEDIDAS } from '../lib/medidas'
import { MedidaYCapacidad, capacidadInicial } from './medidaNeumatico'
import { SelectorEjes, SelectorTipo } from './dibujos'
import { SelectorFluido } from './fluidos'
import type { Activo, Carga, Compartimiento, Costo, Filtro, FluidoMovimiento, Neumatico, Servicio } from '../lib/tipos'
import { claveFiltro, existenciasFiltros, tieneIntervalo, vidaFiltro } from '../lib/filtros'
import { Campo, ErrorMsg, Modal, ResultadoCalculo, Selector, mensajeError, num } from './ui'

function usaKm(a: Activo | null | undefined) {
  return !a || a.medidor !== 'horas'
}
function usaHoras(a: Activo | null | undefined) {
  return !!a && a.medidor !== 'km'
}

export function Pie({ onCerrar, onGuardar, enviando, deshabilitado, texto = 'Guardar' }: {
  onCerrar: () => void
  onGuardar: () => void
  enviando: boolean
  deshabilitado?: boolean
  texto?: string
}) {
  return (
    <>
      <button onClick={onCerrar}>Cancelar</button>
      <button className="primario" disabled={enviando || deshabilitado} onClick={onGuardar}>
        {enviando ? 'Guardando…' : texto}
      </button>
    </>
  )
}

export function useEnvio(onCerrar: () => void) {
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const enviar = async (fn: () => Promise<string | void>) => {
    setEnviando(true)
    setError(null)
    try {
      const r = await fn()
      if (typeof r === 'string') setError(r)
      else onCerrar()
    } catch (e) {
      setError(mensajeError(e))
    } finally {
      setEnviando(false)
    }
  }
  return { error, enviando, enviar }
}

/** Muestra un aviso en la cabecera de la app (lo escucha Layout). */
export function avisar(texto: string) {
  window.dispatchEvent(new CustomEvent('flota-aviso', { detail: texto }))
}

/**
 * Lectura que trae un servicio, una carga o un gasto (Andrea, 30/nov/2026):
 * queda en el REGISTRO DE LECTURAS del activo con esa fecha y cantidad, y
 * si es la más reciente actualiza el km u horas del activo. Antes de
 * guardar se revisa que cuadre con las demás lecturas.
 */
function useLecturaDeRegistro() {
  const { datos, guardar, parchar } = useEmpresa()
  const validar = (activo: Activo, fecha: string, km: number | null, horas: number | null): string | null => {
    for (const u of ['km', 'horas'] as const) {
      const v = u === 'km' ? km : horas
      if (v == null) continue
      const e = coherenciaLectura(lecturasActivo(activo, datos, u), fecha, v, u)
      if (e) return e
    }
    return null
  }
  const registrar = async (activo: Activo, fecha: string, km: number | null, horas: number | null, origen: string) => {
    if (km == null && horas == null) return
    const dia = fecha.slice(0, 10)
    // Ya está esa misma lectura ese día: no se repite
    const repetida = datos.lecturas.some((l) => l.activo_id === activo.id && l.fecha.slice(0, 10) === dia && l.km === km && l.horas === horas)
    const cuando = dia === hoyISO() ? new Date().toISOString() : new Date(dia + 'T12:00:00').toISOString()
    if (!repetida) await guardar('lecturas', { activo_id: activo.id, fecha: cuando, km, horas, notas: origen })
    const masNueva = (!activo.lectura_at || dia >= activo.lectura_at.slice(0, 10)) && (km ?? -1) >= (activo.km_actual ?? -1) && (horas ?? -1) >= (activo.horas_actual ?? -1)
    if (masNueva) {
      await parchar('activos', activo.id, { km_actual: km ?? activo.km_actual, horas_actual: horas ?? activo.horas_actual, lectura_at: cuando })
    }
    const u = unidadPrincipal(activo.medidor)
    const valor = u === 'km' ? km : horas
    const que = [km != null ? `${km.toLocaleString('es-VE')} km` : null, horas != null ? `${horas.toLocaleString('es-VE')} h` : null].filter(Boolean).join(' y ')
    const sigla = km != null && horas != null ? 'KM y HR' : km != null ? 'KM' : 'HR'
    const fechaTxt = dia.split('-').reverse().join('/')
    avisar(
      masNueva
        ? `ACTUALIZADO ${sigla} a la fecha ${dia === hoyISO() ? 'actual' : fechaTxt} en REGISTRO LECTURA: ${activo.codigo}, ${que}.`
        : `REGISTRO LECTURA: se agregó ${que} al ${fechaTxt} para ${activo.codigo}${valor != null ? ` (su lectura actual es más reciente: ${(u === 'km' ? activo.km_actual : activo.horas_actual)?.toLocaleString('es-VE')} ${u === 'km' ? 'km' : 'h'})` : ''}.`,
    )
  }
  return { validar, registrar }
}

/**
 * Campos de odómetro / horómetro según el medidor del activo. Si falta la
 * lectura (`falta`), el campo se marca, toma el foco y dice que se
 * escribe ahí mismo, con un botón para usar la última si no se movió:
 * nunca hay que salir del formulario (Andrea, 30/nov/2026).
 */
function Medidores({ activo, km, horas, setKm, setHoras, falta }: {
  activo: Activo | null | undefined
  km: string
  horas: string
  setKm: (v: string) => void
  setHoras: (v: string) => void
  falta?: boolean
}) {
  const fecha = activo?.lectura_at ? ` del ${activo.lectura_at.slice(0, 10).split('-').reverse().join('/')}` : ''
  const campo = (u: 'km' | 'horas') => {
    const valor = u === 'km' ? km : horas
    const set = u === 'km' ? setKm : setHoras
    const ultima = u === 'km' ? activo?.km_actual : activo?.horas_actual
    const un = u === 'km' ? 'km' : 'h'
    const marcar = falta && !valor.trim()
    return (
      <Campo etiqueta={u === 'km' ? 'Odómetro de ese día (km)' : 'Horómetro de ese día (horas)'}>
        <input
          key={marcar ? 'falta' : 'ok'}
          autoFocus={marcar}
          className={marcar ? 'entrada-falta' : undefined}
          inputMode="decimal"
          value={valor}
          onChange={(e) => set(e.target.value)}
          placeholder={ultima != null ? `${u === 'km' ? 'Km' : 'Horas'} de hoy (última: ${ultima.toLocaleString('es-VE')})` : `${u === 'km' ? 'Km' : 'Horas'} del tablero`}
        />
        {marcar && (
          <span className="chico pila" style={{ gap: 4, color: 'var(--critico)' }}>
            Escríbelo aquí: se guarda junto con este registro, no tienes que salir.
            {ultima != null && (
              <button type="button" className="chico" onClick={(e) => { e.preventDefault(); set(String(ultima)) }}>
                Es la misma: {ultima.toLocaleString('es-VE')} {un}{fecha}
              </button>
            )}
          </span>
        )}
      </Campo>
    )
  }
  return (
    <>
      {usaKm(activo) && campo('km')}
      {usaHoras(activo) && campo('horas')}
    </>
  )
}

const txt = (v: number | null | undefined) => (v == null ? '' : String(v))

// ------------------------------------------------------------
// Lectura de odómetro / horómetro
// ------------------------------------------------------------
export function FormLectura({ activo, abierto, onCerrar }: { activo: Activo; abierto: boolean; onCerrar: () => void }) {
  const { guardar, parchar } = useEmpresa()
  const [km, setKm] = useState('')
  const [horas, setHoras] = useState('')
  const [notas, setNotas] = useState('')
  const { error, enviando, enviar } = useEnvio(() => {
    setKm('')
    setHoras('')
    setNotas('')
    onCerrar()
  })
  const nKm = num(km)
  const nHoras = num(horas)
  const baja = (nKm != null && activo.km_actual != null && nKm < activo.km_actual) || (nHoras != null && activo.horas_actual != null && nHoras < activo.horas_actual)

  return (
    <Modal
      abierto={abierto}
      titulo={`Lectura de ${activo.codigo}`}
      ayuda="lectura"
      onCerrar={onCerrar}
      pie={
        <Pie
          onCerrar={onCerrar}
          enviando={enviando}
          deshabilitado={nKm == null && nHoras == null}
          onGuardar={() =>
            void enviar(async () => {
              const fecha = new Date().toISOString()
              await guardar('lecturas', { activo_id: activo.id, fecha, km: nKm, horas: nHoras, notas: notas.trim() || null })
              // La base actualiza la lectura del activo; aquí se refleja en la copia local
              await parchar('activos', activo.id, {
                km_actual: Math.max(activo.km_actual ?? 0, nKm ?? 0) || activo.km_actual,
                horas_actual: Math.max(activo.horas_actual ?? 0, nHoras ?? 0) || activo.horas_actual,
                lectura_at: fecha,
              })
            })
          }
        />
      }
    >
      <p className="sec chico" style={{ margin: 0 }}>
        Lectura actual: {activo.km_actual != null ? `${activo.km_actual} km` : ''} {activo.horas_actual != null ? `${activo.horas_actual} h` : ''}
      </p>
      <div className="grid grid-2">
        <Medidores activo={activo} km={km} horas={horas} setKm={setKm} setHoras={setHoras} />
      </div>
      {baja && <div className="aviso alerta">La lectura es menor que la actual. Si cambiaron el tablero, anótalo en las notas.</div>}
      <Campo etiqueta="Notas">
        <input value={notas} onChange={(e) => setNotas(e.target.value)} />
      </Campo>
      <ErrorMsg error={error} />
    </Modal>
  )
}

// ------------------------------------------------------------
// Activo
// ------------------------------------------------------------
export function FormActivo({ activo, abierto, onCerrar, onCreado }: {
  activo?: Activo
  abierto: boolean
  onCerrar: () => void
  onCreado?: (id: string) => void
}) {
  const { guardar, datos, empresa } = useEmpresa()
  const [f, setF] = useState(() => ({
    codigo: activo?.codigo ?? '',
    tipo: activo?.tipo ?? 'camion',
    marca: activo?.marca ?? '',
    modelo: activo?.modelo ?? '',
    anio: txt(activo?.anio),
    placa: activo?.placa ?? '',
    serial: activo?.serial ?? '',
    combustible: activo?.combustible ?? 'diesel',
    medidor: activo?.medidor ?? 'km',
    configuracion: activo?.configuracion ?? plantillaPorTipo(activo?.tipo ?? 'camion'),
    sitio_id: activo?.sitio_id ?? '',
    notas: activo?.notas ?? '',
    es_movil: activo?.es_movil ?? !['generador', 'compresor', 'bomba'].includes(activo?.tipo ?? 'camion'),
    tipo_operacion: activo?.tipo_operacion ?? '',
  }))
  const [km, setKm] = useState('')
  const [horas, setHoras] = useState('')
  // Medida de los neumáticos por eje (Andrea, 6/dic/2026): sin ella no se
  // pueden proyectar las compras. Al editar, se toma la guardada o la de
  // los neumáticos montados.
  const [medidas, setMedidas] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = { ...(activo?.medidas_eje ?? {}) }
    if (activo) {
      for (const n of datos.neumaticos.filter((x) => x.activo_id === activo.id && x.estado === 'montado' && x.medida && x.posicion)) {
        const eje = ejeDe(n.posicion!)
        if (eje !== 'R' && !m[eje]) m[eje] = n.medida!
      }
    }
    return m
  })
  const [comps, setComps] = useState<string[]>(() => compartimientosSugeridos('camion'))
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const nuevo = !activo
  const activos = datos.activos.filter((a) => a.activo).length
  const sinCupo = nuevo && empresa?.plan === 'gratis' && activos >= (empresa?.max_activos ?? 10)

  const cambiarTipo = (tipo: string) => {
    const pesado = !['carro', 'pickup', 'camion', 'autobus_mediano', 'autobus_grande', 'cisterna'].includes(tipo)
    setF({ ...f, tipo, configuracion: plantillaPorTipo(tipo), medidor: nuevo ? (pesado ? 'horas' : 'km') : f.medidor })
    if (nuevo) setComps(compartimientosSugeridos(tipo))
  }

  const guardarActivo = () =>
    enviar(async () => {
      const codigo = f.codigo.trim()
      if (!codigo) return 'Falta el número de unidad.'
      if (datos.activos.some((a) => a.codigo.toLowerCase() === codigo.toLowerCase() && a.id !== activo?.id)) return 'Ya hay un activo con ese número.'
      const ejes = (PLANTILLAS[f.configuracion ?? ''] ?? PLANTILLAS.ninguna).ejes.map((e) => ejeDe(e.posiciones[0]))
      const faltanMedidas = ejes.filter((e) => !medidas[e]?.trim())
      if (nuevo && faltanMedidas.length) return `Falta la medida de los neumáticos del eje ${faltanMedidas.join(', ')}: sin ella no se pueden proyectar las compras.`
      const fila: Partial<Activo> = {
        ...(activo ?? {
          activo: true,
          km_actual: num(km),
          horas_actual: num(horas),
          aditivo: null,
          aditivo_desde: null,
          lectura_at: num(km) != null || num(horas) != null ? new Date().toISOString() : null,
        }),
        codigo,
        tipo: f.tipo,
        marca: f.marca.trim() || null,
        modelo: f.modelo.trim() || null,
        anio: num(f.anio),
        placa: f.placa.trim() || null,
        serial: f.serial.trim() || null,
        combustible: f.combustible as Activo['combustible'],
        medidor: f.medidor as Activo['medidor'],
        configuracion: f.configuracion,
        es_movil: f.es_movil,
        tipo_operacion: (f.tipo_operacion || null) as Activo['tipo_operacion'],
        medidas_eje: Object.fromEntries(
          (PLANTILLAS[f.configuracion ?? ''] ?? PLANTILLAS.ninguna).ejes
            .map((e) => ejeDe(e.posiciones[0]))
            .filter((e) => medidas[e]?.trim())
            .map((e) => [e, medidas[e].trim().toUpperCase()]),
        ),
        sitio_id: f.sitio_id || null,
        notas: f.notas.trim() || null,
      }
      const id = await guardar('activos', fila)
      if (nuevo) {
        if (num(km) != null || num(horas) != null) {
          await guardar('lecturas', { activo_id: id, fecha: new Date().toISOString(), km: num(km), horas: num(horas), notas: 'Lectura inicial' })
        }
        for (const componente of comps) {
          await guardar('compartimientos', {
            activo_id: id, componente, capacidad_l: null, producto: null, intervalo_km: null, intervalo_horas: null,
            intervalo_dias: null, notas: null,
          })
        }
        onCreado?.(id)
      }
    })

  return (
    <Modal
      abierto={abierto}
      titulo={nuevo ? 'Nuevo activo' : `Editar ${activo.codigo}`}
      onCerrar={onCerrar}
      pie={<Pie onCerrar={onCerrar} enviando={enviando} deshabilitado={sinCupo} onGuardar={() => void guardarActivo()} />}
    >
      {sinCupo && (
        <div className="aviso alerta">
          La versión gratis admite hasta {empresa?.max_activos} activos. Pídele a tu distribuidor la versión completa para cargar más.
        </div>
      )}
      <div className="grid grid-2">
        <Campo etiqueta="Número de unidad">
          <input value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} placeholder="Ej.: U-014" />
        </Campo>
        <div className="campo ancho-completo" role="group" aria-label="Tipo">
          <span>Tipo</span>
          <SelectorTipo valor={f.tipo} onCambio={cambiarTipo} />
        </div>
        <Campo etiqueta="Marca">
          <input value={f.marca} onChange={(e) => setF({ ...f, marca: e.target.value })} />
        </Campo>
        <Campo etiqueta="Modelo">
          <input value={f.modelo} onChange={(e) => setF({ ...f, modelo: e.target.value })} />
        </Campo>
        <Campo etiqueta="Año">
          <input inputMode="numeric" value={f.anio} onChange={(e) => setF({ ...f, anio: e.target.value })} />
        </Campo>
        <Campo etiqueta="Placa">
          <input value={f.placa} onChange={(e) => setF({ ...f, placa: e.target.value })} />
        </Campo>
        <Campo etiqueta="Serial">
          <input value={f.serial} onChange={(e) => setF({ ...f, serial: e.target.value })} />
        </Campo>
        <Campo etiqueta="¿Se mueve? (rastreo GPS)">
          <select value={f.es_movil ? f.tipo_operacion || 'si' : 'no'}
            onChange={(e) => setF({ ...f, es_movil: e.target.value !== 'no', tipo_operacion: ['si', 'no'].includes(e.target.value) ? '' : e.target.value })}>
            <option value="si">Sí, es móvil</option>
            <option value="carretera">Sí · carretera</option>
            <option value="urbano">Sí · urbano</option>
            <option value="mina">Sí · mina u obra</option>
            <option value="patio">Sí · patio o planta</option>
            <option value="no">No, es fijo</option>
          </select>
        </Campo>
        <Campo etiqueta="Combustible">
          <Selector valor={f.combustible} onCambio={(v) => setF({ ...f, combustible: v as Activo['combustible'] })} opciones={COMBUSTIBLES} />
        </Campo>
        <Campo etiqueta="Medidor">
          <Selector valor={f.medidor} onCambio={(v) => setF({ ...f, medidor: v as Activo['medidor'] })} opciones={MEDIDORES} />
        </Campo>
        <div className="campo ancho-completo" role="group" aria-label="Ejes y neumáticos">
          <span>Ejes y neumáticos (visto desde arriba, el frente arriba)</span>
          <SelectorEjes valor={f.configuracion ?? 'ninguna'} onCambio={(v) => setF({ ...f, configuracion: v })} />
        </div>
        {(PLANTILLAS[f.configuracion ?? ''] ?? PLANTILLAS.ninguna).ejes.length > 0 && (
          <div className="campo ancho-completo pila" style={{ gap: 6 }}>
            <span>Medida de los neumáticos por eje {nuevo ? '(obligatoria)' : ''}</span>
            <div className="fila">
              {(PLANTILLAS[f.configuracion ?? ''] ?? PLANTILLAS.ninguna).ejes.map((e, i) => {
                const eje = ejeDe(e.posiciones[0])
                const falta = !medidas[eje]?.trim()
                return (
                  <label key={eje} className="campo" style={{ minWidth: 190, flex: 1 }}>
                    <span className="chico">Eje {eje} · {e.nombre}</span>
                    <input
                      list={ID_LISTA_MEDIDAS}
                      className={falta && !nuevo ? 'entrada-falta' : undefined}
                      value={medidas[eje] ?? ''}
                      placeholder="Ej.: 295/80R22.5"
                      onChange={(x) => setMedidas({ ...medidas, [eje]: x.target.value })}
                    />
                    {i === 0 && medidas[eje]?.trim() && (PLANTILLAS[f.configuracion ?? '']?.ejes.length ?? 0) > 1 && (
                      <button type="button" className="chico" onClick={(x) => { x.preventDefault(); setMedidas(Object.fromEntries(PLANTILLAS[f.configuracion!].ejes.map((y) => [ejeDe(y.posiciones[0]), medidas[eje]]))) }}>
                        La misma en todos los ejes
                      </button>
                    )}
                  </label>
                )
              })}
            </div>
            <span className="chico sec">Con la medida se proyectan las compras de neumáticos aunque todavía no estén cargados en la app.</span>
          </div>
        )}
        {datos.sitios.length > 0 && (
          <Campo etiqueta="Campamento / centro de costo">
            <Selector valor={f.sitio_id} onCambio={(v) => setF({ ...f, sitio_id: v })} opciones={Object.fromEntries(datos.sitios.map((s) => [s.id, s.nombre]))} vacio="Sin campamento" />
          </Campo>
        )}
        {nuevo && <Medidores activo={{ medidor: f.medidor } as Activo} km={km} horas={horas} setKm={setKm} setHoras={setHoras} />}
      </div>
      {nuevo && (
        <div className="pila">
          <span className="chico sec">Compartimientos de lubricante y grasa que vas a controlar (puedes cambiarlos después)</span>
          <div className="fila">
            {Object.entries(COMPONENTES).map(([k, v]) => (
              <label key={k} className="check chico" style={{ minWidth: 170 }}>
                <input type="checkbox" checked={comps.includes(k)} onChange={(e) => setComps(e.target.checked ? [...comps, k] : comps.filter((c) => c !== k))} />
                <span>{v}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      <Campo etiqueta="Notas">
        <textarea value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
      </Campo>
      <ErrorMsg error={error} />
    </Modal>
  )
}

// ------------------------------------------------------------
// Compartimiento (lubricante o grasa)
// ------------------------------------------------------------
export function FormCompartimiento({ activo, comp, abierto, onCerrar }: {
  activo: Activo
  comp?: Compartimiento
  abierto: boolean
  onCerrar: () => void
}) {
  const { guardar, datos, rol, tiene } = useEmpresa()
  const [f, setF] = useState(() => ({
    componente: comp?.componente ?? '',
    capacidad_l: txt(comp?.capacidad_l),
    producto: comp?.producto ?? '',
    producto_codigo: comp?.producto_codigo ?? null as string | null,
    intervalo_km: txt(comp?.intervalo_km),
    intervalo_horas: txt(comp?.intervalo_horas),
    intervalo_dias: txt(comp?.intervalo_dias),
    sugerido_km: txt(comp?.sugerido_km),
    sugerido_horas: txt(comp?.sugerido_horas),
    sugerencia_nota: comp?.sugerencia_nota ?? '',
    notas: comp?.notas ?? '',
  }))
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const usados = datos.compartimientos.filter((c) => c.activo_id === activo.id && c.id !== comp?.id).map((c) => c.componente)
  const opciones = Object.fromEntries(Object.entries(COMPONENTES).filter(([k]) => !usados.includes(k)))
  const sarego = rol === 'sarego'

  return (
    <Modal
      abierto={abierto}
      titulo={comp ? `${COMPONENTES[comp.componente] ?? comp.componente} — ${activo.codigo}` : `Nuevo compartimiento — ${activo.codigo}`}
      onCerrar={onCerrar}
      pie={
        <Pie
          onCerrar={onCerrar}
          enviando={enviando}
          deshabilitado={!f.componente}
          onGuardar={() =>
            void enviar(async () => {
              const fila: Partial<Compartimiento> = {
                ...(comp ?? {}),
                activo_id: activo.id,
                componente: f.componente,
                capacidad_l: num(f.capacidad_l),
                producto: f.producto.trim() || null,
                producto_codigo: f.producto.trim() ? f.producto_codigo : null,
                intervalo_km: num(f.intervalo_km),
                intervalo_horas: num(f.intervalo_horas),
                intervalo_dias: num(f.intervalo_dias),
                notas: f.notas.trim() || null,
              }
              if (sarego) {
                const cambio =
                  num(f.sugerido_km) !== (comp?.sugerido_km ?? null) ||
                  num(f.sugerido_horas) !== (comp?.sugerido_horas ?? null) ||
                  (f.sugerencia_nota.trim() || null) !== (comp?.sugerencia_nota ?? null)
                Object.assign(fila, {
                  sugerido_km: num(f.sugerido_km),
                  sugerido_horas: num(f.sugerido_horas),
                  sugerencia_nota: f.sugerencia_nota.trim() || null,
                  ...(cambio ? { sugerido_at: new Date().toISOString() } : {}),
                })
              }
              await guardar('compartimientos', fila)
            })
          }
        />
      }
    >
      <div className="grid grid-2">
        <Campo etiqueta="Compartimiento">
          <Selector valor={f.componente} onCambio={(v) => setF({ ...f, componente: v })} opciones={opciones} vacio="Elige…" />
        </Campo>
        <Campo etiqueta={`Capacidad (${unidadFluido(esGrasa(f.componente))})`}>
          <input inputMode="decimal" value={f.capacidad_l} onChange={(e) => setF({ ...f, capacidad_l: e.target.value })} />
        </Campo>
      </div>
      <div className="campo">
        <span>{nombreFluido(esGrasa(f.componente))} en uso</span>
        <SelectorFluido
          valor={{ producto: f.producto, codigo: f.producto_codigo }}
          onCambio={(x) => setF({ ...f, producto: x.producto, producto_codigo: x.codigo })}
          componente={f.componente}
        />
      </div>
      <b className="chico">Intervalo de cambio que usan hoy</b>
      <div className="grid grid-3">
        {usaKm(activo) && (
          <Campo etiqueta="Cada (km)">
            <input inputMode="numeric" value={f.intervalo_km} onChange={(e) => setF({ ...f, intervalo_km: e.target.value })} />
          </Campo>
        )}
        {usaHoras(activo) && (
          <Campo etiqueta="Cada (horas)">
            <input inputMode="numeric" value={f.intervalo_horas} onChange={(e) => setF({ ...f, intervalo_horas: e.target.value })} />
          </Campo>
        )}
        <Campo etiqueta="O cada (días)">
          <input inputMode="numeric" value={f.intervalo_dias} onChange={(e) => setF({ ...f, intervalo_dias: e.target.value })} />
        </Campo>
      </div>
      {sarego && tiene('intervalo_sugerido') && (
        <div className="pila" style={{ background: 'var(--acento-suave)', padding: 10, borderRadius: 6 }}>
          <b className="chico">Intervalo sugerido por tu distribuidor (según los análisis de aceite usado)</b>
          <div className="grid grid-3">
            {usaKm(activo) && (
              <Campo etiqueta="Sugerido (km)">
                <input inputMode="numeric" value={f.sugerido_km} onChange={(e) => setF({ ...f, sugerido_km: e.target.value })} />
              </Campo>
            )}
            {usaHoras(activo) && (
              <Campo etiqueta="Sugerido (horas)">
                <input inputMode="numeric" value={f.sugerido_horas} onChange={(e) => setF({ ...f, sugerido_horas: e.target.value })} />
              </Campo>
            )}
          </div>
          <Campo etiqueta="Por qué (lo ve el cliente)">
            <input value={f.sugerencia_nota} onChange={(e) => setF({ ...f, sugerencia_nota: e.target.value })} placeholder="Ej.: 3 análisis normales a 500 h; se puede extender a 750 h" />
          </Campo>
        </div>
      )}
      <Campo etiqueta="Notas">
        <input value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
      </Campo>
      <ErrorMsg error={error} />
    </Modal>
  )
}

// ------------------------------------------------------------
// Servicio de fluidos (cambio, relleno, filtro, engrase, muestra)
// ------------------------------------------------------------
export function FormServicio({ activo, compId, filtroInicial, abierto, onCerrar }: {
  activo: Activo
  compId?: string
  /** Cambio de un solo filtro (filtro como componente, Andrea 2/ene/2027) */
  filtroInicial?: string
  abierto: boolean
  onCerrar: () => void
}) {
  const { guardar, datos, esCampo } = useEmpresa()
  const comps = datos.compartimientos.filter((c) => c.activo_id === activo.id)
  // Sugerencia desde la tarjeta: si le queda vida, se agrega; si le toca (o no hay
  // cambio anotado), se cambia. El de engrase sugiere engrase.
  const sug = (() => {
    const c = comps.find((x) => x.id === compId)
    if (filtroInicial) return { tipo: 'filtro', texto: null as string | null }
    if (!c) return { tipo: 'cambio', texto: null as string | null }
    if (c.componente === 'engrase') return { tipo: 'engrase', texto: null }
    const v = vidaFluido(c, activo, datos)
    if (!v) return { tipo: 'cambio', texto: 'No hay un cambio anotado: se sugiere el cambio.' }
    const pct = Math.round(v.pct * 100)
    return v.pct > 0.1
      ? { tipo: 'relleno', texto: `Le queda ${pct} % de vida útil: se sugiere agregar. Si lo cambiaste, toca "Cambiar".` }
      : { tipo: 'cambio', texto: `Le queda ${pct} % de vida útil: le toca el cambio.` }
  })()
  const sugerencia = sug.texto
  const [f, setF] = useState(() => {
    const fi = filtroInicial ? datos.filtros.find((x) => x.id === filtroInicial) : null
    const c = fi ? null : comps.find((x) => x.id === compId)
    return {
      compartimiento_id: fi ? fi.compartimiento_id ?? comps.find((x) => x.componente === 'motor')?.id ?? '' : compId ?? '',
      tipo: sug.tipo,
      fecha: hoyISO(),
      producto: c?.producto ?? '',
      producto_codigo: c?.producto_codigo ?? null as string | null,
      litros: fi ? '' : txt(c?.capacidad_l),
      filtros: '',
      costo_lubricante: '',
      costo_filtros: '',
      costo_mano_obra: '',
      costo_otros: '',
      notas: '',
    }
  })
  // Arrancan vacíos: se leen del tablero, no se copia la lectura vieja
  const [km, setKm] = useState('')
  const [horas, setHoras] = useState('')
  const [faltaLectura, setFaltaLectura] = useState(false)
  const lecturaReg = useLecturaDeRegistro()
  // Orden de servicio (0188): la hoja de hoy del activo viene puesta
  const [externa, setExterna] = useState(() => hojaDelDia(datos, activo.id, hoyISO()))
  // Factura en Bs: se pasa cada monto a US$ con la tasa BCV del día de la factura
  const { datos: datosEmpresa } = useEmpresa()
  const [enBs, setEnBs] = useState(false)
  const [tasa, setTasa] = useState('')
  const [verNormas, setVerNormas] = useState(false)
  const conocida = tasaConocida(datosEmpresa, f.fecha)
  const { error, enviando, enviar } = useEnvio(onCerrar)

  const enUso = comps.find((x) => x.id === f.compartimiento_id)
  // Lubricante, grasa, refrigerante o líquido de frenos, según el compartimiento
  const grasa = claseFluido(enUso?.componente, f.tipo)
  const fluido = FLUIDOS[grasa]
  // Desde la tarjeta del compartimiento no se pregunta qué se hizo: se sugiere
  const desdeComp = !!compId && !!enUso
  const [verTodos, setVerTodos] = useState(false)
  // Inventario (0186): si hay existencia del producto, sale sola del sitio del
  // activo (o del que tenga) y el costo se toma del promedio del inventario
  const conStock = f.producto.trim() && f.tipo !== 'filtro' && f.tipo !== 'muestra'
    ? existenciasFluidos(datos.fluidoMovimientos).filter((x) => x.cantidad > 0 && x.clave === claveFluido({ producto: f.producto, producto_codigo: f.producto_codigo }))
        .sort((a, b) => Number(b.sitio_id === (activo.sitio_id ?? null)) - Number(a.sitio_id === (activo.sitio_id ?? null)) || b.cantidad - a.cantidad)
    : []
  // Andrea (31/dic/2026): o se toma del inventario (costo del promedio, sin pedir costo
  // ni factura) o es una compra puntual (todo va a gasto y no toca el inventario)
  const [origenElegido, setOrigen] = useState<'inventario' | 'puntual' | null>(null)
  const [sitioStock, setSitioStock] = useState<string | null>(null)
  const stock = conStock.find((x) => (x.sitio_id ?? '') === (sitioStock ?? conStock[0]?.sitio_id ?? '')) ?? conStock[0]
  const llevaFluido = !!f.producto.trim() && f.tipo !== 'filtro' && f.tipo !== 'muestra'
  const origen = !llevaFluido ? null : origenElegido === 'inventario' && !stock ? 'puntual' : origenElegido ?? (stock ? 'inventario' : 'puntual')
  const sacar = origen === 'inventario'
  const nombreSitio = (id: string | null) => (id ? datos.sitios.find((x) => x.id === id)?.nombre ?? 'Otro sitio' : 'Inventario sin sitio')
  const costoStock = stock && sacar && stock.costo_promedio != null && num(f.litros) ? Math.round(num(f.litros)! * stock.costo_promedio * 100) / 100 : null
  // Filtros del compartimiento: en un cambio van marcados; se desmarcan los que no se cambiaron
  // Los de su área y, con el lubricante de motor, los "otros" del activo
  // (combustible, aire…): los de combustible vienen marcados, aire y cabina no
  const propios = enUso ? filtrosDeCompartimiento(datos.filtros, enUso) : []
  const otros = enUso?.componente === 'motor' ? otrosFiltrosDelActivo(datos.filtros, datos.compartimientos, activo.id) : []
  const inicial = filtroInicial ? datos.filtros.find((x) => x.id === filtroInicial) : undefined
  const filtrosComp = [...propios, ...otros, ...(inicial && ![...propios, ...otros].some((x) => x.id === inicial.id) ? [inicial] : [])]
  // Inventario de filtros (Andrea, 2/ene/2027): los marcados salen del inventario si hay,
  // del sitio del activo primero; su costo es el promedio. Los que no hay se pagan aparte.
  const stockFiltros = useMemo(() => existenciasFiltros(datos).filter((x) => x.cantidad > 0)
    .sort((a, b) => Number(b.sitio_id === (activo.sitio_id ?? null)) - Number(a.sitio_id === (activo.sitio_id ?? null)) || b.cantidad - a.cantidad), [datos, activo.sitio_id])
  const stockDeFiltro = (x: Filtro) => stockFiltros.find((y) => y.producto_codigo === claveFiltro(x.marca, x.referencia) && y.cantidad >= x.cantidad - 0.0005) ?? null
  const [noCambiados, setNoCambiados] = useState<Set<string>>(new Set())
  const [tocados, setTocados] = useState(false)
  // Sin intervalo propio acompaña al lubricante: viene marcado. Con intervalo propio es otro
  // componente: viene marcado solo si le toca (vencido o a menos del 10 %) o si lo pidieron.
  const porDefecto = (id: string) => {
    if (!(f.tipo === 'cambio' || f.tipo === 'filtro')) return false
    const x = filtrosComp.find((y) => y.id === id)
    if (!x) return false
    if (filtroInicial) return x.id === filtroInicial
    if (tieneIntervalo(x)) return ['vencido', 'proximo', 'sin_datos'].includes(vidaFiltro(x, activo, datos).estado)
    return propios.some((y) => y.id === id) || FILTROS_CON_MOTOR.includes(x.tipo)
  }
  const marcado = (id: string) => (tocados ? !noCambiados.has(id) : porDefecto(id))
  const filtrosDelStock = filtrosComp.filter((x) => marcado(x.id) && stockDeFiltro(x))
  const costoFiltrosStock = Math.round(filtrosDelStock.reduce((t, x) => t + x.cantidad * (stockDeFiltro(x)!.costo_promedio ?? 0), 0) * 100) / 100
  const alternarFiltro = (id: string) => {
    const base = new Set(filtrosComp.filter((x) => !marcado(x.id)).map((x) => x.id))
    if (base.has(id)) base.delete(id)
    else base.add(id)
    setNoCambiados(base)
    setTocados(true)
  }
  const elegirComp = (id: string) => {
    const c = comps.find((x) => x.id === id)
    setF({
      ...f,
      compartimiento_id: id,
      producto: f.producto || c?.producto || '',
      producto_codigo: f.producto ? f.producto_codigo : (c?.producto_codigo ?? null),
      litros: f.litros || txt(c?.capacidad_l),
    })
  }

  return (
    <Modal
      abierto={abierto}
      ayuda="servicio"
      titulo={inicial ? `Cambio de filtro ${inicial.marca} ${inicial.referencia} — ${activo.codigo}` : desdeComp ? `${grasa === 'refrigerante' ? 'Refrigerante' : `${COMPONENTES[enUso!.componente] ?? enUso!.componente}: ${fluido.nombre.toLowerCase()}`} — ${activo.codigo}` : `Servicio de fluidos — ${activo.codigo}`}
      onCerrar={onCerrar}
      pie={
        <Pie
          onCerrar={onCerrar}
          enviando={enviando}
          onGuardar={() =>
            void enviar(async () => {
              if (f.tipo !== 'engrase' && !f.compartimiento_id && !(f.tipo === 'filtro' && inicial)) return 'Elige el compartimiento.'
              if (f.tipo === 'filtro' && !filtrosComp.some((x) => marcado(x.id)) && !f.filtros.trim()) return 'Marca el filtro que se cambió.'
              if (enBs && !(num(tasa)! > 0)) return 'Anota la tasa BCV del día de la factura.'
              const principal = unidadPrincipal(activo.medidor) === 'km' ? num(km) : num(horas)
              if (principal == null) {
                setFaltaLectura(true)
                return `Falta ${unidadPrincipal(activo.medidor) === 'km' ? 'el odómetro (km)' : 'el horómetro (horas)'}: escríbelo arriba, en el campo marcado. Se guarda con este servicio en el registro de lecturas; no tienes que salir.`
              }
              const noCuadra = lecturaReg.validar(activo, f.fecha, num(km), num(horas))
              if (noCuadra) return noCuadra
              const usd = (v: string) => {
                const n = num(v) ?? 0
                return enBs ? aDolares(n, num(tasa)!) ?? 0 : n
              }
              const usarStock = !!(stock && sacar)
              if (usarStock && !(num(f.litros)! > 0)) return `Anota la cantidad que sale del inventario.`
              if (usarStock && num(f.litros)! > stock!.cantidad + 0.0005) return `En el inventario (${nombreSitio(stock!.sitio_id)}) solo hay ${numero(stock!.cantidad, 1)} ${stock!.unidad === 'kg' ? 'Kg' : 'Lt'}. Registra primero la compra o márcalo como compra puntual.`
              const errOrden = resolverOrden(datos, activo.id, f.fecha, externa).error
              if (errOrden) return errOrden
              if (origen === 'puntual' && !esCampo && !(num(f.costo_lubricante)! > 0)) return `Es una compra puntual: anota el costo ${fluido.el.startsWith('el ') ? 'del ' + fluido.el.slice(3) : 'de ' + fluido.el} (va todo a gasto).`
              // Del inventario: el costo es el del promedio, en US$, y no se pide factura
              const totalBs = [usarStock ? '' : f.costo_lubricante, f.costo_filtros, f.costo_mano_obra, f.costo_otros].reduce((t, v) => t + (num(v) ?? 0), 0)
              const fila: Partial<Servicio> = {
                monto_bs: enBs && totalBs > 0 ? totalBs : null,
                tasa_bcv: enBs ? num(tasa) : null,
                activo_id: activo.id,
                compartimiento_id: f.compartimiento_id || null,
                tipo: f.tipo as Servicio['tipo'],
                fecha: f.fecha,
                km: num(km),
                horas: num(horas),
                producto: f.producto.trim() || null,
                producto_codigo: f.producto.trim() ? f.producto_codigo : null,
                litros: num(f.litros),
                filtros_det: filtrosComp.filter((x) => marcado(x.id)).map((x) => ({ filtro_id: x.id, tipo: x.tipo, marca: x.marca, referencia: x.referencia, cantidad: x.cantidad })),
                filtros: [...filtrosComp.filter((x) => marcado(x.id)).map((x) => `${x.marca} ${x.referencia}${x.cantidad > 1 ? ` ×${x.cantidad}` : ''}`), f.filtros.trim()].filter(Boolean).join(', ') || null,
                costo_lubricante: usarStock ? costoStock ?? 0 : usd(f.costo_lubricante),
                costo_filtros: Math.round((usd(f.costo_filtros) + costoFiltrosStock) * 100) / 100,
                costo_mano_obra: usd(f.costo_mano_obra),
                costo_otros: usd(f.costo_otros),
                notas: [f.notas.trim(), esCampo && origen === 'puntual' ? 'Compra puntual: falta el costo (técnico de campo).' : ''].filter(Boolean).join(' · ') || null,
              }
              fila.orden_id = await asegurarOrden(datos, guardar, activo.id, f.fecha, externa)
              const servicioId = await guardar('servicios', fila)
              if (usarStock) {
                await guardar('fluidoMovimientos', {
                  sitio_id: stock!.sitio_id, tipo: 'consumo', producto: stock!.producto, producto_codigo: stock!.producto_codigo, unidad: stock!.unidad,
                  cantidad: -num(f.litros)!, costo_unitario: stock!.costo_promedio, estado: 'recibido', fecha: f.fecha, servicio_id: servicioId,
                  proveedor: null, presentacion: null, articulo_codigo: null, factura_id: null, traslado_id: null, motivo: null, notas: null,
                } as Partial<FluidoMovimiento>)
              }
              for (const x of filtrosDelStock) {
                const st = stockDeFiltro(x)!
                await guardar('fluidoMovimientos', {
                  clase: 'filtro', sitio_id: st.sitio_id, tipo: 'consumo', producto: st.producto, producto_codigo: st.producto_codigo, unidad: 'und',
                  cantidad: -x.cantidad, costo_unitario: st.costo_promedio, estado: 'recibido', fecha: f.fecha, servicio_id: servicioId,
                  proveedor: null, presentacion: null, articulo_codigo: null, factura_id: null, traslado_id: null, motivo: null, notas: null,
                } as Partial<FluidoMovimiento>)
              }
              // Con el cambio, ese fluido pasa a ser el que tiene en uso
              const comp = comps.find((x) => x.id === f.compartimiento_id)
              if (f.tipo === 'cambio' && comp && f.producto.trim()) {
                await guardar('compartimientos', { ...comp, producto: f.producto.trim(), producto_codigo: f.producto_codigo })
              }
              await lecturaReg.registrar(activo, f.fecha, num(km), num(horas), `Servicio: ${tiposServicio(grasa)[f.tipo] ?? f.tipo}`)
            })
          }
        />
      }
    >
      {desdeComp && !verTodos ? (
        <div className="pila" style={{ gap: 6 }}>
          <div className="fila" role="group" aria-label="Qué se hizo">
            {(grasa === 'grasa' && enUso!.componente === 'engrase' ? ['engrase', 'cambio'] : ['cambio', 'relleno']).map((t) => (
              <button key={t} type="button" className={f.tipo === t ? 'primario' : ''} onClick={() => setF({ ...f, tipo: t })}>
                {t === 'cambio' ? `Cambiar ${fluido.nombre.toLowerCase()}` : t === 'relleno' ? `Agregar ${fluido.nombre.toLowerCase()}` : 'Engrase'}
              </button>
            ))}
            <button type="button" className="enlace chico" onClick={() => setVerTodos(true)}>Otro (solo filtro, muestra…)</button>
          </div>
          {sugerencia && <span className="sec chico">{sugerencia}</span>}
        </div>
      ) : null}
      <div className="grid grid-2">
        {(!desdeComp || verTodos) && (
          <>
            <Campo etiqueta="Qué se hizo">
              <Selector valor={f.tipo} onCambio={(v) => setF({ ...f, tipo: v })} opciones={tiposServicio(grasa)} />
            </Campo>
            <Campo etiqueta="Compartimiento">
              <Selector
                valor={f.compartimiento_id}
                onCambio={elegirComp}
                opciones={Object.fromEntries(comps.map((c) => [c.id, COMPONENTES[c.componente] ?? c.componente]))}
                vacio={f.tipo === 'engrase' ? 'General' : 'Elige…'}
              />
            </Campo>
          </>
        )}
        <Campo etiqueta="Fecha">
          <input type="date" value={f.fecha} max={hoyISO()} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
        </Campo>
        <Medidores activo={activo} km={km} horas={horas} setKm={setKm} setHoras={setHoras} falta={faltaLectura} />
        <CampoOrden activoId={activo.id} fecha={f.fecha} valor={externa} onCambio={setExterna} />
        <div className="campo ancho-completo">
          <span>{nombreFluido(grasa)}</span>
          <SelectorFluido
            valor={{ producto: f.producto, codigo: f.producto_codigo }}
            onCambio={(x) => setF({ ...f, producto: x.producto, producto_codigo: x.codigo })}
            componente={f.tipo === 'engrase' ? 'engrase' : comps.find((x) => x.id === f.compartimiento_id)?.componente}
          />
          {f.tipo === 'relleno' && enUso?.producto && f.producto && f.producto !== enUso.producto && (
            <span className="aviso alerta chico">Ojo: es distinto al que tiene en uso ({enUso.producto}). Mezclarlos puede afectar el análisis de aceite.</span>
          )}
          {f.tipo === 'cambio' && <span className="sec chico">Con el cambio, pasa a ser {fluido.el} en uso del compartimiento.</span>}
        </div>
        <Campo etiqueta={`Cantidad (${unidadFluido(grasa)})`}>
          <input inputMode="decimal" value={f.litros} onChange={(e) => setF({ ...f, litros: e.target.value })} />
        </Campo>
        {llevaFluido && (
          <div className="campo ancho-completo">
            <span>¿De dónde sale {fluido.el}?</span>
            <span className="fila chico" role="group" aria-label="Origen del fluido">
              <button type="button" className={'chico' + (origen === 'inventario' ? ' primario' : '')} disabled={!stock} onClick={() => setOrigen('inventario')}>
                Tomar del inventario
              </button>
              <button type="button" className={'chico' + (origen === 'puntual' ? ' primario' : '')} onClick={() => setOrigen('puntual')}>
                Compra puntual
              </button>
            </span>
            {origen === 'inventario' && stock && (
              <span className="chico">
                {conStock.length > 1 ? (
                  <select value={stock.sitio_id ?? ''} onChange={(e) => setSitioStock(e.target.value)} style={{ width: 'auto', display: 'inline-block' }}>
                    {conStock.map((x) => <option key={x.sitio_id ?? ''} value={x.sitio_id ?? ''}>{nombreSitio(x.sitio_id)} ({numero(x.cantidad, 1)})</option>)}
                  </select>
                ) : <>{nombreSitio(stock.sitio_id)}: </>}{' '}
                hay <b>{numero(stock.cantidad, 1)} {stock.unidad === 'kg' ? 'Kg' : 'Lt'}</b>
                {stock.costo_promedio != null && <> a <b>US$ {stock.costo_promedio.toFixed(2).replace('.', ',')}</b> el {stock.unidad === 'kg' ? 'Kg' : 'Lt'} (promedio)</>}
                {costoStock != null && <> · {numero(num(f.litros)!, 1)} {stock.unidad === 'kg' ? 'Kg' : 'Lt'} = <b>US$ {costoStock.toFixed(2).replace('.', ',')}</b></>}
                . Se descuenta del inventario y ese es el costo: no hace falta factura.
              </span>
            )}
            {origen === 'puntual' && (
              <span className="sec chico">
                {stock ? '' : 'No hay en el inventario. '}Se compró aparte para este servicio: el costo que anotes abajo va completo a gasto y no toca el inventario ni su costo promedio.
              </span>
            )}
          </div>
        )}
        <Campo etiqueta={filtrosComp.length ? 'Otros filtros (fuera de la lista)' : 'Filtros cambiados'}>
          <input value={f.filtros} onChange={(e) => setF({ ...f, filtros: e.target.value })} placeholder="Marca y referencia (ej.: Fleetguard LF9009)" />
        </Campo>
      </div>
      {filtrosComp.length > 0 && (
        <div className="pila" style={{ gap: 4 }}>
          <span className="chico"><b>Filtros que se cambiaron</b> <span className="sec">(desmarca los que no)</span></span>
          <div className="fila">
            {filtrosComp.map((x) => (
              <label key={x.id} className="check chico">
                <input type="checkbox" checked={marcado(x.id)} onChange={() => alternarFiltro(x.id)} />
                <span>{etiqueta(TIPOS_FILTRO, x.tipo)}: <b className="mono">{x.marca} {x.referencia}</b>{x.cantidad > 1 ? ` ×${x.cantidad}` : ''}
                  {marcado(x.id) && stockFiltros.length > 0 && <span className={'pill ' + (stockDeFiltro(x) ? 'ok' : 'alerta')}>{stockDeFiltro(x) ? 'del inventario' : 'no hay: compra aparte'}</span>}
                  {tieneIntervalo(x) && <span className="sec"> · cambio propio</span>}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      {esCampo ? (
        origen === 'puntual' && <span className="sec chico">Compra puntual: el costo lo anota el analista con la factura.</span>
      ) : (<>
      <div className="fila-entre">
        <b className="chico">Costos sin IVA ({enBs ? 'Bs de la factura' : 'US$'})</b>
        <span className="fila chico" role="group" aria-label="Moneda de la factura">
          <button type="button" className={'chico' + (!enBs ? ' primario' : '')} onClick={() => setEnBs(false)}>US$</button>
          <button type="button" className={'chico' + (enBs ? ' primario' : '')} onClick={() => { setEnBs(true); if (!tasa && conocida?.fecha === f.fecha) setTasa(String(conocida.tasa)) }}>Factura en Bs</button>
        </span>
      </div>
      {enBs && (
        <div className="fila chico">
          <input inputMode="decimal" aria-label="Tasa BCV del día de la factura" placeholder="Tasa BCV del día de la factura" value={tasa} onChange={(e) => setTasa(e.target.value)} style={{ maxWidth: 240 }} />
          <span className="sec">
            Cada monto se divide entre la tasa oficial BCV del {f.fecha.split('-').reverse().join('/')}.
            {num(tasa) != null && <> Total: <b>US$ {(([sacar ? '' : f.costo_lubricante, f.costo_filtros, f.costo_mano_obra, f.costo_otros].reduce((t, v) => t + (num(v) ?? 0), 0)) / num(tasa)!).toFixed(2).replace('.', ',')}</b>.</>}
            {' '}<button type="button" className="enlace chico" onClick={() => setVerNormas(true)}>Normas</button>
          </span>
        </div>
      )}
      {verNormas && <NormasBs onCerrar={() => setVerNormas(false)} />}
      <div className="grid grid-4">
        {sacar ? (
          <Campo etiqueta={`${nombreFluido(grasa)} (inventario)`}>
            <input value={costoStock != null ? `US$ ${costoStock.toFixed(2).replace('.', ',')}` : '—'} readOnly disabled />
          </Campo>
        ) : (
          <Campo etiqueta={nombreFluido(grasa)} calc>
            <input inputMode="decimal" value={f.costo_lubricante} onChange={(e) => setF({ ...f, costo_lubricante: e.target.value })} />
            <ResultadoCalculo texto={f.costo_lubricante} prefijo={enBs ? 'Bs ' : 'US$ '} />
          </Campo>
        )}
        <Campo etiqueta={costoFiltrosStock > 0 ? `Filtros fuera del inventario (+ US$ ${costoFiltrosStock.toFixed(2).replace('.', ',')} del inventario)` : 'Filtros'} calc>
          <input inputMode="decimal" value={f.costo_filtros} onChange={(e) => setF({ ...f, costo_filtros: e.target.value })} />
          <ResultadoCalculo texto={f.costo_filtros} prefijo={enBs ? 'Bs ' : 'US$ '} />
        </Campo>
        <Campo etiqueta="Mano de obra" calc>
          <input inputMode="decimal" value={f.costo_mano_obra} onChange={(e) => setF({ ...f, costo_mano_obra: e.target.value })} />
          <ResultadoCalculo texto={f.costo_mano_obra} prefijo={enBs ? 'Bs ' : 'US$ '} />
        </Campo>
        <Campo etiqueta="Otros" calc>
          <input inputMode="decimal" value={f.costo_otros} onChange={(e) => setF({ ...f, costo_otros: e.target.value })} />
          <ResultadoCalculo texto={f.costo_otros} prefijo={enBs ? 'Bs ' : 'US$ '} />
        </Campo>
      </div>
      </>)}
      <Campo etiqueta="Notas">
        <input value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
      </Campo>
      <ErrorMsg error={error} />
    </Modal>
  )
}

// ------------------------------------------------------------
// Carga de combustible
// ------------------------------------------------------------
export function FormCarga({ activo, abierto, onCerrar }: { activo: Activo; abierto: boolean; onCerrar: () => void }) {
  const esCampoC = useEmpresa().esCampo
  const { guardar } = useEmpresa()
  const [f, setF] = useState({
    fecha: hoyISO(),
    litros: '',
    tanque_lleno: true,
    con_aditivo: Boolean(activo.aditivo),
    aditivo: activo.aditivo ?? '',
    aditivo_ml: '',
    proveedor: '',
    notas: '',
  })
  const [km, setKm] = useState('')
  const [horas, setHoras] = useState('')
  const [costo, setCosto] = useState<MontoEnDolares>({ usd: null })
  const lecturaReg = useLecturaDeRegistro()
  const [faltaLectura, setFaltaLectura] = useState(false)
  const { error, enviando, enviar } = useEnvio(onCerrar)

  return (
    <Modal
      abierto={abierto}
      titulo={`Carga de combustible — ${activo.codigo}`}
      ayuda="combustible"
      onCerrar={onCerrar}
      pie={
        <Pie
          onCerrar={onCerrar}
          enviando={enviando}
          deshabilitado={!num(f.litros)}
          onGuardar={() =>
            void enviar(async () => {
              if (num(km) == null && num(horas) == null) {
                setFaltaLectura(true)
                return 'Falta el odómetro u horómetro: escríbelo arriba, en el campo marcado (sin eso no se calcula el rendimiento). No tienes que salir.'
              }
              const noCuadra = lecturaReg.validar(activo, f.fecha, num(km), num(horas))
              if (noCuadra) return noCuadra
              const fila: Partial<Carga> = {
                activo_id: activo.id,
                fecha: new Date(f.fecha + 'T12:00:00').toISOString(),
                litros: num(f.litros)!,
                costo_total: costo.usd,
                monto_bs: costo.monto_bs ?? null,
                tasa_bcv: costo.tasa_bcv ?? null,
                km: num(km),
                horas: num(horas),
                tanque_lleno: f.tanque_lleno,
                con_aditivo: f.con_aditivo,
                aditivo: f.con_aditivo ? f.aditivo || null : null,
                aditivo_ml: f.con_aditivo ? num(f.aditivo_ml) : null,
                proveedor: f.proveedor.trim() || null,
                notas: f.notas.trim() || null,
              }
              await guardar('combustible', fila)
              await lecturaReg.registrar(activo, f.fecha, num(km), num(horas), 'Carga de combustible')
            })
          }
        />
      }
    >
      <div className="grid grid-2">
        <Campo etiqueta="Fecha">
          <input type="date" value={f.fecha} max={hoyISO()} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
        </Campo>
        <Campo etiqueta="Litros">
          <input inputMode="decimal" value={f.litros} onChange={(e) => setF({ ...f, litros: e.target.value })} />
        </Campo>
        <Medidores activo={activo} km={km} horas={horas} setKm={setKm} setHoras={setHoras} falta={faltaLectura} />
        {!esCampoC && <CampoMonto etiqueta="Costo total" fechaFactura={f.fecha} valor={costo} onCambio={setCosto} />}
        <Campo etiqueta="Estación o proveedor">
          <input value={f.proveedor} onChange={(e) => setF({ ...f, proveedor: e.target.value })} />
        </Campo>
      </div>
      <label className="check">
        <input type="checkbox" checked={f.tanque_lleno} onChange={(e) => setF({ ...f, tanque_lleno: e.target.checked })} />
        <span>Se llenó el tanque (el rendimiento se calcula entre tanques llenos)</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={f.con_aditivo} onChange={(e) => setF({ ...f, con_aditivo: e.target.checked })} />
        <span>Se le echó aditivo</span>
      </label>
      {f.con_aditivo && (
        <div className="grid grid-2">
          <Campo etiqueta="Aditivo">
            <Selector valor={f.aditivo} onCambio={(v) => setF({ ...f, aditivo: v })} opciones={ADITIVOS} vacio="Elige…" />
          </Campo>
          <Campo etiqueta="Cantidad (ml)">
            <input inputMode="decimal" value={f.aditivo_ml} onChange={(e) => setF({ ...f, aditivo_ml: e.target.value })} />
          </Campo>
        </div>
      )}
      <Campo etiqueta="Notas">
        <input value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
      </Campo>
      <ErrorMsg error={error} />
    </Modal>
  )
}

// ------------------------------------------------------------
// Costo (factura o gasto por cuenta)
// ------------------------------------------------------------
export function FormCosto({ activoId, abierto, onCerrar }: { activoId?: string; abierto: boolean; onCerrar: () => void }) {
  const { guardar, datos } = useEmpresa()
  const [f, setF] = useState({
    activo_id: activoId ?? '',
    fecha: hoyISO(),
    cuenta: '',
    tipo: 'repuesto',
    descripcion: '',
    proveedor: '',
    factura: '',
  })
  const [monto, setMonto] = useState<MontoEnDolares>({ usd: null })
  const lecturaReg = useLecturaDeRegistro()
  const activo = datos.activos.find((a) => a.id === f.activo_id)
  const [km, setKm] = useState('')
  const [horas, setHoras] = useState('')
  // Por uso o fortuito: la app lo reconoce por la descripción; quien lo carga puede cambiarlo
  const [eleccion, setEleccion] = useState<Naturaleza | null>(null)
  const reconocida = reconocerNaturaleza(f.descripcion, f.cuenta)
  const naturaleza = eleccion ?? reconocida.naturaleza
  const { error, enviando, enviar } = useEnvio(onCerrar)

  return (
    <Modal
      abierto={abierto}
      titulo="Registrar gasto"
      onCerrar={onCerrar}
      pie={
        <Pie
          onCerrar={onCerrar}
          enviando={enviando}
          onGuardar={() =>
            void enviar(async () => {
              if (!f.cuenta) return 'Elige la cuenta.'
              if (!f.descripcion.trim()) return 'Describe el gasto.'
              if (monto.usd == null) return monto.monto_bs != null ? 'Anota la tasa BCV del día de la factura.' : 'Falta el monto.'
              if (activo) {
                const noCuadra = lecturaReg.validar(activo, f.fecha, num(km), num(horas))
                if (noCuadra) return noCuadra
              }
              const fila: Partial<Costo> = {
                activo_id: f.activo_id || null,
                fecha: f.fecha,
                cuenta: f.cuenta,
                tipo: f.tipo as Costo['tipo'],
                descripcion: f.descripcion.trim(),
                proveedor: f.proveedor.trim() || null,
                factura: f.factura.trim() || null,
                monto: monto.usd,
                monto_bs: monto.monto_bs ?? null,
                tasa_bcv: monto.tasa_bcv ?? null,
                km: num(km),
                horas: num(horas),
                naturaleza,
                naturaleza_motivo: eleccion && eleccion !== reconocida.naturaleza ? 'elegido por quien lo cargó' : reconocida.motivo ?? (eleccion ? 'confirmado por quien lo cargó' : null),
              }
              await guardar('costos', fila)
              if (activo) await lecturaReg.registrar(activo, f.fecha, num(km), num(horas), 'Gasto: ' + f.descripcion.trim())
            })
          }
        />
      }
    >
      <div className="grid grid-2">
        {!activoId && (
          <Campo etiqueta="Activo">
            <Selector
              valor={f.activo_id}
              onCambio={(v) => setF({ ...f, activo_id: v })}
              opciones={Object.fromEntries(datos.activos.map((a) => [a.id, a.codigo]))}
              vacio="Gasto general de la flota"
            />
          </Campo>
        )}
        <Campo etiqueta="Cuenta (sistema)">
          <Selector valor={f.cuenta} onCambio={(v) => setF({ ...f, cuenta: v })} opciones={CUENTAS} vacio="Elige…" />
        </Campo>
        <Campo etiqueta="Tipo">
          <Selector valor={f.tipo} onCambio={(v) => setF({ ...f, tipo: v })} opciones={TIPOS_COSTO} />
        </Campo>
        <Campo etiqueta="Fecha">
          <input type="date" value={f.fecha} max={hoyISO()} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
        </Campo>
        <CampoMonto etiqueta="Monto sin IVA" fechaFactura={f.fecha} valor={monto} onCambio={setMonto} />
        <Campo etiqueta="Proveedor">
          <input value={f.proveedor} onChange={(e) => setF({ ...f, proveedor: e.target.value })} />
        </Campo>
        <Campo etiqueta="N.º de factura">
          <input value={f.factura} onChange={(e) => setF({ ...f, factura: e.target.value })} />
        </Campo>
        {activo && <Medidores activo={activo} km={km} horas={horas} setKm={setKm} setHoras={setHoras} />}
      </div>
      <Campo etiqueta="Descripción">
        <input value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} placeholder="Ej.: Cambio de 2 inyectores" />
      </Campo>
      <div className="pila" style={{ gap: 6 }}>
        <div className="fila" role="group" aria-label="Naturaleza del gasto">
          <span className="chico sec">Este gasto es:</span>
          <button type="button" className={'chico' + (naturaleza === 'uso' ? ' primario' : '')} aria-pressed={naturaleza === 'uso'} onClick={() => setEleccion('uso')}>Por uso</button>
          <button type="button" className={'chico' + (naturaleza === 'fortuito' ? ' primario' : '')} aria-pressed={naturaleza === 'fortuito'} onClick={() => setEleccion('fortuito')}>Fortuito</button>
        </div>
        <span className="chico sec">
          {naturaleza === 'uso'
            ? 'Por uso: insumos, neumáticos, fluidos, filtros y lo que se gasta con el trabajo. Entra en el costo por km.'
            : 'Fortuito: un choque, un espejo roto, un robo… le pasaría igual a un camión nuevo o usado. Es real, pero va aparte y no entra en el costo por km.'}
          {!eleccion && reconocida.motivo && reconocida.naturaleza === 'fortuito' && <> <b>Lo reconocí como fortuito ({reconocida.motivo}).</b> Si no es así, toca "Por uso".</>}
          {!eleccion && reconocida.motivo && reconocida.naturaleza === 'uso' && <> <b>Por uso: {reconocida.motivo}.</b></>}
        </span>
      </div>
      <ErrorMsg error={error} />
    </Modal>
  )
}

// ------------------------------------------------------------
// Neumático nuevo
// ------------------------------------------------------------
const MAX_LOTE = 100

export function FormNeumatico({ neumatico, abierto, onCerrar }: { neumatico?: Neumatico; abierto: boolean; onCerrar: () => void }) {
  const { guardar, rol } = useEmpresa()
  const [f, setF] = useState(() => ({
    marca_fuego: neumatico?.marca_fuego ?? '',
    marca: neumatico?.marca ?? '',
    modelo: neumatico?.modelo ?? '',
    medida: neumatico?.medida ?? '',
    dot: neumatico?.dot ?? '',
    profundidad_inicial_mm: txt(neumatico?.profundidad_inicial_mm),
    presion_ideal_psi: txt(neumatico?.presion_ideal_psi),
    costo: txt(neumatico?.costo),
    fecha_compra: neumatico?.fecha_compra ?? '',
    notas: neumatico?.notas ?? '',
  }))
  const [cap, setCap] = useState(() => capacidadInicial(neumatico))
  // Compra de varios iguales: una sola carga (Andrea, 23/nov/2026)
  const [cantidad, setCantidad] = useState('1')
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const cant = neumatico ? 1 : Math.max(1, Math.floor(num(cantidad) ?? 1))
  const marcas = marcasParaLote(f.marca_fuego, cant)
  // Lo facturado por SAREGO lo cambia SAREGO hasta que el cliente lo recibe
  const bloqueado = neumatico?.estado === 'por_recibir' && rol !== 'sarego'

  return (
    <Modal
      abierto={abierto}
      titulo={neumatico ? `Neumático ${nombreNeumatico(neumatico)}` : 'Nuevo neumático'}
      onCerrar={onCerrar}
      pie={
        bloqueado ? undefined : (
          <Pie
            onCerrar={onCerrar}
            enviando={enviando}
            texto={cant > 1 ? `Guardar ${cant} neumáticos` : 'Guardar'}
            onGuardar={() =>
              void enviar(async () => {
                if (cant > MAX_LOTE) return `Se pueden cargar hasta ${MAX_LOTE} neumáticos de una vez.`
                // Al ingresar al inventario se piden la profundidad nueva y la
                // presión máxima: al montarlo ya no se preguntan (Andrea, 24/nov/2026)
                if (!neumatico && num(f.profundidad_inicial_mm) == null) return 'Anota la profundidad nueva (mm): es obligatoria al ingresar al inventario.'
                if (num(f.profundidad_inicial_mm) != null && !Number.isInteger(num(f.profundidad_inicial_mm))) return 'La profundidad nueva va en mm enteros, sin decimales.'
                if (!neumatico && num(cap.presionMax) == null) return 'Anota la presión máxima del costado (psi): es obligatoria al ingresar al inventario.'
                const comun: Partial<Neumatico> = {
                  ...(neumatico ?? { estado: 'inventario', activo_id: null, posicion: null, montado_at: null, km_montaje: null, horas_montaje: null }),
                  marca: f.marca.trim() || null,
                  modelo: f.modelo.trim() || null,
                  medida: f.medida.trim() || null,
                  dot: f.dot.trim() || null,
                  profundidad_inicial_mm: num(f.profundidad_inicial_mm),
                  presion_ideal_psi: num(f.presion_ideal_psi),
                  construccion: cap.construccion || null,
                  indice_carga: cap.modo === 'indice' ? cap.indice.trim() || null : null,
                  lonas: cap.modo === 'lonas' ? num(cap.lonas) : null,
                  presion_max_psi: num(cap.presionMax),
                  costo: num(f.costo),
                  fecha_compra: f.fecha_compra || null,
                  notas: f.notas.trim() || null,
                }
                for (const marca of marcas) await guardar('neumaticos', { ...comun, marca_fuego: marca })
              })
            }
          />
        )
      }
    >
      {neumatico && (
        <div className="fila chico">
          <span>Serial <b className="mono">{serialNeumatico(neumatico)}</b></span>
          {neumatico.estado === 'por_recibir' && <span className="pill alerta">Facturado por tu distribuidor, por recibir</span>}
        </div>
      )}
      {neumatico && !bloqueado && (neumatico.estado === 'inventario' || neumatico.estado === 'reparacion' || neumatico.estado === 'renovacion') && (
        <RenovarBanda neumatico={neumatico} onListo={onCerrar} />
      )}
      {bloqueado && <div className="aviso alerta">Este neumático viene en una factura de tu distribuidor. Recibe la factura en Neumáticos para pasarlo a tu inventario.</div>}
      <fieldset disabled={bloqueado} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} className="pila">
        <div className="grid grid-2">
          {!neumatico && (
            <Campo etiqueta="Cantidad (neumáticos iguales de la misma compra)">
              <input inputMode="numeric" value={cantidad} onChange={(e) => setCantidad(e.target.value.replace(/\D/g, ''))} />
            </Campo>
          )}
          <Campo etiqueta={cant > 1 ? 'Marca a fuego del primero (opcional)' : 'Marca a fuego (opcional)'}>
            <input value={f.marca_fuego} onChange={(e) => setF({ ...f, marca_fuego: e.target.value })} style={{ textTransform: 'uppercase' }} placeholder={cant > 1 ? 'Ej.: TG001' : undefined} />
          </Campo>
          {cant > 1 && (
            <div className="aviso chico ancho-completo">
              Se cargan {cant} neumáticos con los mismos datos, cada uno con su serial.{' '}
              {marcas[0] == null
                ? 'Sin marca a fuego.'
                : marcas[0] === marcas[cant - 1]
                  ? `Todos con la marca ${marcas[0]}.`
                  : `Marcas ${marcas[0]} a ${marcas[cant - 1]}.`}
            </div>
          )}
          <Campo etiqueta="DOT">
            <input value={f.dot} onChange={(e) => setF({ ...f, dot: e.target.value })} placeholder="Ej.: 3524 (semana 35 de 2024)" />
          </Campo>
          <Campo etiqueta="Marca">
            <input value={f.marca} onChange={(e) => setF({ ...f, marca: e.target.value })} />
          </Campo>
          <Campo etiqueta="Modelo / diseño">
            <input value={f.modelo} onChange={(e) => setF({ ...f, modelo: e.target.value })} />
          </Campo>
          <div className="ancho-completo">
            <MedidaYCapacidad valor={cap} onCambio={(c) => { setCap(c); setF({ ...f, medida: c.medida }) }} />
          </div>
          <Campo etiqueta={neumatico ? 'Profundidad nueva (mm)' : 'Profundidad nueva (mm, obligatoria)'}>
            <input inputMode="numeric" value={f.profundidad_inicial_mm} onChange={(e) => setF({ ...f, profundidad_inicial_mm: e.target.value })} />
          </Campo>
          <Campo etiqueta="Presión ideal (psi)">
            <input inputMode="decimal" value={f.presion_ideal_psi} onChange={(e) => setF({ ...f, presion_ideal_psi: e.target.value })} />
          </Campo>
          <Campo etiqueta={cant > 1 ? 'Costo por neumático (US$)' : 'Costo (US$)'} calc>
            <input inputMode="decimal" value={f.costo} onChange={(e) => setF({ ...f, costo: e.target.value })} />
          </Campo>
          <Campo etiqueta="Fecha de compra">
            <input type="date" value={f.fecha_compra} max={hoyISO()} onChange={(e) => setF({ ...f, fecha_compra: e.target.value })} />
          </Campo>
        </div>
        <Campo etiqueta="Notas">
          <input value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
        </Campo>
      </fieldset>
      <ErrorMsg error={error} />
    </Modal>
  )
}

/**
 * Renovar la banda (reencauche): el serial de la carcasa no cambia; se
 * suma una renovación y la profundidad de la banda nueva queda como la
 * última medida (así el inventario lo muestra como renovado).
 */
function RenovarBanda({ neumatico, onListo }: { neumatico: Neumatico; onListo: () => void }) {
  const { guardar, puedeEscribir } = useEmpresa()
  const [abierto, setAbierto] = useState(false)
  const [mm, setMm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const veces = neumatico.renovaciones ?? 0
  if (!puedeEscribir) return null
  if (!abierto) {
    return (
      <div className="fila chico">
        <span className="sec">{veces ? `Banda renovada ${veces} ${veces === 1 ? 'vez' : 'veces'}.` : 'Banda original.'}</span>
        <button className="chico" onClick={() => setAbierto(true)}>Registrar banda renovada (reencauche)</button>
      </div>
    )
  }
  const renovar = async () => {
    const p = num(mm)
    if (p == null) return setError('Anota la profundidad de la banda renovada.')
    try {
      await guardar('neumaticos', { ...neumatico, estado: 'inventario', renovaciones: veces + 1 })
      await guardar('movimientos', {
        neumatico_id: neumatico.id, tipo: 'reparacion', activo_id: null, posicion: null, posicion_anterior: null,
        fecha: hoyISO(), km: null, horas: null, profundidad_mm: p, motivo: `Banda renovada (${veces + 1}ª vez)`,
      })
      onListo()
    } catch (e) {
      setError(mensajeError(e))
    }
  }
  return (
    <div className="tarjeta pila" style={{ margin: 0 }}>
      <b>Banda renovada</b>
      <span className="sec chico">El serial {serialNeumatico(neumatico)} sigue siendo el de la carcasa. Queda en inventario como renovado.</span>
      <div className="fila">
        <input inputMode="decimal" placeholder="Profundidad de la banda renovada (mm)" value={mm} onChange={(e) => setMm(e.target.value)} style={{ maxWidth: 260 }} />
        <button className="primario" onClick={() => void renovar()}>Guardar renovación</button>
        <button onClick={() => setAbierto(false)}>Cancelar</button>
      </div>
      <ErrorMsg error={error} />
    </div>
  )
}

/**
 * Estado actual de un compartimiento al empezar a usar la app (Andrea,
 * 24/nov/2026): ningún vehículo arranca con el aceite recién cambiado.
 * Se anota qué fluido tiene y cuánto lleva desde su último cambio (o a
 * qué lectura fue), y queda como un cambio aproximado para calcular el
 * próximo.
 */
export function FormEstadoInicial({ activo, comp, onCerrar }: { activo: Activo; comp: Compartimiento; onCerrar: () => void }) {
  const { guardar } = useEmpresa()
  const u = activo.medidor === 'horas' ? 'horas' : 'km'
  const actual = u === 'km' ? activo.km_actual : activo.horas_actual
  const [fluido, setFluido] = useState({ producto: comp.producto ?? '', codigo: comp.producto_codigo ?? null as string | null })
  const [modo, setModo] = useState<'recorrido' | 'lectura'>('recorrido')
  const [valor, setValor] = useState('')
  const [fecha, setFecha] = useState('')
  const [cada, setCada] = useState(txt(u === 'km' ? comp.intervalo_km : comp.intervalo_horas))
  const { error, enviando, enviar } = useEnvio(onCerrar)
  const v = num(valor)
  const lecturaCambio = v == null ? null : modo === 'recorrido' ? (actual != null ? actual - v : null) : v

  return (
    <Modal
      abierto
      titulo={`Estado actual — ${COMPONENTES[comp.componente] ?? comp.componente} · ${activo.codigo}`}
      onCerrar={onCerrar}
      pie={
        <Pie
          onCerrar={onCerrar}
          enviando={enviando}
          onGuardar={() =>
            void enviar(async () => {
              if (!fluido.producto.trim()) return 'Elige el fluido que tiene ahora.'
              if (actual == null) return `Primero anota la lectura actual del ${u === 'km' ? 'odómetro' : 'horómetro'} del activo.`
              if (lecturaCambio == null) return `Anota cuántos ${u} lleva desde el último cambio, aunque sea aproximado.`
              if (lecturaCambio < 0 || lecturaCambio > actual) return `No cuadra con la lectura actual (${numero(actual)} ${u}).`
              await guardar('servicios', {
                activo_id: activo.id,
                compartimiento_id: comp.id,
                tipo: 'cambio',
                fecha: fecha || hoyISO(),
                km: u === 'km' ? lecturaCambio : null,
                horas: u === 'horas' ? lecturaCambio : null,
                producto: fluido.producto.trim(),
                producto_codigo: fluido.codigo,
                litros: null, filtros: null,
                costo_lubricante: 0, costo_filtros: 0, costo_mano_obra: 0, costo_otros: 0,
                notas: 'Estado inicial (aproximado): último cambio antes de usar la app',
              } as Partial<Servicio>)
              await guardar('compartimientos', {
                ...comp,
                producto: fluido.producto.trim(),
                producto_codigo: fluido.codigo,
                ...(u === 'km' ? { intervalo_km: num(cada) ?? comp.intervalo_km } : { intervalo_horas: num(cada) ?? comp.intervalo_horas }),
              })
            })
          }
        />
      }
    >
      <span className="sec chico">
        Queda como el último cambio (aproximado) para calcular cuándo toca el próximo. No suma costos.
      </span>
      <div className="campo">
        <span>Fluido que tiene ahora</span>
        <SelectorFluido valor={fluido} onCambio={setFluido} componente={comp.componente} />
      </div>
      <div className="fila">
        <label className="check"><input type="radio" checked={modo === 'recorrido'} onChange={() => setModo('recorrido')} /> Lleva unos … {u} desde el cambio</label>
        <label className="check"><input type="radio" checked={modo === 'lectura'} onChange={() => setModo('lectura')} /> Se cambió a los … {u}</label>
      </div>
      <div className="grid grid-2">
        <Campo etiqueta={modo === 'recorrido' ? `${u === 'km' ? 'Km' : 'Horas'} desde el último cambio (aprox.)` : `Lectura cuando se cambió (${u})`}>
          <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
        </Campo>
        <Campo etiqueta="Fecha aproximada del cambio (opcional)">
          <input type="date" value={fecha} max={hoyISO()} onChange={(e) => setFecha(e.target.value)} />
        </Campo>
        <Campo etiqueta={`Se cambia cada (${u})`}>
          <input inputMode="numeric" value={cada} onChange={(e) => setCada(e.target.value)} placeholder={u === 'km' ? 'Ej.: 10000' : 'Ej.: 250'} />
        </Campo>
      </div>
      {actual != null && lecturaCambio != null && num(cada) != null && actual - lecturaCambio >= num(cada)! && (
        <div className="aviso alerta chico">
          Ojo: lleva {numero(actual - lecturaCambio)} {u} y se cambia cada {numero(num(cada)!)} {u}, así que el cambio queda vencido desde hoy.
          Revisa que “desde el último cambio” no sea el intervalo.
        </div>
      )}
      {actual != null && lecturaCambio != null && lecturaCambio >= 0 && lecturaCambio <= actual && (
        <div className="aviso ok chico">
          Último cambio a los {numero(lecturaCambio)} {u} · lleva {numero(actual - lecturaCambio)} {u} con este fluido.
        </div>
      )}
      {actual == null && <div className="aviso alerta chico">Este activo no tiene lectura actual. Anótala primero con “Nueva lectura”.</div>}
      <ErrorMsg error={error} />
    </Modal>
  )
}
