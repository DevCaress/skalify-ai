/** Tipos del chart de canción y utilidades sobre él. */

export type Hand = 'left' | 'right'

export interface ChartNote {
  id: string
  pitch: number
  /** Segundos desde el inicio de la canción. */
  start: number
  duration: number
  velocity: number
  hand: Hand
  measure: number
  beat: number
  section: string
}

export interface ChartSection {
  id: string
  name: string
  start: number
  end: number
  startTick: number
  endTick: number
}

export interface SongChart {
  id: string
  title: string
  composer: string
  subtitle?: string
  source: { url: string; license: string; attribution: string }
  bpm: number
  timeSignature: [number, number]
  pickupTicks: number
  ticksPerMeasure: number
  duration: number
  range: { lowMidi: number; highMidi: number }
  sections: ChartSection[]
  notes: ChartNote[]
}

export interface SectionFilter {
  /** Ids de sección a incluir; vacío o undefined = todas. */
  sectionIds?: string[]
  hand?: Hand | 'both'
  /** Compensación de tempo (1 = original, 0.5 = la mitad de velocidad). */
  rate?: number
}

export interface PreparedChart {
  notes: ChartNote[]
  sections: ChartSection[]
  range: { lowMidi: number; highMidi: number }
  duration: number
}

/**
 * Prepara un chart para jugar: filtra por sección y mano, y aplica el factor
 * de velocidad. Las notas quedan ordenadas por tiempo de inicio.
 */
export function prepareChart(chart: SongChart, filter: SectionFilter = {}): PreparedChart {
  const rate = filter.rate ?? 1
  const hand = filter.hand ?? 'both'
  const sectionIds = filter.sectionIds

  const notes = chart.notes
    .filter((note) => (sectionIds && sectionIds.length ? sectionIds.includes(note.section) : true))
    .filter((note) => (hand === 'both' ? true : note.hand === hand))
    .map((note) => ({
      ...note,
      start: note.start * rate,
      duration: Math.max(0.05, note.duration * rate),
    }))
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch)

  const sections = chart.sections
    .filter((section) => (sectionIds && sectionIds.length ? sectionIds.includes(section.id) : true))
    .map((section) => ({ ...section, start: section.start * rate, end: section.end * rate }))

  const pitches = notes.map((note) => note.pitch)
  const range = notes.length
    ? { lowMidi: Math.min(...pitches), highMidi: Math.max(...pitches) }
    : { ...chart.range }

  return {
    notes,
    sections,
    range,
    duration: notes.length ? notes[notes.length - 1]!.start + notes[notes.length - 1]!.duration : 0,
  }
}

/** Índice de la sección que contiene un instante dado. */
export function sectionAt(sections: ChartSection[], time: number): ChartSection | undefined {
  return sections.find((section) => time >= section.start && time < section.end)
}
