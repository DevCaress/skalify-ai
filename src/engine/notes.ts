/** Utilidades de tono: nombres de nota, teclas negras, rango. */

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const BLACK = [false, true, false, true, false, false, true, false, true, false, true, false]

/** Nombre de la nota en la nomenclatura científica (C4 = do central). */
export function noteName(midi: number): string {
  return `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`
}

/** Nombre bonito con bemoles: "Eb4" en vez de "D#4". */
export function noteNameFlat(midi: number): string {
  const flat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
  return `${flat[midi % 12]}${Math.floor(midi / 12) - 1}`
}

export function isBlackKey(midi: number): boolean {
  return BLACK[((midi % 12) + 12) % 12]!
}

export function isWhiteKey(midi: number): boolean {
  return !isBlackKey(midi)
}

/** Nombre del tono dentro de una octava, para marcar el piano. */
export function octaveWhiteKeys(midi: number): string {
  return ['C', 'D', 'E', 'F', 'G', 'A', 'B'][((midi % 12) + 12) % 12]!
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}
