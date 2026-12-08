import { HIT_LINE_X, KEYBOARD_STRIP_W } from '@/engine/constants'

export interface LayoutOptions {
  width: number
  height: number
  pxPerSecond: number
  pxPerSemitone: number
  lowMidi: number
  highMidi: number
}

export interface Layout {
  width: number
  height: number
  pxPerSecond: number
  pxPerSemitone: number
  lowMidi: number
  highMidi: number
  laneTop: number
  laneHeight: number
  hitLineX: number
  /** Posición horizontal de un instante de la canción. */
  x(songTime: number, currentTime: number): number
  /** Posición vertical de un tono. */
  y(pitch: number): number
}

export function createLayout(options: LayoutOptions): Layout {
  const { width, height, pxPerSecond, pxPerSemitone, lowMidi, highMidi } = options
  const laneTop = 0
  const laneHeight = height
  return {
    width,
    height,
    pxPerSecond,
    pxPerSemitone,
    lowMidi,
    highMidi,
    laneTop,
    laneHeight,
    hitLineX: HIT_LINE_X,
    x(songTime, currentTime) {
      return HIT_LINE_X + (songTime - currentTime) * pxPerSecond
    },
    y(pitch) {
      const semitones = highMidi - pitch
      return laneTop + semitones * pxPerSemitone + pxPerSemitone / 2
    },
  }
}

/** Ajusta el alto por semitona para que el rango quepa en la pantalla. */
export function fitPxPerSemitone(
  height: number,
  lowMidi: number,
  highMidi: number,
  desired: number,
  min: number,
  max: number,
): number {
  const semitones = highMidi - lowMidi + 1
  const fitting = height / semitones
  return Math.max(min, Math.min(max, Math.min(desired, fitting)))
}

export { KEYBOARD_STRIP_W }
