// Valorización del trabajo para contabilidad (Andrea, 2/ene/2027; separacion/cuidalo/0010).
// Cada orden de servicio (una hoja) se valoriza con:
//  · los materiales que ya tienen costo en sus servicios (lubricante y filtros del inventario
//    a costo promedio, o la compra puntual);
//  · la mano de obra y otros gastos que la oficina especifica con el analista: son gastos
//    (flota_costos) ligados a la orden, así entran solos en el costo por km y el informe.
// La app no calcula la mano de obra: la anota la oficina.
import type { Activo, Costo, Datos, Orden, Servicio, Sitio } from './tipos'
import { CUENTA_DE_COMPONENTE, totalServicio } from './calculos'
import { COMPONENTES, CUENTAS, TIPOS_SERVICIO, esGrasa, etiqueta } from './catalogos'
import { textoOrden } from './ordenes'

export type Clase = 'material' | 'mano_obra' | 'otro'
export const CLASES: Record<Clase, string> = { material: 'Materiales', mano_obra: 'Mano de obra', otro: 'Otros' }

export interface Linea {
  clase: Clase
  descripcion: string
  cuenta: string
  monto: number
  /** De dónde sale: el servicio (no se edita aquí) o un gasto de la orden */
  origen: 'servicio' | 'gasto'
  id: string
}

export interface Valorizacion {
  orden: Orden
  activo: Activo | null
  sitio: Sitio | null
  lineas: Linea[]
  /** Trabajos hechos, para leer la orden (servicios y movimientos de cauchos) */
  trabajos: string[]
  materiales: number
  manoObra: number
  otros: number
  total: number
  valorizada: boolean
}

type D = Pick<Datos, 'activos' | 'sitios' | 'servicios' | 'movimientos' | 'costos' | 'compartimientos' | 'neumaticos'>

const redondear = (n: number) => Math.round(n * 100) / 100

function cuentaDelServicio(s: Servicio, d: D): string {
  const comp = s.compartimiento_id ? d.compartimientos.find((c) => c.id === s.compartimiento_id) : null
  return comp ? CUENTA_DE_COMPONENTE[comp.componente] ?? 'motor' : s.tipo === 'engrase' ? 'engrase' : 'motor'
}

export const claseDeGasto = (c: Pick<Costo, 'tipo'>): Clase => (c.tipo === 'mano_obra' || c.tipo === 'servicio' ? 'mano_obra' : c.tipo === 'repuesto' ? 'material' : 'otro')

const MOVIMIENTOS: Record<string, string> = { montaje: 'Montaje', desmontaje: 'Desmontaje', rotacion: 'Rotación', reparacion: 'Reparación', renovacion: 'Envío a renovación', desecho: 'Desecho' }

export function valorizar(o: Orden, d: D): Valorizacion {
  const activo = d.activos.find((a) => a.id === o.activo_id) ?? null
  const sitioId = o.valorizada_at ? o.sitio_id : activo?.sitio_id
  const sitio = sitioId ? d.sitios.find((s) => s.id === sitioId) ?? null : null
  const lineas: Linea[] = []
  const trabajos: string[] = []
  for (const s of d.servicios.filter((x) => x.orden_id === o.id)) {
    const comp = s.compartimiento_id ? d.compartimientos.find((c) => c.id === s.compartimiento_id) : null
    const cant = s.litros ? `${String(s.litros).replace('.', ',')} ${esGrasa(comp?.componente, s.tipo) ? 'Kg' : 'Lt'}` : ''
    const que = [etiqueta(TIPOS_SERVICIO, s.tipo), comp ? etiqueta(COMPONENTES, comp.componente).toLowerCase() : ''].filter(Boolean).join(' · ')
    trabajos.push(que + (s.producto ? ` (${s.producto}${cant ? ', ' + cant : ''})` : ''))
    const cuenta = cuentaDelServicio(s, d)
    const poner = (clase: Clase, descripcion: string, monto: number, sufijo: string) => {
      if (monto) lineas.push({ clase, descripcion, cuenta, monto: redondear(monto), origen: 'servicio', id: s.id + sufijo })
    }
    poner('material', (s.producto ?? 'Lubricante') + (cant ? ' · ' + cant : ''), s.costo_lubricante || 0, ':l')
    poner('material', 'Filtros' + (s.filtros ? ': ' + s.filtros : ''), s.costo_filtros || 0, ':f')
    poner('mano_obra', 'Mano de obra del servicio: ' + que, s.costo_mano_obra || 0, ':m')
    poner('otro', 'Otros del servicio: ' + que, s.costo_otros || 0, ':o')
    // Si el servicio trae solo el total (columna calculada), que no se pierda.
    const sumado = (s.costo_lubricante || 0) + (s.costo_filtros || 0) + (s.costo_mano_obra || 0) + (s.costo_otros || 0)
    const total = totalServicio(s)
    if (!sumado && total) poner('material', que, total, ':t')
  }
  for (const m of d.movimientos.filter((x) => x.orden_id === o.id)) {
    const n = d.neumaticos.find((x) => x.id === m.neumatico_id)
    const pos = m.tipo === 'rotacion' && m.posicion_anterior ? `${m.posicion_anterior} → ${m.posicion}` : m.posicion ?? m.posicion_anterior ?? ''
    trabajos.push(`${MOVIMIENTOS[m.tipo] ?? m.tipo} de caucho${n?.numero ? ' N.º ' + n.numero : ''}${pos ? ' · ' + pos : ''}`)
  }
  for (const c of d.costos.filter((x) => x.orden_id === o.id)) {
    lineas.push({ clase: claseDeGasto(c), descripcion: c.descripcion + (c.proveedor ? ` (${c.proveedor})` : ''), cuenta: c.cuenta, monto: redondear(c.monto), origen: 'gasto', id: c.id })
  }
  const suma = (k: Clase) => redondear(lineas.filter((l) => l.clase === k).reduce((t, l) => t + l.monto, 0))
  const materiales = suma('material')
  const manoObra = suma('mano_obra')
  const otros = suma('otro')
  return { orden: o, activo, sitio, lineas, trabajos, materiales, manoObra, otros, total: redondear(materiales + manoObra + otros), valorizada: !!o.valorizada_at }
}

/** Cuenta que se propone para la mano de obra: la que más pesa en la orden; con solo cauchos, neumáticos. */
export function cuentaSugerida(v: Valorizacion): string {
  const peso = new Map<string, number>()
  for (const l of v.lineas) peso.set(l.cuenta, (peso.get(l.cuenta) ?? 0) + l.monto)
  const mayor = [...peso.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (mayor) return mayor
  return v.trabajos.some((t) => t.includes('caucho')) ? 'neumaticos_rines' : 'motor'
}

export function ordenesDelPeriodo(d: D & Pick<Datos, 'ordenes'>, desde: string, hasta: string): Valorizacion[] {
  return d.ordenes
    .filter((o) => o.fecha >= desde && o.fecha <= hasta)
    .map((o) => valorizar(o, d))
    .sort((a, b) => b.orden.fecha.localeCompare(a.orden.fecha) || (b.orden.numero ?? 0) - (a.orden.numero ?? 0))
}

export interface FilaCentro {
  centro: string
  codigo: string
  cuenta: string
  materiales: number
  manoObra: number
  otros: number
  total: number
}

/** Resumen por centro de costo y cuenta, solo de las órdenes valorizadas. */
export function resumenContable(lista: Valorizacion[]): FilaCentro[] {
  const mapa = new Map<string, FilaCentro>()
  for (const v of lista.filter((x) => x.valorizada)) {
    for (const l of v.lineas) {
      const centro = v.sitio?.nombre ?? 'Sin campamento'
      const k = centro + '|' + l.cuenta
      const f = mapa.get(k) ?? { centro, codigo: v.sitio?.centro_costo ?? '', cuenta: l.cuenta, materiales: 0, manoObra: 0, otros: 0, total: 0 }
      if (l.clase === 'material') f.materiales += l.monto
      else if (l.clase === 'mano_obra') f.manoObra += l.monto
      else f.otros += l.monto
      f.total += l.monto
      mapa.set(k, f)
    }
  }
  return [...mapa.values()]
    .map((f) => ({ ...f, materiales: redondear(f.materiales), manoObra: redondear(f.manoObra), otros: redondear(f.otros), total: redondear(f.total) }))
    .sort((a, b) => a.centro.localeCompare(b.centro) || b.total - a.total)
}

const celda = (v: string | number) => {
  const t = typeof v === 'number' ? v.toFixed(2).replace('.', ',') : v
  return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

/** CSV para contabilidad (separado por punto y coma, coma decimal, como lo abre Excel en Venezuela). */
export function csvContable(lista: Valorizacion[]): string {
  const filas: (string | number)[][] = [['Fecha', 'Orden', 'Hoja', 'Activo', 'Centro de costo', 'Código contable', 'Cuenta', 'Tipo', 'Descripción', 'Monto US$']]
  for (const v of lista.filter((x) => x.valorizada)) {
    for (const l of v.lineas) {
      filas.push([v.orden.fecha, textoOrden(v.orden), v.orden.externa ?? '', v.activo?.codigo ?? '', v.sitio?.nombre ?? 'Sin campamento', v.sitio?.centro_costo ?? '', etiqueta(CUENTAS, l.cuenta), CLASES[l.clase], l.descripcion, l.monto])
    }
  }
  return '\ufeff' + filas.map((f) => f.map(celda).join(';')).join('\r\n') + '\r\n'
}
