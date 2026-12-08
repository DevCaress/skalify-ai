import { beforeEach, describe, expect, it } from 'vitest'
import { Session } from '@/engine/session'
import type { ChartNote } from '@/engine/chart'

function note(pitch: number, start: number, id: string): ChartNote {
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

const notes = [note(60, 0, 'a'), note(62, 1, 'b'), note(64, 2, 'c')]

describe('Session', () => {
  let session: Session

  beforeEach(() => {
    session = new Session()
    session.load(notes)
  })

  it('empieza en idle', () => {
    expect(session.state).toBe('idle')
    expect(session.cursor).toBe(0)
  })

  it('pasa por countingIn a waiting', () => {
    session.start(1, 1000)
    expect(session.state).toBe('countingIn')
    session.update(0, 1500)
    expect(session.state).toBe('countingIn')
    session.update(0, 2100)
    expect(session.state).toBe('waiting')
  })

  it('avanza y marca en verde cuando la nota es correcta', () => {
    session.start(0, 1000)
    session.update(0, 1100)
    const outcome = session.handleNoteOn(60, 0, 1100)
    expect(outcome.kind).toBe('hit')
    expect(session.cursor).toBe(1)
    expect(session.statuses[0]).toBe('hit')
    expect(session.score.hits).toBe(1)
    expect(session.score.streak).toBe(1)
  })

  it('NO avanza con una nota incorrecta y la deja en rojo', () => {
    session.start(0, 1000)
    session.update(0, 1100)
    const outcome = session.handleNoteOn(61, 0, 1100)
    expect(outcome.kind).toBe('miss')
    expect(session.cursor).toBe(0)
    expect(session.statuses[0]).toBe('pending')
    expect(session.flashes.has('a')).toBe(true)
    expect(session.flashes.get('a')!.kind).toBe('miss')
    expect(session.score.misses).toBe(1)
    expect(session.score.streak).toBe(0)
  })

  it('vuelve a waiting tras el feedback y admite la nota correcta', () => {
    session.start(0, 1000)
    session.update(0, 1100)
    session.handleNoteOn(61, 0, 1100)
    expect(session.state).toBe('miss')
    session.update(0, 1400)
    expect(session.state).toBe('waiting')
    session.handleNoteOn(60, 0, 1400)
    expect(session.cursor).toBe(1)
    expect(session.score.hits).toBe(1)
  })

  it('espera indefinidamente sin auto-avance', () => {
    session.start(0, 1000)
    session.update(0, 1100)
    session.update(99, 100_000)
    expect(session.cursor).toBe(0)
    expect(session.state).toBe('waiting')
  })

  it('auto-avanza cuando el modo práctica está activo', () => {
    const practice = new Session({ autoAdvanceAfterMs: 1500 })
    practice.load(notes)
    practice.start(0, 1000)
    practice.update(0, 1100)
    practice.update(2, 1200)
    expect(practice.cursor).toBe(1)
    expect(practice.statuses[0]).toBe('missed')
  })

  it('termina al acertar la última nota', () => {
    session.start(0, 1000)
    session.update(0, 1100)
    session.handleNoteOn(60, 0, 1100)
    session.update(0, 1400)
    session.handleNoteOn(62, 1, 1400)
    session.update(0, 1700)
    session.handleNoteOn(64, 2, 1700)
    expect(session.state).toBe('finished')
    expect(session.cursor).toBe(3)
  })

  it('calcula la precisión y las estrellas', () => {
    session.start(0, 1000)
    session.update(0, 1100)
    session.handleNoteOn(61, 0, 1100) // fallo
    session.update(0, 1400)
    session.handleNoteOn(60, 0, 1400) // acierto
    expect(session.accuracy).toBeCloseTo(0.5)
    expect(session.stars).toBe(1)
  })

  it('con lookahead acepta la nota siguiente y marca la saltada', () => {
    const eager = new Session({ matcher: { lookaheadMs: 400 } })
    eager.load(notes)
    eager.start(0, 1000)
    eager.update(0, 1100)
    const outcome = eager.handleNoteOn(62, 0.8, 1100)
    expect(outcome.kind).toBe('hit')
    expect(eager.cursor).toBe(2)
    expect(eager.statuses[0]).toBe('skipped')
  })
})
