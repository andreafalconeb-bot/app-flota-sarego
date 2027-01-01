// Filtro contra inventos (Andrea, 7/dic/2026): una IA sola inventa números
// de parte que parecen reales. Solo se acepta una equivalencia si su
// referencia aparece tal cual (sin contar guiones, espacios ni
// mayúsculas) en el texto de la fuente que la IA cita, y si esa fuente
// también nombra la referencia que se buscó.

export type Fuente = { url: string; titulo: string; texto: string }
export type Propuesta = { marca: string; referencia: string; fuente: number }
export type Aceptada = { marca: string; referencia: string; fuente_url: string; fuente_texto: string }

export const normalizar = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '')

/** Un trozo del texto alrededor de la referencia, para mostrar de dónde salió. */
function trozo(texto: string, ref: string): string {
  const plano = texto.replace(/\s+/g, ' ')
  const i = normalizar(plano).indexOf(normalizar(ref))
  if (i < 0) return plano.slice(0, 200)
  // Aproxima la posición en el texto original
  const pos = Math.max(0, Math.floor((i / Math.max(1, normalizar(plano).length)) * plano.length) - 80)
  return plano.slice(pos, pos + 220)
}

export function validarPropuestas(buscada: { marca: string; referencia: string }, propuestas: Propuesta[], fuentes: Fuente[]): Aceptada[] {
  const refBuscada = normalizar(buscada.referencia)
  const vistas = new Set<string>()
  const aceptadas: Aceptada[] = []
  for (const p of propuestas) {
    const marca = String(p.marca ?? '').trim()
    const referencia = String(p.referencia ?? '').trim()
    const ref = normalizar(referencia)
    const f = fuentes[Number(p.fuente) - 1]
    // Referencia corta, igual a la buscada o sin fuente: no
    if (!marca || ref.length < 3 || ref === refBuscada || !f) continue
    const texto = normalizar(`${f.titulo} ${f.texto}`)
    if (!texto.includes(ref) || !texto.includes(refBuscada)) continue
    const clave = `${normalizar(marca)}|${ref}`
    if (vistas.has(clave)) continue
    vistas.add(clave)
    aceptadas.push({ marca, referencia, fuente_url: f.url, fuente_texto: trozo(`${f.titulo} ${f.texto}`, referencia) })
  }
  return aceptadas
}
