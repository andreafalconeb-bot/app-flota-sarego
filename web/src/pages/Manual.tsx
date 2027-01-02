import { AYUDAS, EMPRESA_EJEMPLO, ORDEN_MANUAL } from '../lib/ayuda'
import { ContenidoAyuda } from '../components/ayuda'

/**
 * Manual de uso: las mismas ayudas de cada pantalla, juntas y para imprimir
 * (lib/ayuda.ts es la única fuente).
 */
export default function Manual() {
  return (
    <div className="pila manual">
      <div className="fila-entre">
        <h1>Ayuda y manual</h1>
        <button onClick={() => window.print()}>🖨 Imprimir o guardar en PDF</button>
      </div>
      <p className="chico" style={{ margin: 0 }}>
        Cada operación explicada paso a paso con un caso de <b>{EMPRESA_EJEMPLO}</b>, una empresa de ejemplo con camiones y maquinaria
        pesada en Puerto Ordaz y El Callao. La misma explicación aparece en cada pantalla, en “¿Cómo se hace?”.
      </p>
      <nav className="tarjeta manual-indice">
        <b>Contenido</b>
        <ol>{ORDEN_MANUAL.map((k) => <li key={k}><a href={`#ayuda-${k}`}>{AYUDAS[k].titulo}</a></li>)}</ol>
      </nav>
      {ORDEN_MANUAL.map((k) => (
        <section key={k} id={`ayuda-${k}`} className="tarjeta pila manual-seccion">
          <h2>{AYUDAS[k].titulo}</h2>
          <ContenidoAyuda clave={k} />
        </section>
      ))}
    </div>
  )
}
