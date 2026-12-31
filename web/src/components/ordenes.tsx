import { useEmpresa } from '../lib/empresa'
import { registrosDeOrden, resolverOrden, textoOrden } from '../lib/ordenes'

/** Campo de la hoja de servicio y a qué orden va el registro. */
export function CampoOrden({ activoId, fecha, valor, onCambio }: { activoId: string; fecha: string; valor: string; onCambio: (v: string) => void }) {
  const { datos } = useEmpresa()
  const r = resolverOrden(datos, activoId, fecha, valor)
  const n = r.orden ? registrosDeOrden(datos, r.orden.id) : 0
  return (
    <label className="campo ancho-completo">
      <span>Orden externa (n.º de la hoja de servicio, opcional)</span>
      <input value={valor} onChange={(e) => onCambio(e.target.value)} placeholder="Ej.: 004512" autoComplete="off" />
      {r.error ? (
        <span className="aviso error chico">{r.error}</span>
      ) : (
        <span className="sec chico">
          {r.orden
            ? <>Se suma a la orden interna <b>{textoOrden(r.orden)}</b>{r.orden.externa ? <> (hoja {r.orden.externa})</> : null}, que ya tiene {n} {n === 1 ? 'registro' : 'registros'}.</>
            : <>Se crea una orden interna nueva{valor.trim() ? ' con esta hoja' : ''}; el número lo pone el sistema.</>}
        </span>
      )}
    </label>
  )
}
