import { useEffect, useState } from 'react'
import { VERSION, actualizarAhora, alCambiarVersion, hayVersionNueva } from '../lib/version'

/** "Versión 31/dic 13:40" y, si hay una nueva, el botón para ponerla. */
export function Version({ tablero = false }: { tablero?: boolean }) {
  const [nueva, setNueva] = useState(hayVersionNueva())
  useEffect(() => alCambiarVersion(() => setNueva(hayVersionNueva())), [])
  return (
    <div className="version-app">
      <span>Versión {VERSION}</span>
      {nueva && (tablero
        ? <span> · hay una nueva: se pone al apagar el tablero</span>
        : <> · <button className="chico" onClick={actualizarAhora}>Actualizar a la nueva</button></>)}
    </div>
  )
}
