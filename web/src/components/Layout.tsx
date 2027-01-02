import { Version } from './version'
import { AvisoEmergencias } from './alertas'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useSesion } from '../lib/sesion'
import { useEmpresa } from '../lib/empresa'
import { fechaHora } from '../lib/formato'
import { ROLES, ROLES_CORTO } from '../lib/catalogos'
import { Cargando, Pill } from './ui'

import { ListaMedidas } from './medidaNeumatico'
import { RANURA, abrirOtraCuenta } from '../lib/ranura'

export default function Layout() {
  const { yo, salir } = useSesion()
  const location = useLocation()
  const e = useEmpresa()
  const [msg, setMsg] = useState<string | null>(null)
  const base = `/e/${e.empresa?.id ?? ''}`
  // Avisos de los formularios (p. ej. "ACTUALIZADO KM … en REGISTRO LECTURA")
  useEffect(() => {
    const oir = (x: Event) => setMsg((x as CustomEvent<string>).detail)
    window.addEventListener('flota-aviso', oir)
    return () => window.removeEventListener('flota-aviso', oir)
  }, [])
  const varias = yo?.esSarego || (yo?.membresias.length ?? 0) > 1
  const rolCorto = e.rol === 'sarego' ? (yo?.esGestion ? 'Admin app' : 'Ingeniero') : e.rol ? ROLES_CORTO[e.rol] : ''
  // El título de la pestaña dice el rol: con varias cuentas abiertas se distingue cada una
  useEffect(() => {
    if (e.empresa) document.title = `${rolCorto ? rolCorto + ' · ' : ''}${e.empresa.nombre} · Cuídalo IA`
  }, [rolCorto, e.empresa])

  const sincronizar = async () => {
    const r = await e.sincronizarAhora()
    setMsg(r ?? 'Todo sincronizado con la nube.')
  }

  if (!e.empresa) {
    return e.error ? (
      <div className="contenido">
        <div className="aviso error">{e.error}</div>
        <p><Link to="/">Volver</Link></p>
      </div>
    ) : (
      <Cargando />
    )
  }

  return (
    <>
      {/* Medidas del ERP y comunes, para sugerir al escribir una medida */}
      <ListaMedidas />
      <header className="cabecera">
        <Link to={varias ? '/' : base} className="logo" title={varias ? 'Cambiar de empresa' : undefined}>
          <img src="/favicon.svg" alt="" width={26} height={26} /> {e.empresa.nombre}
        </Link>
        <nav>
          <NavLink to={base} end>{e.esCampo ? '🏠 Inicio' : 'Inicio'}</NavLink>
          <NavLink to={`${base}/activos`}>{e.esCampo ? '🚚 Equipos' : 'Activos'}</NavLink>
          {!e.esCampo && <NavLink to={`${base}/neumaticos`}>Neumáticos</NavLink>}
          {!e.esCampo && (
            <>
              <NavLink to={`${base}/combustible`}>Combustible</NavLink>
              <NavLink to={`${base}/lubricantes`}>Lubricantes</NavLink>
              <NavLink to={`${base}/costos`}>Costos</NavLink>
              <NavLink to={`${base}/flete`}>Flete</NavLink>
              <NavLink to={`${base}/informe`}>Informe</NavLink>
              <NavLink to={`${base}/semanal`}>Resumen IA</NavLink>
              <NavLink to={`${base}/mapa`}>Mapa</NavLink>
              <NavLink to={`${base}/conductores`}>Operadores</NavLink>
              <NavLink to={`${base}/hojas`}>Hojas</NavLink>
              {e.verCostos && <NavLink to={`${base}/valorizacion`}>Valorización</NavLink>}
            </>
          )}
          {e.esAdminEmpresa && <NavLink to={`${base}/mi-empresa`}>Mi empresa</NavLink>}
          {e.esAdminEmpresa && <NavLink to={`${base}/usuarios`}>Usuarios</NavLink>}
          <NavLink to={`${base}/ayuda`}>{e.esCampo ? '❓ Ayuda' : 'Ayuda'}</NavLink>
          {e.rol === 'sarego' && yo?.esGestion && <NavLink to={`${base}/empresa`}>Empresa</NavLink>}
        </nav>
        <div className="usuario">
          {!e.online && <span className="pill alerta">Sin internet</span>}
          {e.enCola > 0 && (
            <button className="cola" onClick={() => void sincronizar()} title="Cambios guardados en este equipo, pendientes de subir">
              {e.enCola} sin subir
            </button>
          )}
          <button className="chico" disabled={e.sincronizando || !e.online} onClick={() => void sincronizar()} title={e.ultimaSync ? 'Última: ' + fechaHora(e.ultimaSync) : 'Nunca sincronizado'}>
            {e.sincronizando ? 'Sincronizando…' : '⟳ Sincronizar'}
          </button>
          <span className="ocultar-movil">
            {yo?.nombre} · {e.rol === 'sarego' ? (yo?.esGestion ? 'Administrador de Cuídalo IA' : 'Ingeniero autorizado') : e.rol ? ROLES[e.rol] : ''}
          </span>
          <span className="solo-movil rol-corto" title={yo?.nombre ?? undefined}>
            {e.rol === 'sarego' ? (yo?.esGestion ? 'Admin app' : 'Ingeniero') : e.rol ? ROLES_CORTO[e.rol] : ''}
          </span>
          {!e.esCampo && (
            <button className="chico ocultar-movil" onClick={abrirOtraCuenta} title="Abre una pestaña nueva donde puedes entrar con otra cuenta, independiente de esta">＋ Otra cuenta</button>
          )}
          {RANURA && <span className="pill" title="Esta pestaña tiene su propia cuenta">Pestaña aparte</span>}
          <button className="chico" onClick={() => void salir()}>Salir</button>
        </div>
      </header>
      <main className={'contenido' + (e.esCampo ? ' modo-campo' : '')}>
        <div className="pila" style={{ marginBottom: 12 }}>
          <AvisoEmergencias />
          {e.empresa.plan === 'gratis' && e.rol === 'sarego' && <span><Pill>Versión gratis</Pill></span>}
          {e.bloqueo.estado === 'aviso' && (
            <div className="aviso alerta">
              Este equipo lleva {e.bloqueo.diasSinSync} días sin sincronizar con la nube. Conéctate a internet y
              sincroniza: en {e.bloqueo.diasRestantes} días la app se tranca y no podrás ver reportes ni costos.
            </div>
          )}
          {e.bloqueo.estado === 'bloqueada' && (
            <div className="aviso error">
              <b>App trancada:</b> este equipo lleva {e.bloqueo.diasSinSync} días sin sincronizar. Puedes seguir cargando
              datos, pero los reportes y los costos vuelven cuando sincronices con internet.
            </div>
          )}
          {e.bloqueo.estado === 'sin_copia' && e.rol !== 'sarego' && !e.sincronizando && (
            <div className="aviso alerta">Este equipo todavía no tiene la copia de la flota. Conéctate a internet para descargarla.</div>
          )}
          {e.motivoSoloLectura && e.rol !== 'consulta' && <div className="aviso alerta">{e.motivoSoloLectura}</div>}
          {e.error && e.online && <div className="aviso error">No se pudo sincronizar: {e.error}</div>}
          {e.rechazos.length > 0 && (
            <div className="aviso error">
              {e.rechazos.length} cambios no se aceptaron en la nube. <Link to={base}>Ver el detalle en Inicio</Link>.
            </div>
          )}
          {msg && (
            <div className="aviso" onClick={() => setMsg(null)} role="status">
              {msg}
            </div>
          )}
        </div>
        {e.cargando ? <Cargando /> : e.esCampo && !rutaDeCampo(location.pathname) ? (
          <div className="campo pila" style={{ alignItems: 'flex-start' }}>
            <div className="campo-nota">Esta pantalla no es para el <b>Técnico de campo</b>.</div>
            <Link to={base} className="boton campo-grande" style={{ padding: '0 28px' }}>🏠 Volver al inicio</Link>
          </div>
        ) : <Outlet />}
        <Version />
      </main>
    </>
  )
}

/** Lo que abre el técnico de campo: inicio, activos (con su ficha) y neumáticos. */
export function rutaDeCampo(ruta: string): boolean {
  const resto = ruta.replace(/^\/e\/[^/]+/, '')
  return resto === '' || resto === '/' || /^\/(activos|neumaticos|ayuda)(\/|$)/.test(resto)
}
