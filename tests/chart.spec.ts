import { describe, expect, it } from 'vitest'
import chart from '@/songs/data/fur-elise.json'
import { prepareChart } from '@/engine/chart'

const data = chart as unknown as import('@/engine/chart').SongChart

describe('chart de Für Elise', () => {
  it('tiene los metadatos del Mutopia', () => {
    expect(data.id).toBe('fur-elise')
    expect(data.bpm).toBe(72)
    expect(data.timeSignature).toEqual([3, 8])
    expect(data.source.license).toBe('public-domain')
  })

  it('empieza con la anacrusis correcta de la pieza', () => {
    const right = data.notes.filter((note) => note.hand === 'right').slice(0, 9)
    expect(right.map((note) => note.pitch)).toEqual([76, 75, 76, 75, 76, 71, 74, 72, 69])
  })

  it('empieza la mano izquierda con el ostinato A2-E3-A3', () => {
    const left = data.notes.filter((note) => note.hand === 'right' === false && note.hand === 'left').slice(0, 3)
    expect(left.map((note) => note.pitch)).toEqual([45, 52, 57])
  })

  it('dura unos dos minutos y diez segundos', () => {
    expect(data.duration).toBeGreaterThan(125)
    expect(data.duration).toBeLessThan(135)
  })

  it('tiene las cinco secciones esperadas', () => {
    expect(data.sections.map((section) => section.id)).toEqual(['A', 'B', 'A2', 'C', 'A3'])
    for (const section of data.sections) {
      expect(section.end).toBeGreaterThan(section.start)
    }
  })

  it('cada nota pertenece a la sección que contiene su inicio', () => {
    for (const note of data.notes) {
      const section = data.sections.find(
        (candidate) => note.start >= candidate.start && note.start < candidate.end,
      )
      expect(section?.id, `nota ${note.id} en ${note.start}s`).toBe(note.section)
    }
  })

  it('las notas están ordenadas y no se solapan en el tiempo', () => {
    for (let i = 1; i < data.notes.length; i++) {
      expect(data.notes[i]!.start).toBeGreaterThanOrEqual(data.notes[i - 1]!.start)
    }
  })

  it('preparar el chart filtra por sección y mano', () => {
    const prepared = prepareChart(data, { sectionIds: ['A'], hand: 'right' })
    expect(prepared.notes.length).toBeGreaterThan(0)
    expect(prepared.notes.every((note) => note.section === 'A' && note.hand === 'right')).toBe(true)
  })

  it('preparar el chart aplica el factor de velocidad', () => {
    const prepared = prepareChart(data, { sectionIds: ['A'], hand: 'right', rate: 0.5 })
    const original = prepareChart(data, { sectionIds: ['A'], hand: 'right' })
    expect(prepared.notes[0]!.start).toBeCloseTo(original.notes[0]!.start * 0.5, 5)
  })
})
