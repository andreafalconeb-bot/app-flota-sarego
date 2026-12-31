// Órdenes de servicio (Andrea, 31/dic/2026; migración 0188). Una orden es global
// del activo: puede llevar varios fluidos y cambios de cauchos. Tiene su número
// interno (lo pone la base) y, si hay hoja de servicio numerada, el externo, que
// no se repite y es de un solo activo.
import type { Datos, Orden } from './tipos'

export const normalizarOrden = (s: string | null | undefined) => (s ?? '').trim().replace(/\s+/g, ' ').toUpperCase()

/** "OS-12", o "OS por numerar" mientras no ha subido a la nube. */
export const textoOrden = (o: Orden | null | undefined) => (!o ? '' : o.numero ? `OS-${o.numero}` : 'OS por numerar')

/** "OS-12 · hoja 004512" */
export const etiquetaOrden = (o: Orden | null | undefined) => (!o ? '' : [textoOrden(o), o.externa ? `hoja ${o.externa}` : ''].filter(Boolean).join(' · '))

export function ordenDe(d: Pick<Datos, 'ordenes'>, id: string | null | undefined): Orden | null {
  return id ? d.ordenes.find((o) => o.id === id) ?? null : null
}

/** Cuántos registros (servicios de fluidos y movimientos de cauchos) tiene la orden. */
export function registrosDeOrden(d: Pick<Datos, 'servicios' | 'movimientos'>, id: string): number {
  return d.servicios.filter((s) => s.orden_id === id).length + d.movimientos.filter((m) => m.orden_id === id).length
}

/**
 * A qué orden va un registro nuevo del activo:
 *  · con hoja de servicio: la orden que ya tiene esa hoja (error si es de otro activo);
 *  · sin hoja: la orden sin hoja del mismo activo y el mismo día, si existe.
 * `orden` null = se crea una nueva.
 */
export function resolverOrden(d: Pick<Datos, 'ordenes' | 'activos'>, activoId: string, fecha: string, externa: string): { orden: Orden | null; error?: string } {
  const ext = normalizarOrden(externa)
  if (ext) {
    const o = d.ordenes.find((x) => normalizarOrden(x.externa) === ext)
    if (o && o.activo_id !== activoId) {
      const otro = d.activos.find((a) => a.id === o.activo_id)?.codigo ?? 'otro activo'
      return { orden: null, error: `La hoja ${ext} ya está usada en ${otro} (${textoOrden(o)}). Una hoja de servicio es de un solo activo y no se repite.` }
    }
    return { orden: o ?? null }
  }
  return { orden: d.ordenes.find((x) => x.activo_id === activoId && x.fecha === fecha && !x.externa) ?? null }
}

/** Hoja de servicio de hoy del activo, para no escribirla otra vez en cada registro. */
export function hojaDelDia(d: Pick<Datos, 'ordenes'>, activoId: string, fecha: string): string {
  const o = d.ordenes
    .filter((x) => x.activo_id === activoId && x.fecha === fecha && x.externa)
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0]
  return o?.externa ?? ''
}

/** Devuelve el id de la orden (la crea si hace falta). Lanza el error si la hoja no sirve. */
export async function asegurarOrden(
  d: Pick<Datos, 'ordenes' | 'activos'>,
  guardar: (c: 'ordenes', fila: Partial<Orden>) => Promise<string>,
  activoId: string,
  fecha: string,
  externa: string,
): Promise<string> {
  const r = resolverOrden(d, activoId, fecha, externa)
  if (r.error) throw new Error(r.error)
  if (r.orden) return r.orden.id
  return guardar('ordenes', { activo_id: activoId, fecha, externa: normalizarOrden(externa) || null, notas: null })
}
