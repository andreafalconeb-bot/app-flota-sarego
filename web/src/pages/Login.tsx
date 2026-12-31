import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { ErrorMsg } from '../components/ui'
import OlvideClave from './OlvideClave'
import { useNavigate } from 'react-router-dom'
import { tokenDeEnlace } from './PortalChofer'

export default function Login() {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [olvide, setOlvide] = useState(() => new URLSearchParams(window.location.search).has('recuperar'))
  const [chofer, setChofer] = useState(false)
  const [enlace, setEnlace] = useState('')
  const ir = useNavigate()
  const entrarChofer = () => {
    const t = tokenDeEnlace(enlace)
    if (!t) return setError('Ese no parece tu enlace. Cópialo completo del mensaje de WhatsApp.')
    try { localStorage.setItem('flota-chofer-token', t) } catch { /* sin espacio */ }
    ir(`/chofer/${t}`)
  }

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: clave })
    if (error) setError(error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos.' : error.message)
    setEnviando(false)
  }

  if (olvide) return <OlvideClave correo={email} onVolver={() => setOlvide(false)} />

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form className="tarjeta pila" style={{ width: 'min(380px, 100%)', gap: 14 }} onSubmit={entrar}>
        <div className="fila">
          <img src="/favicon.svg" alt="" width={40} height={40} />
          <div>
            <h1>EnMarcha</h1>
            <div className="sec chico">Mantenimiento de flota: fluidos, combustible, neumáticos y costos</div>
          </div>
        </div>
        <label className="campo">
          <span>Correo</span>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="campo">
          <span>Contraseña</span>
          <input id="clave" type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
        </label>
        <ErrorMsg error={error} />
        <button className="primario" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" onClick={() => setOlvide(true)}>¿Olvidaste tu contraseña?</button>
        <p className="sec chico" style={{ margin: 0 }}>
          ¿No tienes usuario? Te lo da tu distribuidor o el administrador de tu empresa.
        </p>
        {!chofer ? (
          <button type="button" className="chico" onClick={() => { setError(null); setChofer(true) }}>Soy conductor</button>
        ) : (
          <div className="pila" style={{ gap: 8 }}>
            <label className="campo">
              <span>Pega el enlace que te llegó por WhatsApp</span>
              <input value={enlace} onChange={(x) => setEnlace(x.target.value)} placeholder="https://…/chofer/…" autoCapitalize="off" autoCorrect="off" />
            </label>
            <button type="button" className="primario" onClick={entrarChofer}>Entrar como conductor</button>
            <span className="sec chico">Solo la primera vez: después la app abre directo tu pantalla.</span>
          </div>
        )}
      </form>
    </div>
  )
}
