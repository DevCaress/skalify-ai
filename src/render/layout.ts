import { computeKeyLayout, type KeyLayout } from './key-layout'

export interface LayoutOptions {
  width: number
  height: number
  pxPerSecond: number
  lowMidi: number
  highMidi: number
}

export interface Layout {
  width: number
  height: number
  pxPerSecond: number
  keyLayout: KeyLayout
  /** Línea de golpeo: el borde inferior del lienzo, justo sobre el piano. */
  hitLineY: number
  /** Posición horizontal de un tono (la tecla que le corresponde). */
  x(pitch: number): number
  /** Posición vertical de un instante de la canción. */
  y(songTime: number, currentTime: number): number
}

/**
 * Disposición vertical: las notas caen desde arriba y el piano está abajo.
 * El eje X es el tono (heredado del teclado) y el eje Y es el tiempo.
 */
export function createLayout(options: LayoutOptions): Layout {
  const { width, height, pxPerSecond, lowMidi, highMidi } = options
  const keyLayout = computeKeyLayout(lowMidi, highMidi, width)
  const hitLineY = height - 2

  return {
    width,
    height,
    pxPerSecond,
    keyLayout,
    hitLineY,
    x(pitch) {
      return keyLayout.byPitch.get(pitch)?.center ?? width / 2
    },
    y(songTime, currentTime) {
      return hitLineY - (songTime - currentTime) * pxPerSecond
    },
  }
}
