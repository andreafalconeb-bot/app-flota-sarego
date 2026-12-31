import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { instalarActualizacion } from './lib/version'
import { ProveedorSesion } from './lib/sesion'
import App from './App'
import { enDominioViejo } from './lib/mudanza'
import { FranjaMudanza, Mudanza } from './pages/Mudanza'
import './estilos.css'
import { instalarCalculoAlSalir } from './components/ui'

instalarActualizacion()
// Operaciones en los campos numéricos: al salir del campo queda el resultado
instalarCalculoAlSalir()

const raiz = createRoot(document.getElementById('root')!)
const app = (franja: boolean) => (
  <StrictMode>
    {franja && <FranjaMudanza />}
    <BrowserRouter>
      <ProveedorSesion>
        <App />
      </ProveedorSesion>
    </BrowserRouter>
  </StrictMode>
)
// Dominio viejo (flota.distribuidorasarego.com): se sube lo pendiente y se pasa a
// cuidaloia.app. "Entrar aquí" deja usar la app vieja solo para subir lo que falta.
if (enDominioViejo() && sessionStorage.getItem('mudanza-quedarse') !== '1') {
  raiz.render(<Mudanza onQuedarse={() => { sessionStorage.setItem('mudanza-quedarse', '1'); raiz.render(app(true)) }} />)
} else {
  raiz.render(app(enDominioViejo()))
}
