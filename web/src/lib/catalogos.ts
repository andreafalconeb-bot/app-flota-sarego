// Catálogos de Flota SAREGO. Los tipos de activo y los componentes son
// los mismos de la app B2B (migraciones 0122-0124), para que un equipo
// que SAREGO ya registró en un proyecto B2B se llame igual aquí.
export type Mapa = Record<string, string>

export const GRUPOS_TIPO: { grupo: string; tipos: Mapa }[] = [
  {
    grupo: 'Vehículos',
    tipos: {
      carro: 'Carro',
      pickup: 'Pickup',
      camion: 'Camión',
      autobus_mediano: 'Autobús mediano',
      autobus_grande: 'Autobús grande',
      cisterna: 'Cisterna',
    },
  },
  {
    grupo: 'Maquinaria pesada',
    tipos: {
      camion_articulado: 'Camión articulado',
      camion_roquero: 'Camión roquero',
      cargador_frontal: 'Cargador frontal',
      excavadora: 'Excavadora',
      retroexcavadora: 'Retroexcavadora',
      motoniveladora: 'Motoniveladora',
      compactadora_asfalto: 'Compactadora de asfalto',
      compactadora_tierra: 'Compactadora de tierra',
      tractor: 'Tractor',
      montacargas: 'Montacargas',
      maquinaria_pesada: 'Otra maquinaria pesada',
    },
  },
  {
    grupo: 'Planta y equipos fijos',
    tipos: {
      generador: 'Generador',
      compresor: 'Compresor',
      bomba: 'Bomba',
      otro: 'Otro',
    },
  },
]

export const TIPOS: Mapa = Object.assign({}, ...GRUPOS_TIPO.map((g) => g.tipos))

export const COMPONENTES: Mapa = {
  motor: 'Motor',
  transmision: 'Transmisión (caja)',
  caja_transferencia: 'Caja de transferencia',
  convertidor_par: 'Convertidor de par',
  diferencial: 'Diferencial',
  mando_final: 'Mando final',
  mando_final_delantero: 'Mando final delantero',
  mando_final_trasero: 'Mando final trasero',
  sistema_giro: 'Sistema de giro (swing)',
  motor_traslacion: 'Motor de traslación',
  hidraulico: 'Hidráulico',
  direccion: 'Dirección hidráulica',
  frenos: 'Frenos (líquido)',
  refrigerante: 'Refrigerante',
  engrase: 'Engrase (puntos de grasa)',
  // Los de planta que vienen de los puntos de muestreo de la B2B
  reductor: 'Reductor',
  compresor: 'Compresor',
  turbina: 'Turbina',
  transformador: 'Transformador',
  cojinete: 'Cojinete',
  otro: 'Otro',
}

/** Compartimientos que se proponen al crear un activo, según su tipo. */
export function compartimientosSugeridos(tipo: string): string[] {
  if (['carro', 'pickup'].includes(tipo)) return ['motor', 'transmision', 'refrigerante']
  if (['camion', 'autobus_mediano', 'autobus_grande', 'cisterna'].includes(tipo)) return ['motor', 'transmision', 'diferencial', 'refrigerante', 'engrase']
  if (['camion_articulado', 'camion_roquero'].includes(tipo)) return ['motor', 'transmision', 'convertidor_par', 'diferencial', 'mando_final', 'hidraulico', 'engrase']
  if (['cargador_frontal', 'motoniveladora', 'retroexcavadora', 'tractor'].includes(tipo)) return ['motor', 'transmision', 'diferencial', 'mando_final', 'hidraulico', 'engrase']
  if (tipo === 'excavadora') return ['motor', 'hidraulico', 'sistema_giro', 'motor_traslacion', 'mando_final', 'engrase']
  if (['compactadora_asfalto', 'compactadora_tierra'].includes(tipo)) return ['motor', 'hidraulico', 'engrase']
  return ['motor']
}

export const COMBUSTIBLES: Mapa = { diesel: 'Diésel', gasolina: 'Gasolina', gas: 'Gas', electrico: 'Eléctrico', otro: 'Otro' }

export const MEDIDORES: Mapa = { km: 'Odómetro (km)', horas: 'Horómetro (horas)', km_horas: 'Ambos' }

export const TIPOS_SERVICIO: Mapa = {
  cambio: 'Cambio de lubricante',
  relleno: 'Relleno',
  filtro: 'Solo filtro',
  engrase: 'Engrase',
  muestra: 'Toma de muestra',
}

// Andrea (formulario 2): los dos aditivos de VP Racing que vende SAREGO
export const ADITIVOS: Mapa = {
  vp_diesel_all_in_one: 'VP Racing Diesel All in One',
  vp_fuel_system_cleaner: 'VP Racing Fuel System Cleaner',
  otro: 'Otro aditivo',
}

export const CUENTAS: Mapa = {
  motor: 'Motor',
  refrigeracion: 'Refrigeración',
  combustible_inyeccion: 'Combustible e inyección',
  admision_escape: 'Admisión y escape',
  electrico: 'Eléctrico',
  transmision: 'Transmisión',
  tren_motriz: 'Tren motriz',
  frenos: 'Frenos',
  direccion_suspension: 'Dirección y suspensión',
  hidraulico: 'Hidráulico',
  neumaticos_rines: 'Neumáticos y rines',
  carroceria: 'Carrocería',
  aire_acondicionado: 'Aire acondicionado',
  implementos: 'Implementos',
  engrase: 'Engrase',
}

export const TIPOS_COSTO: Mapa = { repuesto: 'Repuesto', mano_obra: 'Mano de obra', servicio: 'Servicio de taller', otro: 'Otro' }

export const ESTADOS_NEUMATICO: Mapa = { por_recibir: 'Facturado, por recibir', inventario: 'En inventario', montado: 'Montado', reparacion: 'En reparación', renovacion: 'En renovación', desecho: 'Desechado' }

export const VALVULAS: Mapa = { ok: 'Bien', sin_tapa: 'Sin tapa', danada: 'Dañada', extension_floja: 'Extensión floja' }
/**
 * La válvula puede tener varios problemas a la vez (Andrea, 2/ene/2027: sin tapa y extensión floja,
 * o dañada y sin tapa). Se guarda 'ok' o los problemas separados por coma, en este orden.
 */
const PROBLEMAS_VALVULA = ['sin_tapa', 'danada', 'extension_floja']
export const problemasValvula = (v: string | null | undefined): string[] =>
  !v || v === 'ok' ? [] : PROBLEMAS_VALVULA.filter((k) => v.split(',').includes(k))
export const textoValvula = (v: string | null | undefined): string =>
  !v ? '—' : v === 'ok' ? VALVULAS.ok : problemasValvula(v).map((k) => VALVULAS[k]).join(' + ') || '—'
/** Tocar "Bien" deja solo Bien; tocar un problema lo agrega o lo quita (sin ninguno, vuelve a Bien). */
export function alternarValvula(actual: string | null | undefined, k: string): string {
  if (k === 'ok') return 'ok'
  const p = problemasValvula(actual)
  const nuevos = p.includes(k) ? p.filter((x) => x !== k) : [...p, k]
  const orden = PROBLEMAS_VALVULA.filter((x) => nuevos.includes(x))
  return orden.length ? orden.join(',') : 'ok'
}

/** 'operador' se muestra Analista (Andrea, 2/ene/2027): "operador" es el conductor del portal */
export const ROLES: Mapa = { admin: 'Administrador', operador: 'Analista', campo: 'Técnico de campo', consulta: 'Solo consulta' }
/** Rol abreviado para la cabecera del teléfono */
export const ROLES_CORTO: Mapa = { admin: 'Admin', operador: 'Analista', campo: 'Técnico', consulta: 'Consulta' }
export const ROLES_AYUDA: Mapa = {
  admin: 'Todo, incluidos usuarios y borrar registros.',
  operador: 'Carga y ve todo: costos, compras, informes. No administra usuarios.',
  campo: 'Tablet en el campo: lecturas, presiones y desgastes, servicios, combustible y movimientos de neumáticos. No ve costos, informes ni usuarios.',
  consulta: 'Ve todo, no carga nada.',
}

export const SUCURSALES: Mapa = { '01': 'Caracas', '02': 'Valencia', '03': 'Ciudad Bolívar' }

export function etiqueta(m: Mapa, v: string | null | undefined): string {
  if (!v) return '—'
  return m[v] ?? v
}

/** Razones de desecho de un neumático (Andrea, 23/nov/2026). */
export const RAZONES_DESECHO: Mapa = {
  desgaste_completo: 'Desgaste completo',
  falla_carcasa: 'Falla de carcasa',
  mala_reparacion: 'Mala reparación que causó la falla de carcasa',
  impacto_corte: 'Daño por impacto o corte',
  baja_presion: 'Rodado con baja presión',
  desgaste_irregular: 'Desgaste irregular',
}

/**
 * Una sola palabra (Andrea, 30/nov/2026): Lubricante, en litros (Lt), o
 * Grasa, en kilos (Kg). Es grasa el compartimiento de engrase y el
 * servicio de engrase. La cantidad se guarda en la misma columna
 * (`litros`, `capacidad_l`); la unidad la da el compartimiento.
 */
export function esGrasa(componente?: string | null, tipo?: string | null): boolean {
  return componente === 'engrase' || tipo === 'engrase'
}
/**
 * Qué fluido lleva el compartimiento (Andrea, 31/dic/2026: el refrigerante no es un
 * lubricante y la pantalla tiene que decirlo).
 */
export type ClaseFluido = 'lubricante' | 'grasa' | 'refrigerante' | 'frenos'
export const FLUIDOS: Record<ClaseFluido, { nombre: string; el: string; unidad: string }> = {
  lubricante: { nombre: 'Lubricante', el: 'el lubricante', unidad: 'Lt' },
  grasa: { nombre: 'Grasa', el: 'la grasa', unidad: 'Kg' },
  refrigerante: { nombre: 'Refrigerante', el: 'el refrigerante', unidad: 'Lt' },
  frenos: { nombre: 'Líquido de frenos', el: 'el líquido de frenos', unidad: 'Lt' },
}
export function claseFluido(componente?: string | null, tipo?: string | null): ClaseFluido {
  if (esGrasa(componente, tipo)) return 'grasa'
  if (componente === 'refrigerante') return 'refrigerante'
  if (componente === 'frenos') return 'frenos'
  return 'lubricante'
}
const clase = (x: boolean | ClaseFluido): ClaseFluido => (x === true ? 'grasa' : x === false ? 'lubricante' : x)
export const nombreFluido = (x: boolean | ClaseFluido) => FLUIDOS[clase(x)].nombre
export const unidadFluido = (x: boolean | ClaseFluido) => FLUIDOS[clase(x)].unidad

/** Tipos de servicio con la palabra que toca: "Cambio de refrigerante", "Agregar grasa"… */
export function tiposServicio(x: boolean | ClaseFluido): Mapa {
  const n = FLUIDOS[clase(x)].nombre.toLowerCase()
  return { ...TIPOS_SERVICIO, cambio: `Cambio de ${n}`, relleno: `Agregar ${n}` }
}

/** Tipos de filtro (0154). La caja automática lleva kit (filtro + empaque). */
export const TIPOS_FILTRO: Mapa = {
  aceite: 'Aceite',
  combustible_primario: 'Combustible primario',
  combustible_secundario: 'Combustible secundario',
  separador_agua: 'Separador de agua',
  aire_primario: 'Aire primario',
  aire_secundario: 'Aire secundario (seguridad)',
  transmision_kit: 'Kit de filtros de transmisión (filtro + empaque)',
  transmision: 'Transmisión',
  hidraulico_retorno: 'Hidráulico de retorno',
  hidraulico_piloto: 'Hidráulico piloto',
  hidraulico: 'Hidráulico',
  refrigerante: 'Refrigerante',
  cabina: 'Cabina (aire acondicionado)',
  respiradero: 'Respiradero',
  otro: 'Otro',
}

/**
 * Filtros que acepta cada compartimiento: solo los de su área (Andrea,
 * 7/dic/2026). El de combustible, aire o cabina no es de un lubricante: va
 * en "Otros filtros" del activo.
 */
export const FILTROS_DE_COMPONENTE: Record<string, string[]> = {
  motor: ['aceite'],
  transmision: ['transmision_kit', 'transmision', 'respiradero'],
  caja_transferencia: ['transmision', 'respiradero'],
  convertidor_par: ['transmision_kit', 'transmision'],
  hidraulico: ['hidraulico_retorno', 'hidraulico_piloto', 'hidraulico', 'respiradero'],
  motor_traslacion: ['hidraulico', 'respiradero'],
  sistema_giro: ['hidraulico', 'respiradero'],
  direccion: ['hidraulico'],
  refrigerante: ['refrigerante'],
  diferencial: ['respiradero'],
  mando_final: ['respiradero'],
  mando_final_delantero: ['respiradero'],
  mando_final_trasero: ['respiradero'],
}

/** Los del activo que no son de un compartimiento de lubricante. */
export const FILTROS_OTROS = ['combustible_primario', 'combustible_secundario', 'separador_agua', 'aire_primario', 'aire_secundario', 'cabina', 'otro']

/** Los que se cambian con el lubricante de motor (vienen marcados y entran en la previsión). */
export const FILTROS_CON_MOTOR = ['combustible_primario', 'combustible_secundario', 'separador_agua']

/** ¿Ese tipo de filtro es del área de ese compartimiento? */
export function filtroPermitido(componente: string, tipo: string): boolean {
  return (FILTROS_DE_COMPONENTE[componente] ?? []).includes(tipo)
}
