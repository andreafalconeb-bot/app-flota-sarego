export type Plan = 'gratis' | 'pago'
/** 'operador' es el Analista en pantalla; 'campo' el Técnico de campo (Andrea, 2/ene/2027) */
export type RolFlota = 'admin' | 'operador' | 'campo' | 'consulta'
export type Medidor = 'km' | 'horas' | 'km_horas'

export interface Empresa {
  id: string
  nombre: string
  rif: string | null
  telefono: string | null
  direccion: string | null
  sucursal: '01' | '02' | '03' | null
  plan: Plan
  max_activos: number
  dias_bloqueo: number
  dias_aviso: number
  ultima_sincronizacion_at: string | null
  ingeniero_id: string | null
  /** Límites de velocidad por tipo de operación, km/h (0178) */
  velocidad_max?: Record<string, number>
  /** Última configuración del administrador (0180): límite y segundos permitidos encima para adelantar */
  limite_kmh?: number
  tolerancia_seg?: number
  /** Resumen semanal con IA (0189): encendido y hasta 3 correos además de los administradores */
  resumen_ia?: boolean
  correos_resumen?: string[]
  b2b_proyecto_id: string | null
  cliente_erp_id: string | null
  /** Logo para el membrete de la hoja de servicio (0009): imagen pequeña en data URL */
  logo?: string | null
  activa: boolean
  notas: string | null
  created_at: string
}

export interface EmpresaEstado extends Empresa {
  activos: number
  usuarios: number
  dias_sin_sincronizar: number | null
  estado_sincronizacion: 'ok' | 'aviso' | 'bloqueada'
  facturas_por_recibir?: number
}

export interface Membresia {
  empresa_id: string
  rol: RolFlota
  activo: boolean
  terminos_version: number | null
}

export interface UsuarioEmpresa {
  user_id: string
  nombre: string
  email: string | null
  rol: RolFlota
  activo: boolean
  terminos_version: number | null
  terminos_aceptados_at: string | null
}

interface Base {
  id: string
  empresa_id: string
  created_at?: string
}

/** Sitio = campamento = centro de costo (Andrea, 2/ene/2027) */
export interface Sitio extends Base {
  nombre: string
  /** Código contable del centro de costo (opcional, 0009) */
  centro_costo?: string | null
  direccion: string | null
  lat: number | null
  lng: number | null
}

export interface Activo extends Base {
  sitio_id: string | null
  codigo: string
  tipo: string
  marca: string | null
  modelo: string | null
  anio: number | null
  placa: string | null
  serial: string | null
  combustible: 'diesel' | 'gasolina' | 'gas' | 'electrico' | 'otro'
  medidor: Medidor
  km_actual: number | null
  horas_actual: number | null
  lectura_at: string | null
  configuracion: string | null
  aditivo: string | null
  aditivo_desde: string | null
  /** Presión ideal por eje según el trabajo del activo: {"1": 110, "2": 100, "R": 110} (0136) */
  presiones_eje?: Record<string, number>
  presiones_nota?: string | null
  presiones_at?: string | null
  presiones_por?: string | null
  /** En inactividad (0139): parado, sigue en la flota, no pide lectura y sus fluidos solo vencen por tiempo */
  en_inactividad?: boolean
  inactivo_desde?: string | null
  inactividad_motivo?: string | null
  /** Depreciación (0144): valor de reposición y residual en US$, vida útil en años */
  valor_reposicion_usd?: number | null
  valor_residual_usd?: number | null
  vida_util_anios?: number | null
  /** % de los km que rueda vacío (retorno), para el costo por km cargado */
  pct_retorno_vacio?: number | null
  /** Medida de los neumáticos por eje (0153): {"1": "295/80R22.5"} */
  medidas_eje?: Record<string, string>
  /** Rastreo GPS (0174): ¿se mueve? y dónde trabaja */
  es_movil?: boolean
  tipo_operacion?: 'carretera' | 'urbano' | 'mina' | 'patio' | 'fijo' | null
  activo: boolean
  notas: string | null
}

/** Monto en Bs y tasa BCV del día de la factura con que se pasó a US$ (0144) */
export interface EnBolivares {
  monto_bs?: number | null
  tasa_bcv?: number | null
}

/**
 * Costo fijo mensual en US$ (0144): de un activo, o indirecto de la
 * empresa (activo_id null) que se reparte entre los activos por km.
 * Solo versión paga.
 */
export interface CostoFijo extends Base, EnBolivares {
  activo_id: string | null
  concepto: 'chofer' | 'seguro' | 'permisos' | 'gps' | 'financiamiento' | 'estacionamiento' | 'administracion' | 'oficina' | 'otro'
  descripcion: string | null
  monto_mensual: number
  desde: string
  hasta: string | null
  registrado_por?: string | null
}

/** Ficha técnica (PDF) de una parte del activo (0153). El archivo está en storage flota-documentos. */
export interface Documento extends Base {
  activo_id: string
  compartimiento_id: string | null
  /** El componente del compartimiento, 'activo' o 'neumaticos' */
  parte: string
  titulo: string
  ruta: string
  tamano: number | null
  subido_por?: string | null
}

/** Conductor (0174): sin cuenta; usa su web app con token_portal y Traccar con codigo_gps. */
export interface Conductor extends Base {
  nombre: string
  telefono: string | null
  cedula: string | null
  codigo_gps: string
  token_portal: string
  activo: boolean
  terminos_version: string | null
  terminos_aceptados_at: string | null
}

/** Conductor asignado a un vehículo en un día (y turno). */
export interface Turno extends Base {
  fecha: string
  activo_id: string
  conductor_id: string
  turno: string | null
  /** Límite de velocidad de esta asignación y segundos permitidos encima (0180) */
  limite_kmh?: number | null
  tolerancia_seg?: number | null
}

/** Viaje del chofer: de Iniciar a Terminar en su web app. */
export interface Viaje extends Base {
  activo_id: string
  conductor_id: string
  inicio: string
  fin: string | null
  lectura_inicio: number | null
  lectura_fin: number | null
  /** Horómetro de un equipo con los dos medidores (0190); la lectura principal es el odómetro */
  horas_inicio?: number | null
  horas_fin?: number | null
  /** Lectura del inicio menos la última del equipo: si no coincide, alguien lo usó sin registrar (0190) */
  diferencia_inicio?: number | null
  diferencia_horas_inicio?: number | null
  km_gps: number
  puntos: number
  ultima_posicion_at: string | null
  notas: string | null
  /** Resumen de conducción (0178, flota_conduccion_viaje) */
  conduccion?: Conduccion | null
  /** Correcciones del administrador a las lecturas (0185) */
  correcciones?: { at: string; por: string | null; motivo: string; antes: { inicio: number | null; fin: number | null }; despues: { inicio: number | null; fin: number | null } }[]
}

export interface Conduccion {
  limite_kmh: number
  max_kmh: number
  min_exceso: number
  frenadas: number
  aceleraciones: number
  min_detenido: number
  km_noche: number
  intervalo_seg: number
  calificacion: number
  /** Del tablero del chofer (0187); faltan en los viajes de antes */
  curvas?: number
  severas?: number
  tablero_pct?: number
}

/** Maniobra brusca detectada por el tablero del chofer (0187). Se consulta con internet. */
export interface EventoConduccionGuardado {
  id: string
  viaje_id: string
  tipo: 'frenada' | 'aceleracion' | 'curva'
  severa: boolean
  ts: string
  lat: number | null
  lng: number | null
  vel_ini: number
  vel_fin: number
  segundos: number
  intensidad: number
  g_acel: number | null
}

export type TipoAlerta = 'accidente' | 'medica' | 'averia' | 'neumatico' | 'robo' | 'sos' | 'choque' | 'velocidad'

/** Alerta de emergencia o de conducción (0178). Se consulta con internet. */
export interface Alerta {
  id: string
  empresa_id: string
  activo_id: string | null
  conductor_id: string | null
  viaje_id: string | null
  tipo: TipoAlerta
  origen: 'chofer' | 'traccar' | 'acelerometro' | 'gps'
  estado: 'abierta' | 'atendida' | 'descartada'
  ts: string
  lat: number | null
  lng: number | null
  detalle: Record<string, unknown>
  correo_enviado_at: string | null
  atendida_at: string | null
  nota: string | null
}

/** Posición GPS (no va en la copia local: se consulta con internet). */
export interface Posicion {
  id: number
  viaje_id: string
  activo_id: string
  ts: string
  lat: number
  lng: number
  velocidad_kmh: number | null
  rumbo: number | null
  precision_m: number | null
  bateria: number | null
}

export interface Lectura extends Base {
  activo_id: string
  fecha: string
  km: number | null
  horas: number | null
  notas: string | null
  registrado_por?: string | null
}

export interface Compartimiento extends Base {
  activo_id: string
  componente: string
  capacidad_l: number | null
  /** Fluido en uso (el del último cambio) y su SKU de SAREGO (null = otro proveedor) */
  producto: string | null
  producto_codigo?: string | null
  intervalo_km: number | null
  intervalo_horas: number | null
  intervalo_dias: number | null
  sugerido_km: number | null
  sugerido_horas: number | null
  sugerencia_nota: string | null
  sugerido_por: string | null
  sugerido_at: string | null
  notas: string | null
}

export type TipoServicio = 'cambio' | 'relleno' | 'filtro' | 'engrase' | 'muestra'

/** Filtro de un compartimiento: MARCA + REFERENCIA (0154). */
export interface Filtro extends Base {
  activo_id: string
  compartimiento_id: string | null
  tipo: string
  marca: string
  referencia: string
  cantidad: number
  /** Intervalo propio (Andrea, 2/ene/2027): vacío = acompaña al cambio de lubricante */
  intervalo_km?: number | null
  intervalo_horas?: number | null
  intervalo_dias?: number | null
  notas: string | null
}

/** Filtro que se cambió en un servicio. */
export interface FiltroUsado {
  filtro_id: string | null
  tipo: string
  marca: string
  referencia: string
  cantidad: number
}

/** Equivalencia entre marcas (de todas las empresas; no va en la copia local). */
export interface Equivalencia {
  id: string
  marca: string
  referencia: string
  marca_eq: string
  referencia_eq: string
  fuente_url: string | null
  fuente_texto: string | null
  estado: 'sugerida' | 'verificada' | 'rechazada'
  origen: 'ia' | 'sarego'
  created_at: string
}

/** Orden de servicio (0188): global del activo; agrupa fluidos y cauchos. */
export interface Orden extends Base {
  activo_id: string
  /** Orden interna: consecutiva por empresa, la pone la base */
  numero?: number | null
  /** N.º de la hoja de servicio numerada (opcional, no se repite) */
  externa: string | null
  fecha: string
  notas?: string | null
  /** Valorizada por la oficina para contabilidad (0010); la toca solo quien ve costos */
  valorizada_at?: string | null
  valorizada_por?: string | null
  /** Campamento (centro de costo) al valorizarla: no se mueve si el activo cambia de campamento */
  sitio_id?: string | null
}

export interface Servicio extends Base, EnBolivares {
  activo_id: string
  orden_id?: string | null
  compartimiento_id: string | null
  fecha: string
  tipo: TipoServicio
  km: number | null
  horas: number | null
  producto: string | null
  /** SKU de SAREGO del producto (null = otro proveedor) */
  producto_codigo?: string | null
  litros: number | null
  filtros: string | null
  costo_lubricante: number
  costo_filtros: number
  costo_mano_obra: number
  costo_otros: number
  /** Columna calculada en la base; no se envía al guardar */
  costo_total?: number
  notas: string | null
  /** Filtros que se cambiaron (0154) */
  filtros_det?: FiltroUsado[]
  registrado_por?: string | null
}

export interface Carga extends Base, EnBolivares {
  activo_id: string
  fecha: string
  litros: number
  costo_total: number | null
  km: number | null
  horas: number | null
  tanque_lleno: boolean
  con_aditivo: boolean
  aditivo: string | null
  aditivo_ml: number | null
  proveedor: string | null
  notas: string | null
  registrado_por?: string | null
}

export interface Costo extends Base, EnBolivares {
  activo_id: string | null
  fecha: string
  cuenta: string
  tipo: 'repuesto' | 'mano_obra' | 'servicio' | 'otro'
  descripcion: string
  proveedor: string | null
  factura: string | null
  monto: number
  km: number | null
  horas: number | null
  /** Por uso (entra en el costo por km) o fortuito (choque, robo…); null = lo reconoce la app (0143) */
  naturaleza?: 'uso' | 'fortuito' | null
  naturaleza_motivo?: string | null
  registrado_por?: string | null
  /** Orden de servicio a la que pertenece (mano de obra de la valorización, 0010) */
  orden_id?: string | null
}

export type EstadoNeumatico = 'por_recibir' | 'inventario' | 'montado' | 'reparacion' | 'renovacion' | 'desecho'

/** Factura de neumáticos que SAREGO le vende al cliente (migración 0129). */
export interface Factura extends Base {
  numero: string
  fecha: string
  estado: 'por_recibir' | 'recibida' | 'anulada'
  notas: string | null
  cargada_por?: string | null
  recibida_por?: string | null
  recibida_at?: string | null
  nota_recepcion?: string | null
}

export interface Neumatico extends Base {
  /** Serial propio, consecutivo por empresa; lo pone la base (null hasta subir a la nube) */
  numero?: number | null
  /** Marca a fuego: opcional y se puede repetir */
  marca_fuego: string | null
  /** Factura de SAREGO de donde vino, y código del artículo en el ERP */
  factura_id?: string | null
  articulo_codigo?: string | null
  /** Veces que se le renovó la banda (0 = original); el serial de la carcasa no cambia */
  renovaciones?: number
  razon_desecho?: string | null
  /** Construcción y capacidad de carga (0137): lo que define al neumático */
  construccion?: 'tubeless' | 'tube_type' | null
  indice_carga?: string | null
  /** Número de lonas (desaconsejado: mejor el índice de carga) */
  lonas?: number | null
  presion_max_psi?: number | null
  marca: string | null
  modelo: string | null
  medida: string | null
  dot: string | null
  profundidad_inicial_mm: number | null
  presion_ideal_psi: number | null
  costo: number | null
  fecha_compra: string | null
  estado: EstadoNeumatico
  activo_id: string | null
  posicion: string | null
  montado_at: string | null
  km_montaje: number | null
  horas_montaje: number | null
  notas: string | null
}

export interface Movimiento extends Base {
  neumatico_id: string
  orden_id?: string | null
  tipo: 'montaje' | 'desmontaje' | 'rotacion' | 'reparacion' | 'renovacion' | 'desecho'
  razon_desecho?: string | null
  activo_id: string | null
  posicion: string | null
  posicion_anterior: string | null
  fecha: string
  km: number | null
  horas: number | null
  profundidad_mm: number | null
  motivo: string | null
  registrado_por?: string | null
}

export interface Inspeccion extends Base {
  activo_id: string
  fecha: string
  km: number | null
  horas: number | null
  notas: string | null
  registrado_por?: string | null
}

export interface InspeccionNeumatico {
  id: string
  empresa_id: string
  inspeccion_id: string
  neumatico_id: string | null
  posicion: string
  /** Presión ENCONTRADA: con la que rodó el vehículo */
  presion_psi: number | null
  /** Presión DEJADA después de ajustar (0133); igual a la encontrada si no se ajustó */
  presion_dejada_psi?: number | null
  presion_ideal_psi: number | null
  profundidades_mm: number[] | null
  profundidad_min_mm: number | null
  /** 'ok' o los problemas separados por coma: 'sin_tapa,extension_floja' (textoValvula) */
  valvula: string | null
  observacion: string | null
}

export type Semaforo = 'normal' | 'precaucion' | 'critico'

/** Un parámetro del laboratorio (viscosidad, hierro, silicio…) */
export interface ResultadoAnalisis {
  codigo: string
  nombre: string
  unidad: string | null
  grupo: string
  valor: number | null
  valor_texto: string | null
  semaforo: Semaforo | null
}

/** Análisis de aceite usado que hizo SAREGO (0140). Viene de la B2B y
 * el cliente solo lo ve. */
export interface Analisis {
  id: string
  empresa_id: string
  activo_id: string
  compartimiento_id: string | null
  componente: string
  numero: string | null
  laboratorio: string | null
  numero_lab: string | null
  fecha_toma: string | null
  fecha_resultado: string | null
  horas_equipo: number | null
  km_equipo: number | null
  horas_aceite: number | null
  km_aceite: number | null
  lubricante: string | null
  semaforo: Semaforo | null
  interpretacion: string | null
  recomendacion: string | null
  resultados: ResultadoAnalisis[]
}

/** Todo lo de una empresa, tal como queda en la base local. */
/** Movimiento del inventario de lubricantes, fluidos y grasas (0186): Lt o Kg, por sitio. */
export interface FluidoMovimiento extends Base, EnBolivares {
  /** 'filtro' = inventario de filtros en el mismo libro, por unidades (Andrea, 2/ene/2027) */
  clase?: 'fluido' | 'filtro'
  sitio_id: string | null
  tipo: 'compra' | 'consumo' | 'ajuste' | 'traslado'
  producto: string
  producto_codigo: string | null
  unidad: 'l' | 'kg' | 'und'
  /** Positiva entra, negativa sale */
  cantidad: number
  /** US$ por Lt o Kg (en el consumo y el traslado, el promedio de ese momento) */
  costo_unitario: number | null
  estado: 'por_recibir' | 'recibido'
  fecha: string
  proveedor: string | null
  presentacion: string | null
  articulo_codigo: string | null
  factura_id: string | null
  servicio_id: string | null
  traslado_id: string | null
  motivo: string | null
  notas: string | null
  registrado_por?: string | null
  recibido_por?: string | null
  recibido_at?: string | null
}

export interface Datos {
  sitios: Sitio[]
  activos: Activo[]
  lecturas: Lectura[]
  compartimientos: Compartimiento[]
  documentos: Documento[]
  filtros: Filtro[]
  conductores: Conductor[]
  turnos: Turno[]
  viajes: Viaje[]
  analisis: Analisis[]
  servicios: Servicio[]
  combustible: Carga[]
  costos: Costo[]
  costosFijos: CostoFijo[]
  facturas: Factura[]
  neumaticos: Neumatico[]
  movimientos: Movimiento[]
  inspecciones: Inspeccion[]
  inspeccionNeumaticos: InspeccionNeumatico[]
  fluidoMovimientos: FluidoMovimiento[]
  ordenes: Orden[]
}

export type Coleccion = keyof Datos

export const TABLAS: Record<Coleccion, string> = {
  sitios: 'flota_sitios',
  activos: 'flota_activos',
  lecturas: 'flota_lecturas',
  compartimientos: 'flota_compartimientos',
  documentos: 'flota_documentos',
  filtros: 'flota_filtros',
  conductores: 'flota_conductores',
  turnos: 'flota_turnos',
  viajes: 'flota_viajes',
  analisis: 'flota_analisis',
  servicios: 'flota_servicios',
  combustible: 'flota_combustible',
  costos: 'flota_costos',
  costosFijos: 'flota_costos_fijos',
  facturas: 'flota_facturas',
  neumaticos: 'flota_neumaticos',
  movimientos: 'flota_neumatico_movimientos',
  inspecciones: 'flota_inspecciones',
  inspeccionNeumaticos: 'flota_inspeccion_neumaticos',
  fluidoMovimientos: 'flota_fluido_movimientos',
  ordenes: 'flota_ordenes',
}

/** Orden de subida y bajada: primero lo que otras tablas referencian. */
export const ORDEN_COLECCIONES: Coleccion[] = [
  'sitios', 'activos', 'ordenes', 'lecturas', 'compartimientos', 'documentos', 'filtros', 'conductores', 'turnos', 'viajes', 'analisis', 'servicios', 'combustible',
  'costos', 'costosFijos', 'facturas', 'neumaticos', 'movimientos', 'inspecciones', 'inspeccionNeumaticos', 'fluidoMovimientos',
]

export function datosVacios(): Datos {
  return {
    sitios: [], activos: [], lecturas: [], compartimientos: [], documentos: [], filtros: [], conductores: [], turnos: [], viajes: [], analisis: [], servicios: [], combustible: [],
    costos: [], costosFijos: [], facturas: [], neumaticos: [], movimientos: [], inspecciones: [], inspeccionNeumaticos: [], fluidoMovimientos: [], ordenes: [],
  }
}
