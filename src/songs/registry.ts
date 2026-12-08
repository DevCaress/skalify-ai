import type { SongChart } from '@/engine/chart'
import furEliseData from './data/fur-elise.json'

export interface SongEntry {
  id: string
  title: string
  composer: string
  subtitle?: string
  chart: SongChart
  /** Secciones jugables por defecto en la v1 (A-B-A). */
  defaultSections: string[]
}

export const songs: SongEntry[] = [
  {
    id: 'fur-elise',
    title: 'Für Elise',
    composer: 'L. van Beethoven',
    subtitle: 'Bagatela nº 25 en La menor (WoO 59)',
    chart: furEliseData as unknown as SongChart,
    defaultSections: ['A', 'B', 'A2'],
  },
]

export function getSong(id: string): SongEntry | undefined {
  return songs.find((song) => song.id === id)
}
