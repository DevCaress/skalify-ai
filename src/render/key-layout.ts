import { isBlackKey } from '@/engine/notes'

export interface KeyGeometry {
  pitch: number
  black: boolean
  /** Borde izquierdo en píxeles, relativo al ancho del teclado. */
  x: number
  width: number
  /** Centro de la tecla. */
  center: number
}

export interface KeyLayout {
  lowMidi: number
  highMidi: number
  width: number
  /** Teclas en orden ascendente de tono. */
  keys: KeyGeometry[]
  byPitch: Map<number, KeyGeometry>
}

/**
 * Geometría del piano: las teclas blancas reparten el ancho completo y las
 * negras se superponen en las separaciones.
 *
 * El lienzo y el teclado de la pantalla usan **la misma** función, así que
 * cada nota cae justo encima de su tecla.
 */
export function computeKeyLayout(lowMidi: number, highMidi: number, width: number): KeyLayout {
  const whites: number[] = []
  for (let pitch = lowMidi; pitch <= highMidi; pitch++) {
    if (!isBlackKey(pitch)) whites.push(pitch)
  }

  const keys: KeyGeometry[] = []
  const byPitch = new Map<number, KeyGeometry>()
  if (whites.length === 0) {
    return { lowMidi, highMidi, width, keys, byPitch }
  }

  const whiteWidth = width / whites.length
  const blackWidth = whiteWidth * 0.62
  let whiteIndex = 0

  for (let pitch = lowMidi; pitch <= highMidi; pitch++) {
    let geometry: KeyGeometry
    if (isBlackKey(pitch)) {
      const x = whiteIndex * whiteWidth - blackWidth / 2
      geometry = { pitch, black: true, x, width: blackWidth, center: x + blackWidth / 2 }
    } else {
      const x = whiteIndex * whiteWidth
      geometry = { pitch, black: false, x, width: whiteWidth, center: x + whiteWidth / 2 }
      whiteIndex += 1
    }
    keys.push(geometry)
    byPitch.set(pitch, geometry)
  }

  return { lowMidi, highMidi, width, keys, byPitch }
}
