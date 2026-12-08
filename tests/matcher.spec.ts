import { describe, expect, it } from 'vitest'
import { matchNote, pitchMatches, DEFAULT_MATCHER_SETTINGS } from '@/engine/matcher'
import type { ChartNote } from '@/engine/chart'

function note(pitch: number, start: number, id = `n${pitch}-${start}`): ChartNote {
  return {
    id,
    pitch,
    start,
    duration: 0.5,
    velocity: 80,
    hand: 'right',
    measure: 1,
    beat: 1,
    section: 'A',
  }
}

const notes = [note(60, 0), note(62, 1), note(64, 2)]

describe('pitchMatches', () => {
  it('acepta el tono exacto', () => {
    expect(pitchMatches(60, 60, 0)).toBe(true)
  })

  it('rechaza otro tono con tolerancia 0', () => {
    expect(pitchMatches(61, 60, 0)).toBe(false)
  })

  it('acepta la octava con tolerancia 12', () => {
    expect(pitchMatches(72, 60, 12)).toBe(true)
  })

  it('rechaza una octava con tolerancia 6', () => {
    expect(pitchMatches(72, 60, 6)).toBe(false)
  })
})

describe('matchNote', () => {
  it('acierta con el tono exacto y devuelve el error temporal', () => {
    const result = matchNote({
      notes,
      cursor: 0,
      pitch: 60,
      songTime: 0.02,
      settings: DEFAULT_MATCHER_SETTINGS,
    })
    expect(result.kind).toBe('hit')
    if (result.kind === 'hit') {
      expect(result.index).toBe(0)
      expect(result.errorMs).toBeCloseTo(20)
    }
  })

  it('falla y NO avanza con un tono incorrecto', () => {
    const result = matchNote({
      notes,
      cursor: 0,
      pitch: 61,
      songTime: 0,
      settings: DEFAULT_MATCHER_SETTINGS,
    })
    expect(result.kind).toBe('miss')
  })

  it('no acepta la nota siguiente sin lookahead', () => {
    const result = matchNote({
      notes,
      cursor: 0,
      pitch: 62,
      songTime: 0,
      settings: { ...DEFAULT_MATCHER_SETTINGS, lookaheadMs: 0 },
    })
    expect(result.kind).toBe('miss')
  })

  it('acepta la nota siguiente dentro de la ventana de lookahead', () => {
    const result = matchNote({
      notes,
      cursor: 0,
      pitch: 62,
      songTime: 0.8,
      settings: { ...DEFAULT_MATCHER_SETTINGS, lookaheadMs: 400 },
    })
    expect(result.kind).toBe('hit')
    if (result.kind === 'hit') expect(result.index).toBe(1)
  })

  it('marca como extra una nota que existe más adelante', () => {
    const result = matchNote({
      notes,
      cursor: 0,
      pitch: 64,
      songTime: 0,
      settings: DEFAULT_MATCHER_SETTINGS,
    })
    expect(result.kind).toBe('miss')
    if (result.kind === 'miss') expect(result.extra).toBe(true)
  })

  it('no marca extra si el tono no existe en el chart', () => {
    const result = matchNote({
      notes,
      cursor: 0,
      pitch: 61,
      songTime: 0,
      settings: DEFAULT_MATCHER_SETTINGS,
    })
    if (result.kind === 'miss') expect(result.extra).toBe(false)
  })

  it('devuelve none cuando no queda ninguna nota', () => {
    const result = matchNote({
      notes: [],
      cursor: 0,
      pitch: 60,
      songTime: 0,
      settings: DEFAULT_MATCHER_SETTINGS,
    })
    expect(result.kind).toBe('none')
  })
})
