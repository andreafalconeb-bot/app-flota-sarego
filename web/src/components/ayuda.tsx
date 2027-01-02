import { AYUDAS, EMPRESA_EJEMPLO, type ClaveAyuda } from '../lib/ayuda'

/** Contenido de una ayuda: para qué, pasos, ejemplo y lo que conviene saber. */
export function ContenidoAyuda({ clave }: { clave: ClaveAyuda }) {
  const a = AYUDAS[clave]
  return (
    <div className="ayuda-contenido">
      <p>{a.para}</p>
      <ol>{a.pasos.map((p) => <li key={p}>{p}</li>)}</ol>
      <div className="ayuda-ejemplo">
        <b>Ejemplo · {EMPRESA_EJEMPLO}</b>
        <span className="chico sec"> (empresa de ejemplo)</span>
        <p>{a.ejemplo}</p>
      </div>
      {a.ojo && a.ojo.length > 0 && (
        <ul className="ayuda-ojo">{a.ojo.map((o) => <li key={o}>{o}</li>)}</ul>
      )}
    </div>
  )
}

/**
 * "¿Cómo se hace?" plegable, arriba de cada operación. Cerrado no estorba; abierto
 * explica los pasos con el caso de la empresa de ejemplo.
 */
export function PanelAyuda({ clave, grande }: { clave: ClaveAyuda; grande?: boolean }) {
  return (
    <details className={'ayuda-panel' + (grande ? ' grande' : '')}>
      <summary>❓ ¿Cómo se hace? · con un ejemplo</summary>
      <ContenidoAyuda clave={clave} />
    </details>
  )
}
