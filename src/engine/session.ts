import type { ChartNote } from './chart'
import { FEEDBACK_MS, STARS_2_ACCURACY, STARS_3_ACCURACY } from './constants'
import {
  DEFAULT_MATCHER_SETTINGS,
  matchNote,
  type MatchOutcome,
  type MatcherSettings,
} from './matcher'

export type GameState =
  | 'idle'
  | 'countingIn'
  | 'waiting'
  | 'hit'
  | 'miss'
  | 'paused'
  | 'finished'

export type NoteStatus = 'pending' | 'hit' | 'missed' | 'skipped'

export interface SessionScore {
  hits: number
  misses: number
  extras: number
  streak: number
  maxStreak: number
  timingErrorSum: number
}

export interface NoteFlash {
  kind: 'hit' | 'miss'
  until: number
}

export interface SessionOptions {
  /** Si se activa, la nota se da por fallada tras N ms sin acertarla. */
  autoAdvanceAfterMs?: number | null
  matcher?: Partial<MatcherSettings>
}

/**
 * Estado del juego.
 *
 * Regla central: el juego NO avanza hasta que se toca la nota correcta.
 * Una nota incorrecta deja la nota esperada en rojo y el juego sigue
 * esperando. El auto-avance por tiempo existe, pero está desactivado por
 * defecto.
 */
export class Session {
  notes: ChartNote[] = []
  statuses: NoteStatus[] = []
  cursor = 0
  state: GameState = 'idle'
  score: SessionScore = { hits: 0, misses: 0, extras: 0, streak: 0, maxStreak: 0, timingErrorSum: 0 }
  flashes = new Map<string, NoteFlash>()
  /** Tonos que el usuario mantiene pulsados ahora mismo. */
  held = new Set<number>()
  settings: MatcherSettings = { ...DEFAULT_MATCHER_SETTINGS }
  autoAdvanceAfterMs: number | null = null

  private feedbackUntil = 0
  /** Instante (performance.now) en que termina la cuenta atrás. */
  countInUntil = 0

  constructor(options: SessionOptions = {}) {
    this.autoAdvanceAfterMs = options.autoAdvanceAfterMs ?? null
    this.settings = { ...DEFAULT_MATCHER_SETTINGS, ...options.matcher }
  }

  load(notes: ChartNote[], options: SessionOptions = {}): void {
    this.notes = notes
    this.statuses = notes.map(() => 'pending')
    this.cursor = 0
    this.state = 'idle'
    this.score = { hits: 0, misses: 0, extras: 0, streak: 0, maxStreak: 0, timingErrorSum: 0 }
    this.flashes.clear()
    this.held.clear()
    this.autoAdvanceAfterMs = options.autoAdvanceAfterMs ?? this.autoAdvanceAfterMs
    this.settings = { ...this.settings, ...options.matcher }
  }

  get expected(): ChartNote | undefined {
    return this.notes[this.cursor]
  }

  get accuracy(): number {
    const total = this.score.hits + this.score.misses
    return total === 0 ? 1 : this.score.hits / total
  }

  get averageTimingErrorMs(): number {
    return this.score.hits === 0 ? 0 : this.score.timingErrorSum / this.score.hits
  }

  get stars(): number {
    if (this.score.hits === 0) return 0
    const accuracy = this.accuracy
    if (accuracy >= STARS_3_ACCURACY && this.score.extras === 0) return 3
    if (accuracy >= STARS_2_ACCURACY) return 2
    return 1
  }

  get progress(): number {
    if (this.notes.length === 0) return 0
    return this.cursor / this.notes.length
  }

  /** Pone el juego en marcha tras la cuenta atrás. */
  start(countInSeconds: number, now: number): void {
    this.state = 'countingIn'
    this.countInUntil = now + countInSeconds * 1000
  }

  pause(): void {
    if (this.state === 'waiting' || this.state === 'hit' || this.state === 'miss') {
      this.state = 'paused'
    }
  }

  resume(): void {
    if (this.state === 'paused') this.state = 'waiting'
  }

  handleNoteOn(pitch: number, songTime: number, now: number, wallSongTime?: number): MatchOutcome {
    this.held.add(pitch)
    if (this.state !== 'waiting' && this.state !== 'hit' && this.state !== 'miss') {
      return { kind: 'none', expectedIndex: this.cursor }
    }

    const outcome = matchNote({
      notes: this.notes,
      cursor: this.cursor,
      pitch,
      songTime,
      wallSongTime,
      settings: this.settings,
    })

    if (outcome.kind === 'hit') {
      this.statuses[outcome.index] = 'hit'
      // Las notas saltadas (por tocar la siguiente antes de tiempo) fallan.
      for (let i = this.cursor; i < outcome.index; i++) {
        if (this.statuses[i] === 'pending') this.statuses[i] = 'skipped'
      }
      this.flashes.set(this.notes[outcome.index]!.id, { kind: 'hit', until: now + FEEDBACK_MS })
      this.cursor = outcome.index + 1
      this.score.hits += 1
      this.score.streak += 1
      this.score.maxStreak = Math.max(this.score.maxStreak, this.score.streak)
      this.score.timingErrorSum += Math.abs(outcome.errorMs)
      this.state = 'hit'
      this.feedbackUntil = now + FEEDBACK_MS
      if (this.cursor >= this.notes.length) this.state = 'finished'
    } else if (outcome.kind === 'miss') {
      const expected = this.notes[outcome.expectedIndex]
      if (expected) {
        this.flashes.set(expected.id, { kind: 'miss', until: now + FEEDBACK_MS })
      }
      this.score.streak = 0
      if (outcome.extra && !this.settings.strictExtras) {
        this.score.extras += 1
      } else {
        this.score.misses += 1
      }
      this.state = 'miss'
      this.feedbackUntil = now + FEEDBACK_MS
    }

    return outcome
  }

  handleNoteOff(pitch: number): void {
    this.held.delete(pitch)
  }

  /** Se llama en cada fotograma: resuelve los estados transitorios. */
  update(songTime: number, now: number): void {
    for (const [id, flash] of this.flashes) {
      if (flash.until <= now) this.flashes.delete(id)
    }

    if (this.state === 'countingIn') {
      if (now >= this.countInUntil) {
        this.state = 'waiting'
      }
      return
    }

    if (this.state === 'hit' || this.state === 'miss') {
      if (now >= this.feedbackUntil) this.state = 'waiting'
      return
    }

    if (this.state !== 'waiting') return

    // Modo práctica: si el usuario no acierta en N ms, la nota se da por
    // fallada y el juego continúa (desactivado por defecto).
    if (this.autoAdvanceAfterMs !== null) {
      const expected = this.expected
      if (expected && songTime - expected.start > this.autoAdvanceAfterMs / 1000) {
        this.statuses[this.cursor] = 'missed'
        this.score.misses += 1
        this.score.streak = 0
        this.cursor += 1
        if (this.cursor >= this.notes.length) this.state = 'finished'
      }
    }
  }
}
