import { describe, expect, it } from 'vitest'
import { alternarValvula, problemasValvula, textoValvula } from './catalogos'

describe('válvula con varios problemas', () => {
  it('se marcan varios y se leen en orden', () => {
    let v = alternarValvula('ok', 'extension_floja')
    v = alternarValvula(v, 'sin_tapa')
    expect(v).toBe('sin_tapa,extension_floja')
    expect(textoValvula(v)).toBe('Sin tapa + Extensión floja')
    expect(textoValvula(alternarValvula('sin_tapa', 'danada'))).toBe('Sin tapa + Dañada')
  })
  it('quitar el último vuelve a Bien, y Bien limpia todo', () => {
    expect(alternarValvula('sin_tapa', 'sin_tapa')).toBe('ok')
    expect(alternarValvula('sin_tapa,danada', 'ok')).toBe('ok')
  })
  it('lo viejo de un solo valor sigue leyéndose', () => {
    expect(problemasValvula('danada')).toEqual(['danada'])
    expect(textoValvula(null)).toBe('—')
    expect(textoValvula('ok')).toBe('Bien')
  })
})
