import { useEffect, useRef, useState } from 'react'
import { estadoBotella, type EstadoBotella } from '../lib/botella'
import { Campo, Modal } from './ui'

// Andrea (12/dic/2026): la botella se confirma dos veces: escaneando el
// código QR o de barras de la etiqueta y escribiendo el número, o
// escribiéndolo dos veces (la segunda no deja pegar). La lectura del código
// se hace en el mismo teléfono, sin internet y sin mandar la foto a nadie.

export function CampoBotella({ inicial, opcional, etiqueta = 'Nº de botella del laboratorio', onCambio }: {
  inicial?: string | null
  opcional?: boolean
  etiqueta?: string
  onCambio: (e: EstadoBotella) => void
}) {
  const [escrito, setEscrito] = useState(inicial ?? '')
  const [repetido, setRepetido] = useState('')
  const [leido, setLeido] = useState<string | null>(null)
  const [escaneando, setEscaneando] = useState(false)
  const est = estadoBotella({ inicial, escrito, repetido, leido, opcional })
  const avisar = useRef(onCambio)
  avisar.current = onCambio
  useEffect(() => {
    avisar.current(estadoBotella({ inicial, escrito, repetido, leido, opcional }))
  }, [inicial, escrito, repetido, leido, opcional])

  const sinPegar = (e: React.SyntheticEvent) => e.preventDefault()
  const pideConfirmar = est.cambio && !!est.valor
  return (
    <div className="pila" style={{ gap: 6 }}>
      <Campo etiqueta={etiqueta}>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            value={escrito}
            placeholder="p000324191"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            style={{ flex: 1, minWidth: 0 }}
            onChange={(e) => setEscrito(e.target.value)}
          />
          <button type="button" onClick={() => setEscaneando(true)} title="Escanear el código de la botella">📷 Escanear</button>
        </div>
      </Campo>
      {pideConfirmar && !leido && (
        <Campo etiqueta="Repite el número (o escanea el código)">
          <input
            value={repetido}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onPaste={sinPegar}
            onDrop={sinPegar}
            onChange={(e) => setRepetido(e.target.value)}
          />
        </Campo>
      )}
      {leido && (
        <span className="chico">
          Código leído: <b className="mono">{leido}</b>{' '}
          <button type="button" className="chico" onClick={() => setLeido(null)}>Quitar</button>
        </span>
      )}
      {pideConfirmar && (est.via ? (
        <span className="chico" style={{ color: 'var(--ok, #1e8449)' }}>
          ✓ {est.via === 'escaneo' ? 'Confirmado con el código de la botella.' : 'Confirmado: los dos números coinciden.'}
        </span>
      ) : (
        est.problema && <span className="chico sec">{est.problema}</span>
      ))}
      {escaneando && (
        <Escaner
          onCerrar={() => setEscaneando(false)}
          onLeido={(t) => {
            setLeido(t)
            setEscaneando(false)
          }}
        />
      )}
    </div>
  )
}

type Lector = (fuente: HTMLVideoElement | HTMLCanvasElement | ImageBitmap) => Promise<string | null>

interface DetectorNativo {
  detect(fuente: unknown): Promise<{ rawValue: string }[]>
}

/** Lector de códigos: el del navegador (Chrome en Android) o ZXing, todo en el equipo. */
async function crearLector(): Promise<Lector> {
  const BD = (window as unknown as { BarcodeDetector?: { new (o?: { formats: string[] }): DetectorNativo; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector
  if (BD) {
    try {
      const soportados = await BD.getSupportedFormats()
      const quiero = ['qr_code', 'data_matrix', 'code_128', 'code_39', 'code_93', 'ean_13', 'ean_8', 'itf', 'codabar', 'pdf417', 'aztec', 'upc_a', 'upc_e']
      const formats = quiero.filter((f) => soportados.includes(f))
      if (formats.length) {
        const d = new BD({ formats })
        return async (fuente) => (await d.detect(fuente))[0]?.rawValue ?? null
      }
    } catch {
      /* se usa ZXing */
    }
  }
  const [{ BrowserMultiFormatReader }, { DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
  const lector = new BrowserMultiFormatReader(new Map([[DecodeHintType.TRY_HARDER, true]]))
  let lienzo: HTMLCanvasElement | null = null
  return async (fuente) => {
    let c: HTMLCanvasElement
    if (fuente instanceof HTMLCanvasElement) c = fuente
    else {
      const ancho = fuente instanceof HTMLVideoElement ? fuente.videoWidth : fuente.width
      const alto = fuente instanceof HTMLVideoElement ? fuente.videoHeight : fuente.height
      if (!ancho || !alto) return null
      lienzo ??= document.createElement('canvas')
      c = lienzo
      c.width = ancho
      c.height = alto
      c.getContext('2d')!.drawImage(fuente, 0, 0, ancho, alto)
    }
    try {
      return lector.decodeFromCanvas(c).getText()
    } catch {
      return null
    }
  }
}

function Escaner({ onLeido, onCerrar }: { onLeido: (texto: string) => void; onCerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [aviso, setAviso] = useState<string | null>('Abriendo la cámara…')
  const [sinCamara, setSinCamara] = useState(false)
  const lectorRef = useRef<Promise<Lector> | null>(null)
  const listo = useRef(onLeido)
  listo.current = onLeido

  useEffect(() => {
    let vivo = true
    let flujo: MediaStream | null = null
    let reloj: number | undefined
    lectorRef.current ??= crearLector()
    ;(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('sin cámara')
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (!vivo) return flujo.getTracks().forEach((t) => t.stop())
        const v = video.current!
        v.srcObject = flujo
        await v.play()
        setAviso('Apunta al código QR de la etiqueta, de frente y sin reflejo: se lee solo.')
        const leer = await lectorRef.current!
        const vuelta = async () => {
          if (!vivo) return
          const t = v.readyState >= 2 ? await leer(v).catch(() => null) : null
          if (t && vivo) {
            navigator.vibrate?.(80)
            return listo.current(t.trim())
          }
          reloj = window.setTimeout(vuelta, 250)
        }
        void vuelta()
      } catch {
        if (!vivo) return
        setSinCamara(true)
        setAviso('No se pudo abrir la cámara (falta el permiso o el equipo no tiene). Toma una foto de la etiqueta.')
      }
    })()
    return () => {
      vivo = false
      window.clearTimeout(reloj)
      flujo?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const desdeFoto = async (archivo: File | undefined) => {
    if (!archivo) return
    setAviso('Leyendo la foto…')
    try {
      const leer = await (lectorRef.current ??= crearLector())
      const img = await createImageBitmap(archivo)
      const t = await leer(img)
      if (t) return onLeido(t.trim())
      setAviso('No encontré un código en la foto. Acércate más, con buena luz y sin reflejo.')
    } catch {
      setAviso('No pude leer la foto.')
    }
  }

  return (
    <Modal abierto titulo="Escanear la botella" onCerrar={onCerrar} pie={<button onClick={onCerrar}>Cancelar</button>}>
      <div className="pila">
        {!sinCamara && (
          <video ref={video} playsInline muted style={{ width: '100%', maxHeight: '55vh', background: '#000', borderRadius: 8, objectFit: 'cover' }} />
        )}
        {aviso && <span className="chico sec">{aviso}</span>}
        <label className="chico">
          {sinCamara ? 'Foto de la etiqueta: ' : '¿No lo lee? Toma una foto: '}
          <input type="file" accept="image/*" capture="environment" onChange={(e) => void desdeFoto(e.target.files?.[0])} />
        </label>
      </div>
    </Modal>
  )
}
