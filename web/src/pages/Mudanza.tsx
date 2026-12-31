// Pantalla del dominio viejo: sube lo pendiente y pasa a cuidaloia.app.
import { useEffect, useState } from 'react'
import { destinoNuevo, mudarChofer, pendientesLocales, subirTodo } from '../lib/mudanza'
import { LEMA, NOMBRE, PANEL } from '../lib/marca'

export function Mudanza({ onQuedarse }: { onQuedarse: () => void }) {
  const [estado, setEstado] = useState<'revisando' | 'pasando' | 'pendiente'>('revisando')
  const [quedan, setQuedan] = useState(0)
  const destino = destinoNuevo()
  const chofer = destino.includes('/chofer/')

  const intentar = async () => {
    setEstado('revisando')
    if (chofer) await mudarChofer(destino.split('/chofer/')[1]?.split('?')[0] ?? null)
    const n = (await pendientesLocales()) ? await subirTodo() : 0
    setQuedan(n)
    if (n === 0) {
      setEstado('pasando')
      setTimeout(() => location.replace(destino), 2500)
    } else setEstado('pendiente')
  }
  useEffect(() => { void intentar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <div className="tarjeta pila" style={{ maxWidth: 460 }}>
        <h1 style={{ margin: 0 }}>{NOMBRE}</h1>
        <span className="sec">{LEMA}</span>
        <p style={{ margin: 0 }}>La app ahora está en <b>{PANEL.replace('https://', '')}</b>.</p>
        {estado === 'revisando' && <p className="sec" style={{ margin: 0 }}>Revisando que no quede nada sin subir en este equipo…</p>}
        {estado === 'pasando' && (
          <>
            <p style={{ margin: 0 }}>Todo está en la nube. Te llevamos a la nueva dirección{chofer ? '' : '; entra con tu mismo correo y contraseña'}.</p>
            <p className="sec chico" style={{ margin: 0 }}>Si tenías la app en la pantalla de inicio, bórrala y agrégala de nuevo desde la nueva dirección.</p>
            <a className="boton primario" href={destino}>Ir ahora</a>
          </>
        )}
        {estado === 'pendiente' && (
          <>
            <p className="aviso alerta" style={{ margin: 0 }}>
              En este equipo hay {quedan} {quedan === 1 ? 'cambio que no ha subido' : 'cambios que no han subido'} a la nube. Para no perderlos, súbelos antes de pasar:
              conéctate a internet y entra con tu cuenta aquí mismo.
            </p>
            <div className="fila">
              <button className="primario" onClick={() => void intentar()}>Reintentar</button>
              <button onClick={onQuedarse}>Entrar aquí para subirlos</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Franja en el dominio viejo mientras se suben los cambios pendientes. */
export function FranjaMudanza() {
  const [n, setN] = useState<number | null>(null)
  useEffect(() => {
    const t = setInterval(() => void pendientesLocales().then(setN), 5000)
    void pendientesLocales().then(setN)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="aviso alerta chico" style={{ margin: 0, borderRadius: 0, textAlign: 'center' }}>
      La app se mudó a <b>{PANEL.replace('https://', '')}</b>.{' '}
      {n ? `Faltan ${n} cambios por subir: sincroniza y después pasa.` : 'Ya no queda nada por subir.'}{' '}
      {n === 0 && <a href={destinoNuevo()}>Ir a la nueva</a>}
    </div>
  )
}
