import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import { ProveedorSesion } from './lib/sesion'
import App from './App'
import './estilos.css'
import { instalarCalculoAlSalir } from './components/ui'

registerSW({ immediate: true })
// Operaciones en los campos numéricos: al salir del campo queda el resultado
instalarCalculoAlSalir()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ProveedorSesion>
        <App />
      </ProveedorSesion>
    </BrowserRouter>
  </StrictMode>,
)
