import { CALIBRATION_MAX_STDDEV_MS } from '@/engine/constants'
import type { AudioEngine } from './engine'
import type { Metronome } from './metronome'

export interface CalibrationResult {
  /** Offset medido en ms (positivo = el usuario golpea tarde). */
  offsetMs: number
  stdDevMs: number
  taps: number
  consistent: boolean
}

/**
 * Calibración de latencia: un metrónomo suena y el usuario golpea el
 * piano al ritmo. La mediana de la diferencia entre el golpe y el pulso
 * da el desfase del sistema (teclado + audio + reacción humana).
 */
export class Calibration {
  private taps: number[] = []
  private beats: number[] = []

  constructor(
    private audio: AudioEngine,
    private metronome: Metronome,
  ) {}

  /** Programa los pulsos del metrónomo y guarda su instante "escuchado". */
  start(bpm: number, seconds: number): void {
    this.taps = []
    this.beats = []
    const ctx = this.audio.ctx
    if (!ctx) return
    const startTime = ctx.currentTime + 0.4
    const times = this.metronome.scheduleUntil(startTime, bpm, startTime + seconds)
    // El instante audible de cada pulso, en la línea de tiempo del navegador.
    this.beats = times.map((time) => this.audio.perfTimeForAudioTime(time))
  }

  stop(): void {
    this.metronome.stop()
  }

  addTap(perfTime: number): void {
    this.taps.push(perfTime)
  }

  get tapCount(): number {
    return this.taps.length
  }

  /** Calcula el offset a partir de las marcas registradas. */
  result(minimumTaps = 6): CalibrationResult | null {
    if (this.taps.length < minimumTaps || this.beats.length === 0) return null

    const errors: number[] = []
    for (const tap of this.taps) {
      let nearest = Number.POSITIVE_INFINITY
      for (const beat of this.beats) {
        const delta = tap - beat
        if (Math.abs(delta) < Math.abs(nearest)) nearest = delta
      }
      // Ignoramos los golpes que no caen cerca de ningún pulso.
      if (Math.abs(nearest) < 400) errors.push(nearest)
    }
    if (errors.length < minimumTaps) return null

    const sorted = [...errors].sort((a, b) => a - b)
    const median = sorted[Math.floor(sorted.length / 2)]!
    const mean = errors.reduce((sum, value) => sum + value, 0) / errors.length
    const variance = errors.reduce((sum, value) => sum + (value - mean) ** 2, 0) / errors.length
    const stdDev = Math.sqrt(variance)

    return {
      offsetMs: median,
      stdDevMs: stdDev,
      taps: errors.length,
      consistent: stdDev <= CALIBRATION_MAX_STDDEV_MS,
    }
  }
}
