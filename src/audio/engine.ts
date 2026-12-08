import { FALLBACK_OUTPUT_LATENCY_SEC } from '@/engine/constants'

/**
 * Motor de audio: un único AudioContext, un bus maestro y la relación
 * entre el reloj del audio y `performance.now()`.
 */
export class AudioEngine {
  ctx: AudioContext | null = null
  master: GainNode | null = null
  musicGain: GainNode | null = null
  metronomeGain: GainNode | null = null

  /** Crea el contexto si hace falta y lo reanuda (debe llamarse tras un gesto del usuario). */
  async ensure(): Promise<AudioContext> {
    if (!this.ctx) {
      const Ctor: typeof AudioContext =
        window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new Ctor({ latencyHint: 'interactive' })
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.85
      this.master.connect(this.ctx.destination)

      this.musicGain = this.ctx.createGain()
      this.musicGain.gain.value = 0.8
      this.musicGain.connect(this.master)

      this.metronomeGain = this.ctx.createGain()
      this.metronomeGain.gain.value = 0.6
      this.metronomeGain.connect(this.master)
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume()
    }
    return this.ctx
  }

  /** Latencia de salida del audio (segundos). */
  get outputLatency(): number {
    const ctx = this.ctx
    if (!ctx) return FALLBACK_OUTPUT_LATENCY_SEC
    const latency = (ctx as AudioContext & { outputLatency?: number }).outputLatency
    return latency && latency > 0 ? latency : ctx.baseLatency || FALLBACK_OUTPUT_LATENCY_SEC
  }

  /**
   * Convierte un instante del reloj del AudioContext en `performance.now()`.
   * `getOutputTimestamp` da el par (contextTime, performanceTime) del frame
   * que está sonando ahora mismo, con la latencia de salida ya incluida.
   */
  perfTimeForAudioTime(audioTime: number): number {
    const ctx = this.ctx
    if (!ctx) return performance.now()
    const timestamp = ctx.getOutputTimestamp?.()
    if (
      timestamp &&
      typeof timestamp.contextTime === 'number' &&
      timestamp.contextTime > 0 &&
      typeof timestamp.performanceTime === 'number'
    ) {
      return timestamp.performanceTime + (audioTime - timestamp.contextTime) * 1000
    }
    return performance.now() + (audioTime - ctx.currentTime) * 1000
  }
}
