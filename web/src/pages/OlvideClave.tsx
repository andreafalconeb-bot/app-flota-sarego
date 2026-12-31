import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { ErrorMsg } from '../components/ui'

/** Pide el enlace para recuperar la contraseña. No dice si el correo existe. */
export default function OlvideClave({ correo, onVolver }: { correo: string; onVolver: () => void }) {
  const [email, setEmail] = useState(correo)
  const [enviado, setEnviado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const pedir = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError(null)
    const { error } = await supabase.functions.invoke('recuperar-clave', { body: { email: email.trim(), app: 'flota' } })
    if (error) setError('No se pudo pedir el correo. Revisa tu internet e inténtalo otra vez.')
    else setEnviado(true)
    setEnviando(false)
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form className="tarjeta pila" style={{ width: 'min(380px, 100%)', gap: 14 }} onSubmit={(e) => void pedir(e)}>
        <h1>Recuperar contraseña</h1>
        {enviado ? (
          <>
            <div className="aviso ok">
              Si <b>{email.trim()}</b> tiene una cuenta, en unos minutos le llega un correo con un enlace para crear una contraseña nueva.
            </div>
            <p className="sec chico" style={{ margin: 0 }}>¿No llega? Revisa el correo no deseado. Si sigue sin llegar, pídele ayuda al administrador de tu empresa.</p>
          </>
        ) : (
          <>
            <p className="sec chico" style={{ margin: 0 }}>Escribe el correo con el que entras y te mandamos un enlace.</p>
            <label className="campo">
              <span>Correo</span>
              <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <ErrorMsg error={error} />
            <button className="primario" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar enlace'}</button>
          </>
        )}
        <button type="button" onClick={onVolver}>Volver a la entrada</button>
      </form>
    </div>
  )
}
