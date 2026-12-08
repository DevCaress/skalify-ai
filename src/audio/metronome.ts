/**
 * Metrónomo con programación sample-accurate sobre el reloj del AudioContext.
 *
 * Como el reproductor de la canción, se programa por ventanas a partir del
 * reloj de la canción, para que se detenga junto con el juego.
 */
export class Metronome {
  private ctx: AudioContext
  private destination: AudioNode
  private sources: OscillatorNode[] = []
  private nextBeat = 0

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx
    this.destination = destination
  }

  /** Programa `count` clics desde `startTime` (reloj de audio). */
  schedule(startTime: number, bpm: number, count: number, accentFirst = true): number[] {
    const secondsPerBeat = 60 / bpm
    const times: number[] = []
    for (let i = 0; i < count; i++) {
      const time = startTime + i * secondsPerBeat
      times.push(time)
      this.click(time, accentFirst && i === 0)
    }
    return times
  }

  /** Reinicia la cuenta de pulsos del metrónomo continuo. */
  reset(): void {
    this.nextBeat = 0
  }

  /** Salta pulsos, para empezar tras la cuenta atrás. */
  skip(beats: number): void {
    this.nextBeat += beats
  }

  /**
   * Programa clics desde `startTime` hasta `endTime` (reloj de audio).
   * Se usa para el metrónomo de la calibración, que es independiente del
   * reloj de la canción.
   */
  scheduleUntil(startTime: number, bpm: number, endTime: number): number[] {
    const secondsPerBeat = 60 / bpm
    const times: number[] = []
    for (let time = startTime; time < endTime; time += secondsPerBeat) {
      times.push(time)
      this.click(time, false)
    }
    return times
  }

  /**
   * Programa los pulsos que entran en la ventana alrededor del reloj de la
   * canción `playhead`.
   */
  update(playhead: number, bpm: number, horizon = 0.3): void {
    const secondsPerBeat = 60 / bpm
    const limit = playhead + horizon
    while (this.nextBeat * secondsPerBeat <= limit) {
      const songTime = this.nextBeat * secondsPerBeat
      this.nextBeat += 1
      if (songTime < playhead - 0.15) continue
      const when = this.ctx.currentTime + Math.max(0, songTime - playhead)
      this.click(when, false)
    }
  }

  private click(time: number, accent: boolean): void {
    const oscillator = this.ctx.createOscillator()
    oscillator.type = 'sine'
    oscillator.frequency.value = accent ? 1600 : 1000

    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(accent ? 0.9 : 0.55, time + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05)

    oscillator.connect(gain)
    gain.connect(this.destination)
    oscillator.start(time)
    oscillator.stop(time + 0.08)
    this.sources.push(oscillator)
  }

  stop(): void {
    for (const source of this.sources) {
      try {
        source.stop()
      } catch {
        /* ya parado */
      }
    }
    this.sources = []
  }
}
