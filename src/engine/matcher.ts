import type { ChartNote } from './chart'

export interface MatcherSettings {
  /** Margen (ms) para poder tocar la nota siguiente antes de tiempo. */
  lookaheadMs: number
  /** Tolerancia en semitonos (0 = coincidencia exacta de tono). */
  octaveTolerance: number
  /** Si es true, tocar una nota que no toca nada penaliza la precisión. */
  strictExtras: boolean
}

export const DEFAULT_MATCHER_SETTINGS: MatcherSettings = {
  lookaheadMs: 0,
  octaveTolerance: 0,
  strictExtras: false,
}

export type MatchOutcome =
  | { kind: 'hit'; index: number; errorMs: number; pitch: number }
  | { kind: 'miss'; expectedIndex: number; pressedPitch: number; extra: boolean }
  | { kind: 'none'; expectedIndex: number }

export interface MatchInput {
  notes: ChartNote[]
  /** Índice de la nota esperada (primera no resuelta). */
  cursor: number
  /** Tono pulsado. */
  pitch: number
  /** Instante de la canción en segundos (el reloj de la partida). */
  songTime: number
  /**
   * Instante según el reloj de pared. Sirve para medir el retraso real del
   * jugador: si el juego está congelado esperando, el reloj de la partida no
   * avanza y el error medido con él siempre sería cero.
   */
  wallSongTime?: number
  settings: MatcherSettings
}

/** ¿Coincide el tono pulsado con el esperado? */
export function pitchMatches(pressed: number, expected: number, tolerance: number): boolean {
  if (pressed === expected) return true
  if (tolerance <= 0) return false
  if (Math.abs(pressed - expected) > tolerance) return false
  // Con tolerancia de octava se acepta la misma clase de altura.
  return ((pressed % 12) + 12) % 12 === ((expected % 12) + 12) % 12
}

/**
 * Decide qué ocurre cuando el usuario pulsa una tecla.
 *
 * - `hit`: el tono es el esperado (o, con lookahead, el de la nota siguiente
 *   dentro de la ventana). Es el único caso en el que el juego avanza.
 * - `miss`: tono incorrecto. No se avanza; la nota esperada se marca en rojo.
 * - `none`: no hay ninguna nota que esperar (fin de la pieza).
 */
export function matchNote(input: MatchInput): MatchOutcome {
  const { notes, cursor, pitch, songTime, settings } = input
  const expected = notes[cursor]
  if (!expected) return { kind: 'none', expectedIndex: cursor }

  if (pitchMatches(pitch, expected.pitch, settings.octaveTolerance)) {
    const reference = input.wallSongTime ?? songTime
    return { kind: 'hit', index: cursor, errorMs: (reference - expected.start) * 1000, pitch }
  }

  // ¿Es la nota siguiente, adelantada dentro de la ventana de lookahead?
  if (settings.lookaheadMs > 0) {
    const windowSec = settings.lookaheadMs / 1000
    for (let i = cursor + 1; i < notes.length; i++) {
      const note = notes[i]!
      const delta = note.start - songTime
      if (delta > windowSec) break
      if (delta < -0.5) continue
      if (pitchMatches(pitch, note.pitch, settings.octaveTolerance)) {
        const reference = input.wallSongTime ?? songTime
        return { kind: 'hit', index: i, errorMs: (reference - note.start) * 1000, pitch }
      }
    }
  }

  // ¿El usuario ha tocado una nota que existe más adelante? Es una "nota
  // extra": suena, rompe la racha, pero no penaliza la precisión.
  const extra = notes.some(
    (note, index) => index > cursor && pitchMatches(pitch, note.pitch, settings.octaveTolerance),
  )

  return { kind: 'miss', expectedIndex: cursor, pressedPitch: pitch, extra }
}
