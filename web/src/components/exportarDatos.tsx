// Exportar los datos de la empresa (Andrea, 1/ene/2027): los datos son del cliente y se los
// lleva cuando quiera. Un archivo JSON con todas las tablas de la empresa, tal como están en
// la app (la copia local o la de la nube). No incluye las posiciones del GPS (se consultan en
// la nube y se borran a los 90 días) ni los PDF de las fichas (se bajan cada uno en su parte).
import { useState } from 'react'
import { useEmpresa } from '../lib/empresa'
import { ORDEN_COLECCIONES, TABLAS } from '../lib/tipos'

export function ExportarDatos() {
  const e = useEmpresa()
  const [hecho, setHecho] = useState<string | null>(null)
  const emp = e.empresa!
  const descargar = () => {
    const tablas: Record<string, unknown[]> = {}
    let filas = 0
    for (const c of ORDEN_COLECCIONES) {
      const lista = ((e.datos as unknown as Record<string, unknown[]>)[c] ?? [])
      tablas[TABLAS[c]] = lista
      filas += lista.length
    }
    const archivo = {
      origen: 'CuidaloIA',
      formato: 1,
      exportado_at: new Date().toISOString(),
      empresa: { id: emp.id, nombre: emp.nombre, rif: emp.rif ?? null },
      tablas,
    }
    const blob = new Blob([JSON.stringify(archivo, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    const nombre = emp.nombre.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'empresa'
    a.href = URL.createObjectURL(blob)
    a.download = `cuidaloia-${nombre}-${archivo.exportado_at.slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    setHecho(`Listo: ${filas.toLocaleString('es-VE')} registros de ${Object.keys(tablas).length} tablas.`)
  }
  return (
    <section className="tarjeta pila">
      <h2>Tus datos son tuyos</h2>
      <p className="sec chico" style={{ margin: 0 }}>
        Descarga todo lo de la empresa en un archivo (JSON): activos, lecturas, servicios, neumáticos, costos, viajes, alertas y
        lo demás. No lleva las posiciones del GPS ni los PDF de las fichas técnicas.
        {e.enCola > 0 && ` Tienes ${e.enCola} cambios sin subir: también van en el archivo.`}
      </p>
      <div className="fila">
        <button onClick={descargar}>Descargar todos los datos</button>
        {hecho && <span className="sec chico">{hecho}</span>}
      </div>
    </section>
  )
}
