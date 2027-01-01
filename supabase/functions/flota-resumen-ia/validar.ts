// Ningún número inventado (Andrea, 31/dic/2026): cada número que escribe la IA tiene
// que estar en los hechos que se le dieron. Igual que numerosInventados en
// web/src/lib/resumenSemanal.ts del repo app-flota-sarego (con pruebas allá); si se
// cambia uno, se cambia el otro.

/** Números escritos en un texto: "1.250,5" → 1250.5, "3,5" → 3.5, "1,250" → 1250 si va en miles. */
export function numerosEnTexto(t: string): number[] {
  const out: number[] = []
  for (const m of t.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const s = m[0]
    let v: number
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) v = Number(s.replace(/\./g, '').replace(',', '.'))
    else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) v = Number(s.replace(/,/g, ''))
    else if (/^\d+,\d+$/.test(s)) v = Number(s.replace(',', '.'))
    else if (/^\d+\.\d+$/.test(s)) v = Number(s)
    else {
      for (const p of s.split(/[.,]/)) out.push(Number(p))
      continue
    }
    if (Number.isFinite(v)) out.push(v)
  }
  return out
}

/** Todos los números que hay en los hechos (valores y los que van dentro de textos). */
export function numerosDe(x: unknown, acc = new Set<number>()): Set<number> {
  if (typeof x === 'number' && Number.isFinite(x)) {
    acc.add(x)
    acc.add(Math.round(x))
    acc.add(Math.round(x * 10) / 10)
  } else if (typeof x === 'string') {
    for (const n of numerosEnTexto(x)) acc.add(n)
    for (const m of x.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)) {
      acc.add(Number(m[1]))
      acc.add(Number(m[2]))
      acc.add(Number(m[3]))
    }
  } else if (Array.isArray(x)) {
    acc.add(x.length)
    for (const y of x) numerosDe(y, acc)
  } else if (x && typeof x === 'object') {
    for (const y of Object.values(x)) numerosDe(y, acc)
  }
  return acc
}

const LIBRES = new Set<number>([0, 1, 2, 3, 4, 5, 6, 7, 15, 30, 90, 100, 24, 48])

export function numerosInventados(texto: string, hechos: unknown): number[] {
  const validos = numerosDe(hechos)
  const cerca = (n: number) => [...validos].some((v) => Math.abs(v - n) <= Math.max(0.05, Math.abs(v) * 0.005))
  return [...new Set(numerosEnTexto(texto))].filter((n) => !LIBRES.has(n) && !validos.has(n) && !cerca(n))
}
