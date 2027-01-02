// Datos de la empresa para el membrete de la hoja de servicio y sus campamentos
// (Andrea, 2/ene/2027). Campamento = sitio = centro de costo; el inventario de
// lubricantes y filtros ya es por sitio.
import { useState } from 'react'
import { useEmpresa } from '../lib/empresa'
import { supabase } from '../lib/supabase'
import type { Sitio } from '../lib/tipos'
import { Campo, ErrorMsg, Modal, Vacio, mensajeError } from '../components/ui'

const MAX_LOGO = 300_000

/** Achica la imagen a lo que necesita un membrete (≤ 800 × 300 px) y la deja en data URL. */
async function prepararLogo(archivo: File): Promise<string> {
  if (!archivo.type.startsWith('image/')) throw new Error('El logo tiene que ser una imagen (PNG, JPG, SVG o WebP).')
  const url = URL.createObjectURL(archivo)
  try {
    const img = new Image()
    await new Promise<void>((ok, mal) => { img.onload = () => ok(); img.onerror = () => mal(new Error('No se pudo leer la imagen.')); img.src = url })
    let escala = Math.min(1, 800 / (img.naturalWidth || 800), 300 / (img.naturalHeight || 300))
    for (let i = 0; i < 5; i++) {
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round((img.naturalWidth || 800) * escala))
      c.height = Math.max(1, Math.round((img.naturalHeight || 300) * escala))
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      let datos = c.toDataURL('image/webp', 0.9)
      if (!datos.startsWith('data:image/webp')) datos = c.toDataURL('image/png')
      if (datos.length <= MAX_LOGO) return datos
      escala *= 0.7
    }
    throw new Error('La imagen es muy pesada aun achicada. Prueba con otra más sencilla.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export default function MiEmpresa() {
  const e = useEmpresa()
  const emp = e.empresa!
  const [f, setF] = useState(() => ({ nombre: emp.nombre, rif: emp.rif ?? '', telefono: emp.telefono ?? '', direccion: emp.direccion ?? '' }))
  const [logo, setLogo] = useState<string | null>(emp.logo ?? null)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [editar, setEditar] = useState<Partial<Sitio> | null>(null)

  if (!e.esAdminEmpresa) return <Vacio>Solo el administrador de la empresa ve esta sección.</Vacio>

  const guardar = async () => {
    setEnviando(true); setError(null); setOk(false)
    try {
      if (!f.nombre.trim()) throw new Error('Falta el nombre de la empresa.')
      const { error: x } = await supabase.from('flota_empresas').update({ nombre: f.nombre.trim(), rif: f.rif.trim() || null, telefono: f.telefono.trim() || null, direccion: f.direccion.trim() || null, logo }).eq('id', emp.id)
      if (x) throw new Error(x.message)
      await e.recargarEmpresa()
      setOk(true)
    } catch (x) {
      setError(mensajeError(x))
    } finally {
      setEnviando(false)
    }
  }

  const cambio = logo !== (emp.logo ?? null) || f.nombre !== emp.nombre || f.rif !== (emp.rif ?? '') || f.telefono !== (emp.telefono ?? '') || f.direccion !== (emp.direccion ?? '')
  const sitios = [...e.datos.sitios].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const enUso = (id: string) => e.datos.activos.filter((a) => a.sitio_id === id).length

  return (
    <div className="pila" style={{ gap: 14, maxWidth: 820 }}>
      <h1>Mi empresa</h1>
      <section className="tarjeta pila">
        <h2>Membrete de las hojas de servicio</h2>
        <div className="membrete">
          <div className="membrete-logo">{logo ? <img src={logo} alt="Logo" /> : <span className="sec chico">Sin logo</span>}</div>
          <div><b>{f.nombre || 'Nombre de la empresa'}</b><div className="sec chico">{[f.rif && `RIF ${f.rif}`, f.direccion, f.telefono].filter(Boolean).join(' · ')}</div></div>
        </div>
        <div className="fila">
          <label className="boton">
            {logo ? 'Cambiar logo' : 'Subir logo'}
            <input type="file" accept="image/*" hidden onChange={async (x) => {
              const a = x.target.files?.[0]; x.target.value = ''
              if (!a) return
              try { setError(null); setLogo(await prepararLogo(a)) } catch (y) { setError(mensajeError(y)) }
            }} />
          </label>
          {logo && <button onClick={() => setLogo(null)}>Quitar logo</button>}
          <span className="sec chico">Mejor horizontal y con fondo blanco o transparente. Sale en blanco y negro si la hoja se fotocopia.</span>
        </div>
        <div className="grid grid-2">
          <Campo etiqueta="Razón social"><input value={f.nombre} onChange={(x) => setF({ ...f, nombre: x.target.value })} /></Campo>
          <Campo etiqueta="RIF"><input value={f.rif} onChange={(x) => setF({ ...f, rif: x.target.value })} /></Campo>
          <Campo etiqueta="Teléfono"><input value={f.telefono} onChange={(x) => setF({ ...f, telefono: x.target.value })} /></Campo>
          <Campo etiqueta="Dirección"><input value={f.direccion} onChange={(x) => setF({ ...f, direccion: x.target.value })} /></Campo>
        </div>
        <ErrorMsg error={error} />
        {ok && <div className="aviso ok">Guardado.</div>}
        <div className="fila">
          <button className="primario" disabled={enviando || !e.online || !cambio} onClick={() => void guardar()}>{enviando ? 'Guardando…' : 'Guardar'}</button>
          {!e.online && <span className="sec chico">Los datos de la empresa se guardan con internet.</span>}
        </div>
      </section>

      <section className="tarjeta pila">
        <div className="fila" style={{ justifyContent: 'space-between' }}>
          <div>
            <h2>Campamentos / centros de costo</h2>
            <div className="sec chico">Cada activo va en un campamento: sale en su hoja de servicio y el inventario de lubricantes y filtros se lleva por campamento.</div>
          </div>
          <button className="primario" onClick={() => setEditar({ nombre: '', centro_costo: '', direccion: '' })}>+ Campamento</button>
        </div>
        {!sitios.length ? <Vacio>Todavía no hay campamentos.</Vacio> : (
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Campamento</th><th>Código contable</th><th>Activos</th><th /></tr></thead>
              <tbody>
                {sitios.map((s) => (
                  <tr key={s.id}>
                    <td><b>{s.nombre}</b>{s.direccion && <div className="sec chico">{s.direccion}</div>}</td>
                    <td>{s.centro_costo || <span className="sec">—</span>}</td>
                    <td>{enUso(s.id)}</td>
                    <td><div className="fila" style={{ justifyContent: 'flex-end' }}>
                      <button className="chico" onClick={() => setEditar(s)}>Editar</button>
                      {enUso(s.id) === 0 && <button className="chico" onClick={() => { if (confirm(`¿Borrar el campamento ${s.nombre}?`)) void e.borrar('sitios', s.id) }}>Borrar</button>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <span className="sec chico">Para poner un activo en su campamento: Activos → el activo → Datos → Editar.</span>
      </section>
      {editar && <EditarCampamento s={editar} onCerrar={() => setEditar(null)} />}
    </div>
  )
}

function EditarCampamento({ s, onCerrar }: { s: Partial<Sitio>; onCerrar: () => void }) {
  const e = useEmpresa()
  const [f, setF] = useState({ nombre: s.nombre ?? '', centro_costo: s.centro_costo ?? '', direccion: s.direccion ?? '' })
  const [error, setError] = useState<string | null>(null)
  const guardar = async () => {
    const nombre = f.nombre.trim()
    if (!nombre) return setError('Falta el nombre.')
    if (e.datos.sitios.some((x) => x.id !== s.id && x.nombre.trim().toLowerCase() === nombre.toLowerCase())) return setError('Ya hay un campamento con ese nombre.')
    await e.guardar('sitios', { ...(s.id ? { id: s.id } : {}), nombre, centro_costo: f.centro_costo.trim() || null, direccion: f.direccion.trim() || null, lat: s.lat ?? null, lng: s.lng ?? null })
    onCerrar()
  }
  return (
    <Modal abierto titulo={s.id ? 'Editar campamento' : 'Nuevo campamento'} onCerrar={onCerrar} pie={<><button onClick={onCerrar}>Cancelar</button><button className="primario" onClick={() => void guardar()}>Guardar</button></>}>
      <div className="pila">
        <Campo etiqueta="Nombre del campamento"><input autoFocus value={f.nombre} onChange={(x) => setF({ ...f, nombre: x.target.value })} placeholder="Campamento El Tigre" /></Campo>
        <Campo etiqueta="Código del centro de costo (opcional, el de contabilidad)"><input value={f.centro_costo} onChange={(x) => setF({ ...f, centro_costo: x.target.value })} placeholder="CC-0102" /></Campo>
        <Campo etiqueta="Dirección (opcional)"><input value={f.direccion} onChange={(x) => setF({ ...f, direccion: x.target.value })} /></Campo>
        <ErrorMsg error={error} />
      </div>
    </Modal>
  )
}
