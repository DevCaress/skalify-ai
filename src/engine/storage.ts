/** Progreso persistente por canción (localStorage). */

const KEY = 'piano-cs.progress.v1'

export interface SongProgress {
  bestAccuracy: number
  bestStreak: number
  stars: number
  completed: boolean
  attempts: number
  lastPlayed: number
  /** Secciones ya superadas. */
  completedSections: string[]
}

export type ProgressMap = Record<string, SongProgress>

function read(): ProgressMap {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as ProgressMap) : {}
  } catch {
    return {}
  }
}

function write(progress: ProgressMap): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress))
  } catch {
    /* modo privado o cuota llena: no es crítico */
  }
}

export function getProgress(songId: string): SongProgress | undefined {
  return read()[songId]
}

export function saveProgress(songId: string, progress: Partial<SongProgress>): SongProgress {
  const all = read()
  const previous: SongProgress = all[songId] ?? {
    bestAccuracy: 0,
    bestStreak: 0,
    stars: 0,
    completed: false,
    attempts: 0,
    lastPlayed: 0,
    completedSections: [],
  }
  const merged: SongProgress = {
    bestAccuracy: Math.max(previous.bestAccuracy, progress.bestAccuracy ?? 0),
    bestStreak: Math.max(previous.bestStreak, progress.bestStreak ?? 0),
    stars: Math.max(previous.stars, progress.stars ?? 0),
    completed: previous.completed || (progress.completed ?? false),
    attempts: previous.attempts + (progress.attempts ?? 0),
    lastPlayed: progress.lastPlayed ?? previous.lastPlayed,
    completedSections: Array.from(
      new Set([...(previous.completedSections ?? []), ...(progress.completedSections ?? [])]),
    ),
  }
  all[songId] = merged
  write(all)
  return merged
}
