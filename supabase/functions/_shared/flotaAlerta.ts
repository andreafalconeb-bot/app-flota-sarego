// Aviso por correo de una emergencia de Cuídalo IA (Flota) a los
// administradores de la empresa (Andrea, 31/dic/2026). Lo usan flota-alerta
// (botones del chofer y posible choque) y flota-gps (SOS de Traccar).
// No nombra al distribuidor: el producto es Cuídalo IA.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { enviarCorreoFlota, FLOTA_NOMBRE, FLOTA_URL } from './flotaMarca.ts'

const APP = FLOTA_URL

export const TIPOS_ALERTA: Record<string, string> = {
  accidente: 'Accidente',
  medica: 'Emergencia médica',
  averia: 'Avería',
  neumatico: 'Neumático',
  robo: 'Robo o asalto',
  sos: 'SOS',
  choque: 'Posible choque',
  velocidad: 'Exceso de velocidad',
}
/** Las que van por correo (lo demás queda solo en la app). */
export const POR_CORREO = ['accidente', 'medica', 'averia', 'neumatico', 'robo', 'sos', 'choque', 'velocidad']

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

export async function avisarPorCorreo(db: SupabaseClient, alertaId: string): Promise<void> {
  const { data: a } = await db.from('flota_alertas')
    .select('id, empresa_id, tipo, estado, ts, lat, lng, correo_enviado_at, activo_id, conductor_id, detalle')
    .eq('id', alertaId).maybeSingle()
  if (!a || a.estado !== 'abierta' || a.correo_enviado_at || !POR_CORREO.includes(a.tipo)) return
  const [{ data: correos }, { data: act }, { data: con }, { data: emp }] = await Promise.all([
    db.rpc('flota_correos_alerta', { p_empresa: a.empresa_id }),
    a.activo_id ? db.from('flota_activos').select('codigo, placa').eq('id', a.activo_id).maybeSingle() : Promise.resolve({ data: null }),
    a.conductor_id ? db.from('flota_conductores').select('nombre, telefono').eq('id', a.conductor_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from('flota_empresas').select('nombre').eq('id', a.empresa_id).maybeSingle(),
  ])
  const destinos = ((correos ?? []) as { email: string }[]).map((c) => c.email).filter(Boolean)
  if (!destinos.length) return
  const tipo = TIPOS_ALERTA[a.tipo] ?? a.tipo
  const hora = new Date(a.ts).toLocaleString('es-VE', { timeZone: 'America/Caracas', dateStyle: 'short', timeStyle: 'short' })
  const mapa = a.lat != null && a.lng != null ? `https://www.google.com/maps?q=${a.lat},${a.lng}` : null
  const vehiculo = act ? `${act.codigo}${act.placa ? ` (${act.placa})` : ''}` : 'sin vehículo asignado'
  const chofer = con ? `${con.nombre}${con.telefono ? ` · ${con.telefono}` : ''}` : '—'
  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:520px">
      <h2 style="color:#c62828;margin:0 0 8px">🚨 ${esc(tipo)}</h2>
      <p style="margin:4px 0"><b>Vehículo:</b> ${esc(vehiculo)}</p>
      <p style="margin:4px 0"><b>Conductor:</b> ${esc(chofer)}</p>
      <p style="margin:4px 0"><b>Hora:</b> ${esc(hora)}</p>
      ${a.tipo === 'velocidad' && a.detalle ? `<p style="margin:4px 0"><b>Velocidad:</b> ${esc(String(a.detalle.velocidad_kmh))} km/h durante ${esc(String(a.detalle.segundos))} s (límite ${esc(String(a.detalle.limite_kmh))} km/h, se permiten ${esc(String(a.detalle.tolerancia_seg))} s para adelantar). El punto del mapa es donde empezó a excederse.</p>` : ''}
      ${mapa ? `<p style="margin:12px 0"><a href="${mapa}" style="background:#c62828;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Ver ubicación en el mapa</a></p>` : '<p>Sin ubicación.</p>'}
      <p style="margin:12px 0"><a href="${APP}/e/${a.empresa_id}/mapa">Abrir ${FLOTA_NOMBRE}</a> para atenderla.</p>
      <p style="color:#666;font-size:12px">${esc(emp?.nombre ?? '')} · Aviso automático de ${FLOTA_NOMBRE}.</p>
    </div>`
  // Uno por destinatario: así nadie ve el correo de los demás
  const res = await Promise.all(destinos.map((to) => enviarCorreoFlota({ to, subject: `🚨 ${tipo} — ${vehiculo}`, html })))
  if (res.some((r) => r.ok)) await db.from('flota_alertas').update({ correo_enviado_at: new Date().toISOString() }).eq('id', a.id)
  for (const r of res) if (!r.ok) console.error('correo de alerta', r.error)
}
