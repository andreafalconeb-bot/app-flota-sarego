/**
 * Cuentas independientes por pestaña (Andrea, 2/ene/2027: "abrir la página con varios roles a la
 * vez, independientes en cada hoja del explorador"). La pestaña normal usa la sesión y la copia
 * local de siempre (la tablet de campo no cambia). Una pestaña abierta con "Otra cuenta" lleva
 * `?sesion=<id>`: ese id queda en la memoria de la pestaña (sessionStorage, sobrevive a recargar)
 * y separa la sesión, la copia local (IndexedDB) y los datos guardados de esa cuenta.
 */
const CLAVE = 'cuidalo-ranura'

export function leerRanura(busqueda: string, memoria: Pick<Storage, 'getItem' | 'setItem'> | null): string {
  const delEnlace = new URLSearchParams(busqueda).get('sesion')
  const limpia = (v: string | null) => (v && /^[a-z0-9]{1,16}$/i.test(v) ? v.toLowerCase() : '')
  const r = limpia(delEnlace)
  if (r) {
    try { memoria?.setItem(CLAVE, r) } catch { /* sin memoria */ }
    return r
  }
  try { return limpia(memoria?.getItem(CLAVE) ?? null) } catch { return '' }
}

function calcular(): string {
  if (typeof window === 'undefined') return ''
  let memoria: Storage | null = null
  try { memoria = window.sessionStorage } catch { /* bloqueado */ }
  const r = leerRanura(window.location.search, memoria)
  if (new URLSearchParams(window.location.search).has('sesion')) {
    const u = new URL(window.location.href)
    u.searchParams.delete('sesion')
    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
  }
  return r
}

/** '' en la pestaña normal; el id de la cuenta aparte en una pestaña de "Otra cuenta". */
export const RANURA = calcular()

/** Prefijo para todo lo que se guarda en el equipo por cuenta. */
export const enRanura = (clave: string) => (RANURA ? `${clave}~${RANURA}` : clave)

/** Abre una pestaña nueva con una cuenta independiente. */
export function abrirOtraCuenta() {
  const id = Math.random().toString(36).slice(2, 10)
  window.open(`/?sesion=${id}`, '_blank', 'noopener')
}
