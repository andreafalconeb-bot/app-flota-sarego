import { useState, type FormEvent } from 'react'
import { entrar } from '../lib/entrar'
import { ErrorMsg, CampoClave } from '../components/ui'
import { RANURA } from '../lib/ranura'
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
    // El enlace de una pantalla de monitoreo no es de conductor: se abre la pantalla
    const mon = enlace.match(/\/monitor\/([a-f0-9]{32,})/i)
    if (mon) return ir(`/monitor/${mon[1]}`)
    const t = tokenDeEnlace(enlace)
    if (!t) return setError('Ese no parece tu enlace de operador (termina en /operador/ y unas letras y números). Cópialo completo del mensaje de WhatsApp.')
    try { localStorage.setItem('flota-chofer-token', t) } catch { /* sin espacio */ }
    ir(`/operador/${t}`)
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError(null)
    setError(await entrar(email, clave))
    setEnviando(false)
  }

  if (olvide) return <OlvideClave correo={email} onVolver={() => setOlvide(false)} />

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form className="tarjeta pila" style={{ width: 'min(380px, 100%)', gap: 14 }} onSubmit={(e) => void enviar(e)}>
        <div className="fila">
          <img src="/favicon.svg" alt="" width={40} height={40} />
          <div>
            <h1>Cuídalo IA</h1>
            <div className="sec chico"><b>Observa · Detecta · Alerta</b><br />Cuida la vida útil de tus equipos y la continuidad de tu operación</div>
          </div>
        </div>
        {RANURA && <div className="aviso">Pestaña aparte: la cuenta con la que entres aquí es independiente de las otras pestañas.</div>}
        <label className="campo">
          <span>Correo</span>
          <input id="email" type="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="campo">
          <span>Contraseña</span>
          <CampoClave id="clave" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
        </label>
        <ErrorMsg error={error} />
        <button className="primario" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
        <button type="button" onClick={() => setOlvide(true)}>¿Olvidaste tu contraseña?</button>
        <p className="sec chico" style={{ margin: 0 }}>
          ¿No tienes usuario? Te lo da tu distribuidor o el administrador de tu empresa.
        </p>
        {!chofer ? (
          <button type="button" className="chico" onClick={() => { setError(null); setChofer(true) }}>Soy operador</button>
        ) : (
          <div className="pila" style={{ gap: 8 }}>
            <label className="campo">
              <span>Pega tu enlace de conductor (o el de una pantalla de monitoreo)</span>
              <input value={enlace} onChange={(x) => setEnlace(x.target.value)} placeholder="https://…/operador/…" autoCapitalize="off" autoCorrect="off" />
            </label>
            <button type="button" className="primario" onClick={entrarChofer}>Entrar como operador</button>
            <span className="sec chico">Solo la primera vez: después la app abre directo tu pantalla.</span>
          </div>
        )}
      </form>
    </div>
  )
}
