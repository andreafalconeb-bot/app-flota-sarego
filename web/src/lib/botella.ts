// Andrea (12/dic/2026): el número de botella del laboratorio es delicado: es
// la llave con la que el informe PDF cae en un equipo y componente. Se
// confirma dos veces: escaneando el código de la botella y escribiéndolo,
// o escribiéndolo dos veces. La base también lo exige (migración 0166).

export type ViaBotella = 'escaneo' | 'doble'

// El formato del número no se valida: hoy es "p" + dígitos (p000324191, y
// el QR trae ese mismo texto), pero puede crecer o cambiar (Andrea,
// 12/dic/2026). La llave es lo que dice la etiqueta, confirmado dos veces.

export interface EstadoBotella {
  /** Lo escrito, sin espacios a los lados (null si quedó vacío). */
  valor: string | null
  /** Si es distinto de la botella que ya tenía la muestra. */
  cambio: boolean
  /** Se puede guardar: sin cambio, vacío permitido o confirmado. */
  listo: boolean
  via: ViaBotella | null
  problema: string | null
}

export function normalizarBotella(s: string | null | undefined): string {
  return (s ?? '').trim().toUpperCase().replace(/\s+/g, '')
}

/**
 * ¿Lo escrito es lo que dice el código escaneado? Igual, o una de las partes
 * del código (el QR puede traer un enlace o más datos: "…?botella=P000020688").
 * No basta con que aparezca dentro de otra parte: "20688" no confirma
 * "P000020688".
 */
export function coincideConEscaneo(escrito: string, leido: string): boolean {
  const e = normalizarBotella(escrito)
  const l = normalizarBotella(leido)
  if (e.length < 4 || !l) return false
  if (e === l) return true
  return l.split(/[^A-Z0-9-]+/).some((parte) => parte === e)
}

export function estadoBotella(p: {
  inicial?: string | null
  escrito: string
  repetido: string
  leido: string | null
  opcional?: boolean
}): EstadoBotella {
  const valor = p.escrito.trim() || null
  const cambio = normalizarBotella(valor) !== normalizarBotella(p.inicial)
  const base = { valor, cambio }
  if (!cambio) return { ...base, listo: valor != null || !!p.opcional, via: null, problema: valor || p.opcional ? null : 'Escribe el número de botella.' }
  if (!valor) return { ...base, listo: !!p.opcional, via: null, problema: p.opcional ? null : 'Escribe el número de botella.' }
  if (normalizarBotella(valor).length < 4) return { ...base, listo: false, via: null, problema: 'El número de botella está incompleto.' }
  if (p.leido) {
    if (coincideConEscaneo(valor, p.leido)) return { ...base, listo: true, via: 'escaneo', problema: null }
    return { ...base, listo: false, via: null, problema: `Lo escrito no coincide con el código escaneado (${p.leido.trim()}). Revisa la botella.` }
  }
  if (!p.repetido.trim()) return { ...base, listo: false, via: null, problema: 'Escanea el código de la botella o escribe el número otra vez para confirmarlo.' }
  if (normalizarBotella(p.repetido) === normalizarBotella(valor)) return { ...base, listo: true, via: 'doble', problema: null }
  return { ...base, listo: false, via: null, problema: 'Los dos números no coinciden. Revisa la etiqueta de la botella.' }
}

/** Lo que se manda a la base junto con la botella cuando cambia. */
export function camposVerificacion(e: EstadoBotella): { numero_botella: string | null; botella_verificacion?: ViaBotella; botella_verificada_at?: string } {
  if (!e.valor) return { numero_botella: null }
  return { numero_botella: e.valor, botella_verificacion: e.via ?? undefined, botella_verificada_at: new Date().toISOString() }
}
