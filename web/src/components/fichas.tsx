// Fichas técnicas (PDF) de cada parte del activo (Andrea, 6/dic/2026):
// lubricante del motor, de la transmisión, refrigerante, neumáticos o
// del activo en general. Las sube el personal de SAREGO asignado o el
// cliente con permiso de carga. El archivo va al depósito privado
// flota-documentos (<empresa>/<activo>/…) y su registro a flota_documentos.
import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useEmpresa } from '../lib/empresa'
import { useSesion } from '../lib/sesion'
import { fecha } from '../lib/formato'
import type { Activo, Compartimiento, Documento } from '../lib/tipos'
import { mensajeError } from './ui'

const BUCKET = 'flota-documentos'
const MAX = 15 * 1024 * 1024

export function FichasTecnicas({ activo, comp, parte, titulo = 'Ficha técnica' }: {
  activo: Activo
  comp?: Compartimiento
  /** 'activo', 'neumaticos' o el componente del compartimiento */
  parte: string
  titulo?: string
}) {
  const e = useEmpresa()
  const { yo } = useSesion()
  const ref = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const docs = e.datos.documentos
    .filter((d) => d.activo_id === activo.id && (comp ? d.compartimiento_id === comp.id : !d.compartimiento_id && d.parte === parte))
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))

  const subir = async (archivo: File) => {
    setError(null)
    if (archivo.type !== 'application/pdf') return setError('Solo PDF.')
    if (archivo.size > MAX) return setError('El PDF pasa de 15 MB.')
    if (!navigator.onLine) return setError('Para subir la ficha hace falta internet.')
    setSubiendo(true)
    try {
      const limpio = archivo.name.replace(/\.pdf$/i, '').normalize('NFD').replace(/[^\w-]+/g, '_').slice(0, 60) || 'ficha'
      const ruta = `${e.empresa!.id}/${activo.id}/${crypto.randomUUID()}-${limpio}.pdf`
      const { error: err } = await supabase.storage.from(BUCKET).upload(ruta, archivo, { contentType: 'application/pdf' })
      if (err) throw err
      await e.guardar('documentos', { activo_id: activo.id, compartimiento_id: comp?.id ?? null, parte, titulo: archivo.name.replace(/\.pdf$/i, ''), ruta, tamano: archivo.size })
    } catch (x) {
      setError(mensajeError(x))
    } finally {
      setSubiendo(false)
      if (ref.current) ref.current.value = ''
    }
  }

  const abrir = async (d: Documento) => {
    setError(null)
    // Se abre la ventana antes de esperar, para que el navegador no la bloquee
    const ventana = window.open('', '_blank')
    const { data, error: err } = await supabase.storage.from(BUCKET).createSignedUrl(d.ruta, 600)
    if (err || !data) {
      ventana?.close()
      return setError(navigator.onLine ? mensajeError(err) : 'Para ver la ficha hace falta internet.')
    }
    if (ventana) ventana.location.href = data.signedUrl
    else window.location.href = data.signedUrl
  }

  const quitar = async (d: Documento) => {
    if (!confirm(`¿Quitar la ficha "${d.titulo}"?`)) return
    setError(null)
    try {
      await supabase.storage.from(BUCKET).remove([d.ruta])
      await e.borrar('documentos', d.id)
    } catch (x) {
      setError(mensajeError(x))
    }
  }

  if (!docs.length && !e.puedeEscribir) return null
  return (
    <div className="fichas chico">
      <span className="sec">📄 {titulo}:</span>
      {docs.map((d) => (
        <span key={d.id} className="ficha">
          <button type="button" className="enlace" onClick={() => void abrir(d)} title={`Subida el ${fecha(d.created_at?.slice(0, 10))}`}>{d.titulo}</button>
          {(e.esAdminEmpresa || d.subido_por === yo?.id) && (
            <button type="button" className="enlace sec" aria-label={`Quitar ${d.titulo}`} onClick={() => void quitar(d)}>✕</button>
          )}
        </span>
      ))}
      {!docs.length && <span className="sec">ninguna</span>}
      {e.puedeEscribir && (
        <>
          <button type="button" className="chico" disabled={subiendo} onClick={() => ref.current?.click()}>{subiendo ? 'Subiendo…' : '+ Subir PDF'}</button>
          <input ref={ref} type="file" accept="application/pdf" hidden onChange={(x) => x.target.files?.[0] && void subir(x.target.files[0])} />
        </>
      )}
      {error && <span style={{ color: 'var(--critico)' }} role="alert">{error}</span>}
    </div>
  )
}
