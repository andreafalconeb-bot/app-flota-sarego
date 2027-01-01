// Correo del resumen semanal de Cuídalo IA. Arriba lo que ordenó la IA; abajo la
// agenda tal como la calcula la app (sirve aunque la IA falle). No nombra al
// distribuidor.
import { FLOTA_NOMBRE, FLOTA_URL } from '../_shared/flotaMarca.ts'

export interface Prioridad { cuando: 'hoy' | 'esta_semana' | 'proximas_semanas'; titulo: string; detalle: string; accion: string }
export interface ResumenIA { titular: string; prioridades: Prioridad[]; bien: string; falta_cargar: string }

// deno-lint-ignore no-explicit-any
type Hechos = any

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fecha = (f: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f ?? '')
  return m ? `${Number(m[3])} ${MESES[Number(m[2]) - 1]}` : esc(f)
}
const usd = (n: number | null | undefined) => (n == null ? '—' : `US$ ${Number(n).toLocaleString('es-VE', { maximumFractionDigits: 0 })}`)
const num = (n: number | null | undefined) => (n == null ? '—' : Number(n).toLocaleString('es-VE', { maximumFractionDigits: 1 }))

export const CUANDO: Record<Prioridad['cuando'], string> = { hoy: 'Hoy', esta_semana: 'Esta semana', proximas_semanas: 'Próximas semanas' }
const COLOR: Record<Prioridad['cuando'], string> = { hoy: '#c62828', esta_semana: '#ef6c00', proximas_semanas: '#1565c0' }

const th = 'style="text-align:left;padding:4px 6px;border-bottom:1px solid #ddd;font-size:12px;color:#555"'
const td = 'style="padding:4px 6px;border-bottom:1px solid #eee;font-size:13px"'

function tabla(titulo: string, cab: string[], filas: string[][], max = 15): string {
  if (!filas.length) return ''
  const resto = filas.length > max ? `<p style="font-size:12px;color:#666;margin:4px 0">… y ${filas.length - max} más en la app.</p>` : ''
  return `<h3 style="margin:18px 0 6px;font-size:15px">${esc(titulo)}</h3>
    <table cellspacing="0" style="border-collapse:collapse;width:100%">
      <tr>${cab.map((c) => `<th ${th}>${esc(c)}</th>`).join('')}</tr>
      ${filas.slice(0, max).map((f) => `<tr>${f.map((c) => `<td ${td}>${c}</td>`).join('')}</tr>`).join('')}
    </table>${resto}`
}

/** Cuántas cosas hay que atender (para el asunto). */
export function cuantas(h: Hechos): number {
  return (h.emergencias_abiertas?.length ?? 0) + (h.agenda?.vencidos?.length ?? 0) + (h.agenda?.d7?.length ?? 0) +
    (h.neumaticos?.al_remanente?.filter((x: { fecha: string }) => x.fecha <= masDias(h.fecha, 7)).length ?? 0) + (h.lecturas_atrasadas?.length ?? 0)
}
function masDias(hoy: string, n: number) {
  return new Date(new Date(hoy + 'T12:00:00').getTime() + n * 86_400_000).toISOString().slice(0, 10)
}

export function htmlResumen(p: { empresa: string; empresaId: string; hechos: Hechos; resumen: ResumenIA | null }): string {
  const h = p.hechos
  const a = h.agenda ?? { vencidos: [], d7: [], d15: [], d30: [] }
  const filaAgenda = (x: Hechos) => [esc(x.activo), esc(x.que), esc(x.producto), fecha(x.fecha), x.cantidad != null ? `${num(x.cantidad)} ${esc(x.unidad)}` : '—', usd(x.costo_usd)]
  const cabAgenda = ['Activo', 'Qué', 'Producto', 'Fecha', 'Cantidad', 'Costo']

  const ia = p.resumen
    ? `<p style="font-size:16px;margin:8px 0 12px"><b>${esc(p.resumen.titular)}</b></p>
       ${(['hoy', 'esta_semana', 'proximas_semanas'] as const).map((c) => {
         const ps = p.resumen!.prioridades.filter((x) => x.cuando === c)
         if (!ps.length) return ''
         return `<h3 style="margin:14px 0 6px;font-size:14px;color:${COLOR[c]}">${CUANDO[c]}</h3>
           ${ps.map((x) => `<div style="border-left:3px solid ${COLOR[c]};padding:4px 10px;margin:6px 0">
             <div style="font-weight:600">${esc(x.titulo)}</div>
             <div style="font-size:13px;color:#333">${esc(x.detalle)}</div>
             <div style="font-size:13px;margin-top:2px">👉 ${esc(x.accion)}</div></div>`).join('')}`
       }).join('')}
       ${p.resumen.bien ? `<p style="font-size:13px;margin:12px 0 4px">✅ ${esc(p.resumen.bien)}</p>` : ''}
       ${p.resumen.falta_cargar ? `<p style="font-size:13px;margin:4px 0">📝 ${esc(p.resumen.falta_cargar)}</p>` : ''}
       <p style="font-size:11px;color:#777;margin:8px 0 0">Lo ordenó la inteligencia artificial con los datos de la app; las cifras salen de los cálculos de ${FLOTA_NOMBRE}. Es orientativo: la decisión es de tu empresa.</p>`
    : `<p style="font-size:13px;color:#666">Esta semana el resumen va sin la parte de la inteligencia artificial. Abajo está la agenda tal como la calcula la app.</p>`

  const emergencias = tabla('🚨 Emergencias sin atender', ['Tipo', 'Vehículo', 'Desde'], (h.emergencias_abiertas ?? []).map((x: Hechos) => [esc(x.tipo), esc(x.activo), fecha(x.desde)]))
  const neum = h.neumaticos ?? { al_remanente: [], comprar: [] }
  const cuerpo = [
    emergencias,
    tabla('Cambios vencidos o para hoy', cabAgenda, a.vencidos.map(filaAgenda)),
    tabla('Próximos 7 días', cabAgenda, a.d7.map(filaAgenda)),
    tabla('De 8 a 15 días', cabAgenda, a.d15.map(filaAgenda)),
    tabla('De 16 a 30 días', cabAgenda, a.d30.map(filaAgenda)),
    tabla('Neumáticos que llegan a 1,5 mm (30 días)', ['Activo', 'Posición', 'Medida', 'Fecha'], neum.al_remanente.map((x: Hechos) => [esc(x.activo), esc(x.posicion), esc(x.medida), fecha(x.fecha)])),
    tabla('Neumáticos por comprar', ['Medida', 'Hacen falta', 'En inventario', 'Comprar'], neum.comprar.map((x: Hechos) => [esc(x.medida), num(x.necesarios), num(x.en_inventario), `<b>${num(x.faltan)}</b>`])),
    tabla('Lubricantes y fluidos por comprar (30 días)', ['Producto', 'Hace falta', 'Hay', 'Comprar'], (h.comprar_fluidos ?? []).map((x: Hechos) => [esc(x.producto), `${num(x.hace_falta)} ${esc(x.unidad)}`, num(x.hay), `<b>${num(x.comprar)}</b>`])),
    tabla('Lecturas atrasadas', ['Activo', 'Días sin lectura'], (h.lecturas_atrasadas ?? []).map((x: Hechos) => [esc(x.activo), x.dias_sin_lectura == null ? 'nunca' : num(x.dias_sin_lectura)])),
  ].join('')

  const enlace = `${FLOTA_URL}/e/${p.empresaId}/semanal`
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:640px;color:#222">
    <div style="font-size:12px;color:#666">${FLOTA_NOMBRE} · Resumen semanal · ${fecha(h.fecha)}</div>
    <h2 style="margin:4px 0 8px">${esc(p.empresa)}</h2>
    ${ia}
    ${cuerpo || '<p>No hay cambios ni compras para los próximos 30 días.</p>'}
    ${h.costo_cambios_30d_usd != null ? `<p style="font-size:13px;margin:12px 0">Costo estimado de los cambios de los próximos 30 días: <b>${usd(h.costo_cambios_30d_usd)}</b> (solo los que tienen precio anotado).</p>` : ''}
    <p style="margin:18px 0"><a href="${enlace}" style="background:#1565c0;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Abrir ${FLOTA_NOMBRE}</a></p>
    <p style="color:#777;font-size:11px">Te llega porque administras ${esc(p.empresa)} en ${FLOTA_NOMBRE} o un administrador agregó tu correo. Se apaga en la app, en Resumen semanal.</p>
  </div>`
}
