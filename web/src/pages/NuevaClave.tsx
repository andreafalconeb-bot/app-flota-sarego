import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { ErrorMsg } from '../components/ui'

/**
 * Llega desde el correo de "¿Olvidaste tu contraseña?" (Edge Function
 * recuperar-clave del repo retail). El código del enlace se usa al guardar,
 * no al abrir: así no lo gasta un antivirus que revise el correo.
 */
export default function NuevaClave() {
  const [codigo] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('c'))
  const [verificado, setVerificado] = useState(false)
  const [clave, setClave] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [vencido, setVencido] = useState(!codigo)
  const [enviando, setEnviando] = useState(false)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (clave.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.')
    if (clave !== repetir) return setError('Las dos contraseñas no coinciden.')
    setEnviando(true)
    setError(null)
    try {
      if (!verificado) {
        const v = await supabase.auth.verifyOtp({ token_hash: codigo!, type: 'recovery' })
        if (v.error) {
          if (/expired|invalid|not found/i.test(v.error.message)) setVencido(true)
          else setError('No se pudo comprobar el enlace. Revisa tu internet e inténtalo otra vez.')
          return
        }
        // Las tres apps son independientes (Andrea, 31/dic/2026): un enlace de una
        // cuenta de otra app no cambia nada aquí
        const { data: esDeAqui } = await supabase.rpc('cuenta_de_app', { p_app: 'flota' })
        if (esDeAqui !== true) {
          await supabase.auth.signOut({ scope: 'local' })
          window.history.replaceState(null, '', '/nueva-clave')
          setError('Este enlace no es de una cuenta de esta app. Cada app tiene sus propias cuentas: pide la recuperación desde la app que usas.')
          return
        }
        setVerificado(true)
        // El código ya se usó: que no quede en la barra ni en el historial
        window.history.replaceState(null, '', '/nueva-clave')
      }
      const r = await supabase.auth.updateUser({ password: clave })
      // "Igual a la anterior" también sirve: ya entró y conserva la que tenía
      if (r.error && r.error.code !== 'same_password') {
        setError(r.error.code === 'weak_password' ? 'Esa contraseña es muy fácil de adivinar. Elige otra.' : r.error.message)
        return
      }
      const { data } = await supabase.auth.getUser()
      if (data.user) await supabase.from('profiles').update({ debe_cambiar_password: false }).eq('id', data.user.id)
      // Cierra las sesiones abiertas en otros equipos
      await supabase.auth.signOut({ scope: 'others' })
      window.location.replace('/')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      {vencido ? (
        <div className="tarjeta pila" style={{ width: 'min(380px, 100%)', gap: 14 }}>
          <h1>El enlace ya no sirve</h1>
          <p style={{ margin: 0 }}>Venció, ya se usó o pediste otro después. Pide uno nuevo desde la pantalla de entrada.</p>
          <button className="primario" onClick={() => window.location.replace('/?recuperar=1')}>Pedir otro enlace</button>
        </div>
      ) : (
        <form className="tarjeta pila" style={{ width: 'min(380px, 100%)', gap: 14 }} onSubmit={(e) => void guardar(e)}>
          <h1>Crea una contraseña nueva</h1>
          <p className="sec chico" style={{ margin: 0 }}>Al guardar se cierra tu sesión en los demás equipos.</p>
          <label className="campo">
            <span>Contraseña nueva</span>
            <input type="password" autoComplete="new-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
          </label>
          <label className="campo">
            <span>Repítela</span>
            <input type="password" autoComplete="new-password" required value={repetir} onChange={(e) => setRepetir(e.target.value)} />
          </label>
          <ErrorMsg error={error} />
          <button className="primario" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar y entrar'}</button>
        </form>
      )}
    </div>
  )
}
