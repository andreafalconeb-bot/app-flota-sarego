// Imprimir hojas de servicio (Andrea, 2/ene/2027): una por activo, o las de todo un
// campamento. El número (HS-000124) lo reserva la base al imprimir y después queda
// como la orden externa del trabajo. Sin internet salen sin número, para anotarlo.
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useEmpresa } from '../lib/empresa'
import { supabase } from '../lib/supabase'
import { datosHoja } from '../lib/hojaServicio'
import { TIPOS, etiqueta } from '../lib/catalogos'
import { HojaServicio, cargarQR } from '../components/hojaServicio'
import { ErrorMsg, Selector, Vacio, mensajeError } from '../components/ui'

export default function Hojas() {
  const e = useEmpresa()
  const [params, setParams] = useSearchParams()
  const activos = useMemo(() => e.datos.activos.filter((a) => a.activo).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true })), [e.datos.activos])
  const [sitio, setSitio] = useState('')
  const elegidos = useMemo(() => new Set((params.get('activos') ?? '').split(',').filter(Boolean)), [params])
  const [numeros, setNumeros] = useState<Record<string, number> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [impresa, setImpresa] = useState(() => new Date().toISOString())

  useEffect(() => { void cargarQR() }, [])
  // Cambia la selección: las hojas ya numeradas dejan de valer para reimprimir
  useEffect(() => setNumeros(null), [params])

  const elegir = (ids: string[]) => setParams(ids.length ? { activos: ids.join(',') } : {}, { replace: true })
  const alternar = (id: string) => elegir(elegidos.has(id) ? [...elegidos].filter((x) => x !== id) : [...elegidos, id])
  const visibles = activos.filter((a) => !sitio || (sitio === '-' ? !a.sitio_id : a.sitio_id === sitio))
  const lista = activos.filter((a) => elegidos.has(a.id))
  const hojas = useMemo(() => lista.map((a) => datosHoja(a, e.datos)), [lista, e.datos])
  const sitios = Object.fromEntries([...e.datos.sitios].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((s) => [s.id, s.nombre]))

  if (!e.puedeEscribir && !e.online) return <Vacio>{e.motivoSoloLectura}</Vacio>

  const imprimir = async () => {
    setError(null)
    if (numeros || !e.online) {
      if (!e.online && !numeros && !confirm('Sin internet las hojas salen sin número: anótalo a mano o cárgalas sin número. ¿Imprimir así?')) return
      await cargarQR()
      window.print()
      return
    }
    setEnviando(true)
    try {
      const { data, error: x } = await supabase.rpc('flota_reservar_hojas', { p_empresa: e.empresa!.id, p_activos: lista.map((a) => a.id) })
      if (x) throw new Error(x.message)
      setNumeros(Object.fromEntries((data as { activo_id: string; numero: number }[]).map((r) => [r.activo_id, r.numero])))
      setImpresa(new Date().toISOString())
      await cargarQR()
      // Se espera a que se dibujen los números antes de abrir la impresión
      setTimeout(() => window.print(), 300)
    } catch (x) {
      setError(mensajeError(x))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="no-imprimir pila" style={{ gap: 14 }}>
        <div className="titulo-pagina">
          <div>
            <h1>Hojas de servicio</h1>
            <div className="sec chico">Para anotar a mano cauchos, lubricación y filtros cuando no se usa la tablet. Cada hoja trae los datos completos del activo y un número que no se repite; al cargarla, ese número queda como la orden de servicio.</div>
          </div>
          <button className="primario" disabled={!lista.length || enviando} onClick={() => void imprimir()}>
            {enviando ? 'Numerando…' : numeros ? `🖨 Imprimir de nuevo (${lista.length})` : `🖨 Imprimir ${lista.length} ${lista.length === 1 ? 'hoja' : 'hojas'}`}
          </button>
        </div>
        {!e.empresa?.logo && <div className="aviso">Sin logo: el membrete lleva el nombre de la empresa. El administrador lo sube en Mi empresa.</div>}
        {!e.online && <div className="aviso alerta">Sin internet: las hojas salen sin número.</div>}
        {numeros && <div className="aviso ok">Numeradas: {lista.map((a) => `${a.codigo} HS-${String(numeros[a.id]).padStart(6, '0')}`).join(' · ')}. Si las vuelves a imprimir salen con el mismo número.</div>}
        <ErrorMsg error={error} />
        <section className="tarjeta pila">
          <div className="fila" style={{ justifyContent: 'space-between' }}>
            <h2>¿De qué activos?</h2>
            <div className="fila">
              {Object.keys(sitios).length > 0 && (
                <span style={{ width: 220 }}><Selector valor={sitio} onCambio={setSitio} opciones={{ ...sitios, '-': 'Sin campamento' }} vacio="Todos los campamentos" /></span>
              )}
              <button onClick={() => elegir([...new Set([...elegidos, ...visibles.map((a) => a.id)])])}>Elegir todos{sitio ? ' los de aquí' : ''}</button>
              {elegidos.size > 0 && <button onClick={() => elegir([])}>Ninguno</button>}
            </div>
          </div>
          <div className="hojas-lista">
            {visibles.map((a) => (
              <label key={a.id} className="check">
                <input type="checkbox" checked={elegidos.has(a.id)} onChange={() => alternar(a.id)} /> <b>{a.codigo}</b> <span className="sec chico">{etiqueta(TIPOS, a.tipo)}{a.placa ? ` · ${a.placa}` : ''}</span>
              </label>
            ))}
          </div>
        </section>
        {lista.length > 0 && <h2>Vista previa</h2>}
      </div>
      {lista.length > 0 && (
        <div className="hojas-vista">
          {hojas.map((h) => <HojaServicio key={h.activo.id} h={h} empresa={e.empresa!} numero={numeros?.[h.activo.id] ?? null} impresa={impresa} vista={!numeros} />)}
        </div>
      )}
    </div>
  )
}
