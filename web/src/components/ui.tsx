import { useCallback, useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes } from 'react'
import { esOperacion, evaluarExpresion } from '../lib/calculos'
import type { ClaveAyuda } from '../lib/ayuda'
import { PanelAyuda } from './ayuda'

export function Pill({ tono, children }: { tono?: 'acento' | 'ok' | 'alerta' | 'critico' | 'ambar'; children: ReactNode }) {
  return <span className={'pill' + (tono ? ' ' + tono : '')}>{children}</span>
}

export function Cargando() {
  return <div className="vacio">Cargando…</div>
}

export function Vacio({ children }: { children: ReactNode }) {
  return <div className="vacio">{children}</div>
}

export function ErrorMsg({ error }: { error: string | null | undefined }) {
  if (!error) return null
  return <div className="aviso error" role="alert">{sinMarcaDistribuidor(error)}</div>
}

export function Modal({ abierto, titulo, onCerrar, children, pie, ancho, ayuda }: {
  ancho?: 'grande'
  /** Panel "¿Cómo se hace?" arriba del contenido (lib/ayuda.ts) */
  ayuda?: ClaveAyuda
  abierto: boolean
  titulo: string
  onCerrar: () => void
  children: ReactNode
  pie?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierto && !d.open) d.showModal()
    if (!abierto && d.open) d.close()
  }, [abierto])
  return (
    <dialog ref={ref} className={'modal' + (ancho ? ' ' + ancho : '')} onClose={onCerrar} onCancel={onCerrar}>
      {abierto && (
        <>
          <div className="modal-cab">
            <h2>{titulo}</h2>
            <button className="chico" onClick={onCerrar} aria-label="Cerrar">✕</button>
          </div>
          <div className="modal-cuerpo">{ayuda && <PanelAyuda clave={ayuda} />}{children}</div>
          {pie && <div className="modal-pie">{pie}</div>}
        </>
      )}
    </dialog>
  )
}

export function Campo({ etiqueta, children, calc }: { etiqueta: string; children: ReactNode; calc?: boolean }) {
  return (
    <label className="campo">
      <span>{etiqueta}{calc && <> <AyudaCalculo /></>}</span>
      {children}
    </label>
  )
}

/** Texto de la nota de operaciones en los campos numéricos. */
export const NOTA_CALCULO = 'Admite operaciones, como en Excel: 350/1,16*0,4 · (100+50)*2 · =120+35. Al salir del campo queda el resultado.'

/**
 * Ícono junto al título de un campo de costo: al pasar el mouse (o
 * tocarlo, en tablet) muestra que el campo admite operaciones.
 */
export function AyudaCalculo() {
  return <Ayuda texto={NOTA_CALCULO} icono="±×÷" />
}

/** Ícono con una nota que se lee al pasar el mouse o tocarlo. */
export function Ayuda({ texto, icono = 'ⓘ' }: { texto: string; icono?: string }) {
  return (
    <span className="ayuda-calc" tabIndex={0} role="note" aria-label={texto} data-ayuda={texto} onClick={(e) => e.preventDefault()}>
      {icono}
    </span>
  )
}

export function Selector({ valor, onCambio, opciones, vacio, id }: {
  valor: string | null | undefined
  onCambio: (v: string) => void
  opciones: Record<string, string>
  vacio?: string
  id?: string
}) {
  return (
    <select id={id} value={valor ?? ''} onChange={(e) => onCambio(e.target.value)}>
      {vacio !== undefined && <option value="">{vacio}</option>}
      {Object.entries(opciones).map(([k, v]) => (
        <option key={k} value={k}>{v}</option>
      ))}
    </select>
  )
}

/** Carga asíncrona con estado de error/cargando y recarga manual. */
export function useCarga<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [datos, setDatos] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const f = useCallback(fn, deps)
  const recargar = useCallback(async () => {
    setError(null)
    try {
      setDatos(await f())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCargando(false)
    }
  }, [f])
  useEffect(() => {
    setCargando(true)
    void recargar()
  }, [recargar])
  return { datos, error, cargando, recargar, setDatos }
}

export function mensajeError(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  return sinMarcaDistribuidor(enEspanol(m))
}

/** Los errores de conexión de Supabase vienen en inglés. */
function enEspanol(m: string): string {
  if (/Failed to send a request to the Edge Function|Failed to fetch|NetworkError|Load failed/i.test(m)) return 'No hubo respuesta a tiempo o se cortó la conexión. Revisa tu internet y prueba de nuevo.'
  if (/Edge Function returned a non-2xx status code/i.test(m)) return 'El servidor no pudo completar el pedido. Prueba de nuevo en un rato.'
  return m
}

/**
 * La app se llama Cuídalo IA y no nombra al distribuidor (Andrea, 31/dic/2026).
 * Algunos mensajes de la base todavía lo nombran: aquí se cambian por
 * "tu distribuidor" antes de mostrarlos.
 */
export function sinMarcaDistribuidor(m: string): string {
  return m
    .replace(/Flota SAREGO|EnMarcha/g, 'Cuídalo IA')
    .replace(/(ingeniero|personal) de SAREGO/g, '$1 de tu distribuidor')
    .replace(/tu (ingeniero|personal) de tu distribuidor/g, 'tu distribuidor')
    .replace(/(?:Pídele|pídele) a SAREGO/g, (x) => x.replace('SAREGO', 'tu distribuidor'))
    .replace(/\b(a|de) SAREGO/g, (_x, p: string) => (p === 'a' ? 'a tu distribuidor' : 'de tu distribuidor'))
    .replace(/\bSAREGO\b/g, 'tu distribuidor')
}

/** Convierte el texto de un input numérico en número o null. */
/**
 * Número de un campo de texto. También acepta operaciones, como en una
 * hoja de cálculo ("+350/1.16*.4"): se guarda el resultado.
 */
export function num(v: string): number | null {
  // "50%" o "50 %" es 50: el símbolo de porcentaje no cambia el número
  v = v.replace(/\s*%\s*$/, '')
  if (v.trim() === '') return null
  if (esOperacion(v)) return evaluarExpresion(v)
  const n = Number(v.trim().replace(/^[=+]/, '').replace(',', '.'))
  return isNaN(n) ? null : n
}

/** Debajo de un campo con una operación: el resultado, o que no se entiende. */
export function ResultadoCalculo({ texto, prefijo = '' }: { texto: string; prefijo?: string }) {
  if (!texto.trim() || !esOperacion(texto)) return null
  const r = evaluarExpresion(texto)
  return (
    <span className="chico" style={{ color: r == null ? 'var(--critico)' : 'var(--texto-2)' }} role="status">
      {r == null ? 'No entiendo la operación' : `= ${prefijo}${new Intl.NumberFormat('es-VE', { maximumFractionDigits: 2, minimumFractionDigits: 2 }).format(r)}`}
    </span>
  )
}

export function Metrica({ valor, etiqueta, tono }: { valor: ReactNode; etiqueta: string; tono?: 'alerta' | 'critico' }) {
  return (
    <div className={'metrica' + (tono ? ' ' + tono : '')}>
      <div className="v">{valor}</div>
      <div className="e">{etiqueta}</div>
    </div>
  )
}

/** Recuadro que se muestra en lugar de una función de la versión pago. */
export function SoloPago({ que }: { que: string }) {
  return (
    <div className="tarjeta pila" style={{ borderStyle: 'dashed' }}>
      <b>{que} es de la versión completa</b>
      <span className="sec chico">
        La versión completa de Cuídalo IA puede venir como beneficio de tu distribuidor; también se puede contratar
        mensualmente. Pídesela a tu distribuidor.
      </span>
    </div>
  )
}

/**
 * Al salir de un campo numérico con una operación ("+350/1.16*.4"), el
 * campo queda con el resultado (Andrea, 30/nov/2026). Vale para todos los
 * campos con teclado decimal de la app; se instala una vez en main.tsx.
 */
export function instalarCalculoAlSalir() {
  const escribir = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  document.addEventListener('focusout', (e) => {
    const el = e.target
    if (!(el instanceof HTMLInputElement) || el.inputMode !== 'decimal' || !esOperacion(el.value)) return
    const r = evaluarExpresion(el.value)
    if (r == null) return
    // Hasta 4 decimales: alcanza para montos y para la tasa BCV
    escribir.call(el, String(Math.round(r * 10000) / 10000))
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

/** Campo de contraseña con el ojo para ver lo que se escribió. */
export function CampoClave(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [ver, setVer] = useState(false)
  return (
    <span className="campo-clave">
      <input {...props} type={ver ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="ojo" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar contraseña' : 'Ver contraseña'} title={ver ? 'Ocultar contraseña' : 'Ver contraseña'}>
        {ver ? '🙈' : '👁'}
      </button>
    </span>
  )
}
