import { describe, expect, it } from 'vitest'
import { SongClock } from '@/engine/clock'

function makeClock(): SongClock {
  const clock = new SongClock()
  clock.outputLatency = 0
  clock.inputOffsetMs = 0
  clock.calibrationOffsetMs = 0
  clock.start(0, 0)
  return clock
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('SongClock', () => {
  it('el tiempo de la canción avanza con el reloj', async () => {
    const clock = makeClock()
    const before = clock.songTime()
    await sleep(60)
    expect(clock.songTime()).toBeGreaterThan(before)
  })

  it('se congela en el instante indicado', async () => {
    const clock = makeClock()
    clock.freezeAt(0.5)
    expect(clock.songTime()).toBeCloseTo(0.5, 3)
    await sleep(80)
    expect(clock.songTime()).toBeCloseTo(0.5, 3)
    expect(clock.isFrozen).toBe(true)
  })

  it('el reloj de pared sigue avanzando mientras está congelado', async () => {
    const clock = makeClock()
    clock.freezeAt(0.5)
    const before = clock.wallSongTime()
    await sleep(80)
    expect(clock.wallSongTime()).toBeGreaterThan(before)
  })

  it('al reanudar continúa desde el instante congelado', async () => {
    const clock = makeClock()
    clock.freezeAt(0.5)
    await sleep(80)
    clock.unfreeze()
    expect(clock.songTime()).toBeCloseTo(0.5, 2)
    expect(clock.isFrozen).toBe(false)
    await sleep(50)
    expect(clock.songTime()).toBeGreaterThan(0.5)
  })

  it('aplica la latencia de salida y los offsets', () => {
    const clock = new SongClock()
    clock.outputLatency = 0.02
    clock.inputOffsetMs = 30
    clock.calibrationOffsetMs = -10
    clock.start(0, 0)
    // songTime = elapsed - 0.02 + (30 - 10)/1000
    expect(clock.songTime()).toBeCloseTo(-0.02 + 0.02, 3)
  })
})
