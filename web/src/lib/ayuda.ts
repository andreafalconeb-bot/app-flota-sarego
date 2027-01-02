/**
 * Ayuda de cada operación (Andrea, 2/ene/2027): "Toda la app deberá tener ayudas y
 * explicaciones en cada momento de las operaciones y usarán el ejemplo del DEMO para
 * explicar el caso de la vida real".
 *
 * Una sola fuente: el mismo texto sale en el panel "¿Cómo se hace?" de cada pantalla
 * (`components/ayuda.tsx`) y en el manual (`pages/Manual.tsx`). Los ejemplos usan la
 * empresa de ejemplo Inversiones El Progreso (7 equipos en Puerto Ordaz y El Callao) y
 * sus números tienen que cuadrar con lo que hay cargado en ella.
 *
 * Reglas del texto: tuteo, español de Venezuela, "operador" (nunca "chofer"), y no se
 * nombra al distribuidor.
 */

export type ClaveAyuda = 'lectura' | 'lectura_campo' | 'servicio' | 'inspeccion' | 'combustible' | 'valorizacion'

export interface Ayuda {
  titulo: string
  /** Qué es y para qué sirve, en una o dos frases. */
  para: string
  pasos: string[]
  /** El caso de la empresa de ejemplo, paso a paso con sus números. */
  ejemplo: string
  /** Lo que suele salir mal o conviene saber. */
  ojo?: string[]
}

export const EMPRESA_EJEMPLO = 'Inversiones El Progreso'

export const AYUDAS: Record<ClaveAyuda, Ayuda> = {
  lectura: {
    titulo: 'Anotar la lectura del odómetro u horómetro',
    para:
      'La lectura es la base de todo: con ella se sabe cuándo toca cada cambio de lubricante, cuánto rinden los neumáticos y el costo por km u hora. Cada equipo pide una por semana.',
    pasos: [
      'Lee el tablero del equipo: km en el odómetro, horas en el horómetro. Un equipo con los dos medidores pide los dos.',
      'Escribe el número tal como aparece, sin puntos ni decimales de más.',
      'Si es menor que la anterior, la app te avisa: revisa el número o, si cambiaron el tablero, explícalo en Notas.',
      'Toca Guardar. La lectura queda con la fecha y hora de hoy.',
    ],
    ejemplo:
      'El cargador IP-301 (Caterpillar 966M) trabaja unas 55 horas por semana en la mina de El Callao. La semana pasada marcó 14.870 h; hoy el horómetro dice 14.925, así que escribes 14925. El articulado IP-202 (Volvo A40G) lleva los dos: 96.920 km y 11.308 h.',
    ojo: [
      'También cuentan las lecturas que se anotan con un servicio, una carga de combustible o una inspección: no hace falta repetirlas.',
      'Un equipo parado se pone "en inactividad" en su ficha y deja de pedir lectura.',
    ],
  },
  lectura_campo: {
    titulo: 'Lectura desde la tablet del patio',
    para: 'Pensada para hacerla con guantes: botones grandes y un teclado propio. Funciona sin internet y se sube sola cuando vuelve la señal.',
    pasos: [
      'En el inicio toca 🔢 Lectura.',
      'Toca el equipo. Arriba salen los que tienen la lectura pendiente.',
      'Marca el número con el teclado grande. Si el equipo no se movió, toca "= Igual que la última".',
      'Toca ✔ Guardar. Si el salto es muy grande, la app te pide confirmarlo: toca ✔ otra vez solo si el número está bien.',
    ],
    ejemplo:
      'En el campamento de El Callao, el técnico abre la tablet, toca Lectura y ve primero los equipos pendientes. Toca IP-201 (roquero Caterpillar 773G), marca 21542 y guarda: son 62 horas más que la semana pasada, lo normal para ese equipo.',
    ojo: ['Si el número es menor que el último, la app no lo deja guardar: vuelve a mirar el tablero.'],
  },
  servicio: {
    titulo: 'Registrar un servicio de lubricante, grasa o filtros',
    para:
      'Cada cambio o relleno queda en el historial del compartimiento. Con él se calcula la vida útil que le queda, la próxima fecha de cambio y lo que se gastó.',
    pasos: [
      'Desde la tarjeta del compartimiento toca "Cambiar" o "Agregar". La app sugiere lo que toca según la vida útil que le queda.',
      'Escribe el odómetro u horómetro de hoy. Es obligatorio y queda también en el registro de lecturas.',
      'Revisa el producto y la cantidad: vienen del compartimiento.',
      'Elige de dónde salió el producto. "Tomar del inventario" descuenta la existencia y usa el costo promedio. "Compra puntual" pide el costo y no toca el inventario.',
      'En un cambio, los filtros que acompañan vienen marcados: desmarca los que no se cambiaron.',
      'Si hay hoja de servicio impresa, anota su número (orden externa). Toca Guardar.',
    ],
    ejemplo:
      'Al cargador IP-301 se le pasó el cambio de motor por 30 horas. El técnico le cambia el lubricante: 30 L de Mobil Delvac Modern 15W40 tomados del inventario del Campamento El Callao. A US$ 8,40 el litro son US$ 252. Vienen marcados los filtros CAT 1R-1807 (aceite), 1R-0751 (combustible) y 360-8960 (separador de agua). Anota el horómetro, 14.925 h, y desde ahí el próximo cambio toca a las 15.425 h.',
    ojo: [
      'La mano de obra no se anota aquí: la pone la oficina al valorizar la orden.',
      'Si el inventario no alcanza, la app no deja sacar más de lo que hay: registra primero la compra o usa "Compra puntual".',
    ],
  },
  inspeccion: {
    titulo: 'Inspección de presión y desgaste de neumáticos',
    para:
      'Mide la presión y la profundidad de cada neumático. Con eso la app proyecta cuántos km u horas le quedan hasta 1,5 mm, calcula el dinero que se pierde por baja presión y avisa de los duales desparejos.',
    pasos: [
      'Hazla frente al equipo, con la tablet o el teléfono. Mide la presión en frío: antes de rodar o con 3 horas parado.',
      'Escribe primero el odómetro u horómetro de hoy (obligatorio) y toca "Empezar la inspección".',
      'En cada posición anota la presión que encontraste y cómo la dejaste: igual, a la ideal u otra. La app no guarda sin las dos.',
      'Anota la profundidad de 3 ranuras (exterior, centro e interior), en mm enteros, y el estado de la válvula.',
      'Si salta una alerta (desgaste irregular, duales con más de 3 mm de diferencia, profundidad que sube), revisa ese neumático en el momento y marca lo que encontraste.',
      'Toca "Guardar inspección".',
    ],
    ejemplo:
      'En la inspección del 28 de diciembre en Inversiones El Progreso salieron tres casos. Volteo IP-101, eje 2 derecha exterior: 2 mm, crítico, a sustituir ya. Volteo IP-102, eje 3 derecha interior: rodó a 75 psi cuando debía ir a 100, y eso se paga en desgaste y combustible. Roquero IP-201, eje 2 izquierdo: el dual interior tenía 5 mm menos que el exterior, así que hay que revisar presión y medidas del par.',
    ojo: [
      'Profundidad en mm enteros: no se mide 33,5 mm.',
      'Si un eje no tiene presión ideal definida, se usa la del fabricante del neumático. Defínela en "Presiones ideales" de la ficha del equipo.',
    ],
  },
  combustible: {
    titulo: 'Registrar una carga de combustible',
    para: 'Con las cargas se calcula el rendimiento (km por litro o litros por hora) de cada equipo y el costo del combustible en su costo por km u hora.',
    pasos: [
      'Abre la ficha del equipo y, en Combustible, toca "Registrar carga". En la tablet del patio es ⛽ Combustible.',
      'Escribe el odómetro u horómetro: sin él no se calcula el rendimiento.',
      'Anota los litros y el costo total sin IVA. Si la factura es en Bs, toca "Factura en Bs" y pon la tasa BCV del día de la factura.',
      'Deja marcado "Se llenó el tanque" si lo llenaste: el rendimiento se calcula entre tanques llenos.',
      'Si le echaste aditivo, márcalo con su cantidad en ml. Toca Guardar.',
    ],
    ejemplo:
      'El volteo IP-101 carga cada dos días en la estación de Matanzas, unos 306 L a US$ 0,50 (US$ 153). Entre dos llenos recorre unos 670 km: da cerca de 2,2 km/L, lo esperable para un volteo cargado en carretera. El roquero IP-201 se surte en el tanque del campamento, unos 700 L cada dos días, cerca de 40 L por hora de trabajo.',
    ojo: ['Los montos van sin IVA: es crédito fiscal. Si tu empresa no lo recupera, la norma interna dice cómo sumarlo.'],
  },
  valorizacion: {
    titulo: 'Valorizar una orden de servicio para contabilidad',
    para:
      'Cada orden suma lo que costó el trabajo: los materiales (que ya traen su costo) y la mano de obra y otros gastos que anota la oficina con el analista. La app no calcula la mano de obra.',
    pasos: [
      'En Valorización filtra por fechas y elige "Sin valorizar".',
      'Abre la orden: ves los materiales de cada servicio y los movimientos de neumáticos.',
      'Agrega la mano de obra, con tipo, cuenta, descripción y monto sin IVA. Deja vacío el proveedor si es personal propio. El monto admite operaciones, como =2*3*8.',
      'Revisa el total y toca "✓ Marcar valorizada". Queda en el campamento (centro de costo) del equipo en ese momento.',
      'Al cierre toca "Exportar para contabilidad": el archivo trae solo lo valorizado, por centro de costo y cuenta.',
    ],
    ejemplo:
      'La orden del cambio de motor del cargador IP-301 trae US$ 252 de lubricante más sus filtros. La oficina anota la mano de obra: 2 mecánicos durante 3 horas a US$ 8 la hora. Escribe =2*3*8 y queda en US$ 48, en la cuenta Motor. Al marcarla valorizada queda en el Campamento Mina El Callao (CC-200).',
    ojo: [
      'Si el servicio ya trae mano de obra, la app te avisa para que no la cobres dos veces.',
      'Para corregir una orden valorizada, tócala y "Reabrir para corregir". El técnico de campo no puede.',
    ],
  },
}

/** Orden en que salen en el manual: el trabajo de todos los días primero. */
export const ORDEN_MANUAL: ClaveAyuda[] = ['lectura', 'lectura_campo', 'servicio', 'inspeccion', 'combustible', 'valorizacion']
