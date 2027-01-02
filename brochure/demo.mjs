// Flota ficticia "Transportes Demo Andina" para las capturas del brochure. Nada de esto es real.
import { randomUUID } from 'node:crypto'
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const E = '00000000-0000-4000-8000-00000000e001'
const U = '00000000-0000-4000-8000-0000000000a1'
const hoy = new Date('2027-01-04T14:00:00Z')
const dia = (n) => new Date(hoy.getTime() - n * 864e5).toISOString().slice(0, 10)
const ts = (n) => new Date(hoy.getTime() - n * 864e5).toISOString()
const base = (o) => ({ id: randomUUID(), empresa_id: E, created_at: ts(200), ...o })
export const empresa = { id: E, nombre: 'Transportes Demo Andina', rif: 'J-00000000-0', telefono: null, direccion: 'Valencia, Carabobo', sucursal: null, plan: 'pago', max_activos: 50, dias_bloqueo: 30, dias_aviso: 7, ultima_sincronizacion_at: ts(0), ingeniero_id: null, limite_kmh: 90, tolerancia_seg: 30, resumen_ia: true, correos_resumen: [], b2b_proyecto_id: null, cliente_erp_id: null, activa: true, notas: null, created_at: ts(300) }
export const usuario = { id: U, email: 'demo@cuidaloia.com', nombre: 'Jefe de mantenimiento (demo)' }
const d = { sitios: [], activos: [], lecturas: [], compartimientos: [], documentos: [], filtros: [], conductores: [], turnos: [], viajes: [], analisis: [], servicios: [], combustible: [], costos: [], costosFijos: [], facturas: [], neumaticos: [], movimientos: [], inspecciones: [], inspeccionNeumaticos: [], fluidoMovimientos: [], ordenes: [] }
const patio = base({ nombre: 'Patio Valencia', direccion: 'Zona industrial', lat: 10.18, lng: -67.99 }); d.sitios.push(patio)
const flota = [
  ['TDA-101', 'camion', 'Mack', 'Granite', 2019, 'A12BC3D', '2e_dual', 'km', 184320, null, 'carretera'],
  ['TDA-102', 'camion', 'Freightliner', 'M2 106', 2020, 'A45EF6G', '2e_dual', 'km', 142870, null, 'carretera'],
  ['TDA-103', 'cisterna', 'Kenworth', 'T800', 2018, 'A78HI9J', '3e_dual', 'km', 266410, null, 'carretera'],
  ['TDA-104', 'camion', 'Iveco', 'Tector', 2021, 'A11KL2M', '2e_dual', 'km', 98760, null, 'urbano'],
  ['TDA-105', 'pickup', 'Toyota', 'Hilux', 2022, 'AB123CD', '2e_simple', 'km', 61230, null, 'urbano'],
  ['CF-201', 'cargador_frontal', 'Caterpillar', '950H', 2016, null, '2e_simple_sin_repuesto', 'horas', null, 11840, 'mina'],
  ['EX-301', 'excavadora', 'Komatsu', 'PC200-8', 2017, null, 'ninguna', 'horas', null, 14210, 'mina'],
  ['MN-401', 'motoniveladora', 'John Deere', '670G', 2019, null, '3e_simple', 'km_horas', 38900, 7420, 'mina'],
]
const prod = { motor: ['Mobil Delvac MX 15W-40', 38, 15000, 500], transmision: ['Mobil Delvac Synthetic Transmission Fluid 50', 14, 100000, 2000], diferencial: ['Mobilube HD 80W-90', 18, 80000, 2000], hidraulico: ['Mobil DTE 10 Excel 46', 160, null, 4000] }
for (const [codigo, tipo, marca, modelo, anio, placa, configuracion, medidor, km, horas, op] of flota) {
  const porHoras = medidor === 'horas'
  const a = base({ sitio_id: patio.id, codigo, tipo, marca, modelo, anio, placa, serial: null, combustible: 'diesel', medidor, km_actual: km, horas_actual: horas, lectura_at: ts(Math.floor(rnd() * 5)), configuracion, aditivo: null, aditivo_desde: null, activo: true, notas: null, es_movil: true, tipo_operacion: op, medidas_eje: configuracion === 'ninguna' ? {} : porHoras ? { 1: '20.5R25', 2: '20.5R25' } : tipo === 'pickup' ? { 1: '265/70R16', 2: '265/70R16' } : tipo === 'motoniveladora' ? { 1: '14.00R24', 2: '14.00R24', 3: '14.00R24' } : { 1: '295/80R22.5', 2: '11R22.5', 3: '11R22.5' }, presiones_eje: {}, valor_reposicion_usd: 90000, valor_residual_usd: 20000, vida_util_anios: 10 })
  d.activos.push(a)
  const lect = porHoras ? 'horas' : 'km'
  const actual = porHoras ? horas : km
  const ritmo = porHoras ? 9 : 380
  for (let i = 0; i <= 6; i++) d.lecturas.push(base({ activo_id: a.id, fecha: dia(i * 7 + 1), km: porHoras ? null : actual - ritmo * (i * 7 + 1), horas: porHoras ? actual - ritmo * (i * 7 + 1) : (medidor === 'km_horas' ? horas - 8 * (i * 7 + 1) : null), notas: null }))
  const comps = porHoras || tipo === 'motoniveladora' ? ['motor', 'transmision', 'hidraulico'] : ['motor', 'transmision', 'diferencial']
  for (const c of comps) {
    const [p, cap, ikm, ih] = prod[c]
    const cm = base({ activo_id: a.id, componente: c, capacidad_l: cap, producto: 'Mobil · ' + p, producto_codigo: null, intervalo_km: porHoras ? null : ikm, intervalo_horas: porHoras || medidor === 'km_horas' ? ih : null, intervalo_dias: c === 'motor' ? 180 : 365, sugerido_km: null, sugerido_horas: null, sugerencia_nota: null, sugerido_por: null, sugerido_at: null, notas: null })
    d.compartimientos.push(cm)
    const uso = rnd() * 1.05
    const hace = Math.max(3, Math.floor((porHoras ? ih * uso / ritmo : (ikm ?? 50000) * uso / ritmo)))
    d.servicios.push(base({ activo_id: a.id, compartimiento_id: cm.id, fecha: dia(hace), tipo: 'cambio', km: porHoras ? null : Math.round(actual - ritmo * hace), horas: porHoras ? Math.round(actual - ritmo * hace) : null, producto: 'Mobil · ' + p, producto_codigo: null, litros: cap, filtros: null, costo_lubricante: Math.round(cap * 6.2), costo_filtros: c === 'motor' ? 85 : 0, costo_mano_obra: 40, costo_otros: 0, notas: null, filtros_det: [] }))
    if (c === 'motor') d.filtros.push(base({ activo_id: a.id, compartimiento_id: cm.id, tipo: 'aceite', marca: 'Fleetguard', referencia: 'LF9009', cantidad: 1, notas: null }))
  }
  const pos = { '2e_dual': ['1I', '1D', '2IE', '2II', '2DI', '2DE', 'R'], '3e_dual': ['1I', '1D', '2IE', '2II', '2DI', '2DE', '3IE', '3II', '3DI', '3DE', 'R'], '2e_simple': ['1I', '1D', '2I', '2D', 'R'], '2e_simple_sin_repuesto': ['1I', '1D', '2I', '2D'], '3e_simple': ['1I', '1D', '2I', '2D', '3I', '3D'], ninguna: [] }[configuracion]
  if (pos.length) {
    const insp = base({ activo_id: a.id, fecha: dia(6), km: porHoras ? null : actual - ritmo * 6, horas: porHoras ? actual - ritmo * 6 : null, notas: null }); d.inspecciones.push(insp)
    for (const p of pos) {
      const medida = a.medidas_eje[p === 'R' ? '2' : p[0]] ?? '295/80R22.5'
      const ini = porHoras ? 45 : 16
      const montKm = porHoras ? null : actual - Math.round(20000 + rnd() * 60000)
      const n = base({ numero: d.neumaticos.length + 1, marca_fuego: null, marca: ['Michelin', 'Bridgestone', 'Goodyear'][Math.floor(rnd() * 3)], modelo: porHoras ? 'XHA2' : 'X Multi D', medida, dot: '3421', profundidad_inicial_mm: ini, presion_ideal_psi: porHoras ? 65 : 110, costo: porHoras ? 2900 : 420, fecha_compra: dia(400), estado: 'montado', activo_id: a.id, posicion: p, montado_at: ts(300), km_montaje: montKm, horas_montaje: porHoras ? actual - Math.round(900 + rnd() * 2000) : null, notas: null, construccion: 'tubeless', indice_carga: '152/148', renovaciones: 0 })
      d.neumaticos.push(n)
      d.movimientos.push(base({ neumatico_id: n.id, tipo: 'montaje', activo_id: a.id, posicion: p, posicion_anterior: null, fecha: dia(300), km: montKm, horas: n.horas_montaje, profundidad_mm: ini, motivo: null }))
      const desgaste = p === 'R' ? 0.5 : (porHoras ? 10 : 4) + rnd() * (porHoras ? 25 : 9)
      const prof = Math.max(2, +(ini - desgaste).toFixed(1))
      d.inspeccionNeumaticos.push({ id: randomUUID(), empresa_id: E, inspeccion_id: insp.id, neumatico_id: n.id, posicion: p, presion_psi: Math.round(n.presion_ideal_psi * (0.82 + rnd() * 0.2)), presion_dejada_psi: n.presion_ideal_psi, presion_ideal_psi: n.presion_ideal_psi, profundidades_mm: [prof, prof + 0.4, prof + 0.2], profundidad_min_mm: prof, valvula: 'ok', observacion: null })
    }
  }
  for (let i = 1; i <= 8; i++) if (!porHoras) d.combustible.push(base({ activo_id: a.id, fecha: dia(i * 4), litros: 180 + Math.round(rnd() * 80), costo_total: null, km: actual - ritmo * i * 4, horas: null, tanque_lleno: true, con_aditivo: false, aditivo: null, aditivo_ml: null, proveedor: null, notas: null }))
  d.costos.push(base({ activo_id: a.id, fecha: dia(20), cuenta: 'frenos', tipo: 'repuesto', descripcion: 'Pastillas y bandas de freno', proveedor: null, factura: null, monto: 380, km: null, horas: null, naturaleza: 'uso' }))
}
for (let i = 1; i <= 4; i++) d.conductores.push(base({ nombre: `Operador ${i}`, telefono: null, cedula: null, codigo_gps: `demo${i}`, token_portal: `t${i}`, activo: true, notas: null }))
d.fluidoMovimientos.push(base({ sitio_id: patio.id, fecha: dia(30), tipo: 'compra', producto: 'Mobil · Mobil Delvac MX 15W-40', producto_codigo: null, unidad: 'l', cantidad: 416, costo_total: 2580, notas: null }))
export const datos = d
