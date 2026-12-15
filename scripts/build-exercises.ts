/**
 * Genera los charts de los ejercicios de técnica.
 *
 *   pnpm exercise:build
 *
 * Los ejercicios son patrones propios, no vienen de un MIDI externo: se
 * describen aquí como una lista de bloques (una mano por bloque) y se
 * escriben en src/exercises/data/<id>.json con el mismo formato de chart
 * que las canciones.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ChartNote, ChartSection, Hand, SongChart } from '../src/engine/chart.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

const PPQN = 480

interface HandBlock {
  sectionId: string
  sectionName: string
  hand: Hand
  /** Nota base (MIDI) sobre la que se aplica el patrón. */
  base: number
  /** Semitonos del patrón, en orden. */
  pattern: number[]
  repetitions: number
}

interface ExerciseSpec {
  id: string
  title: string
  subtitle: string
  bpm: number
  beatsPerMeasure: number
  /** Figura de cada nota, en negras. */
  beatsPerNote: number
  /** Proporción de la figura que se mantiene pulsada (1 = ligado). */
  legato: number
  velocity: number
  blocks: HandBlock[]
}

/** Do Re Mi Fa Sol Fa Mi Re: los cinco dedos, arriba y abajo. */
const FIVE_FINGERS = [0, 2, 4, 5, 7, 5, 4, 2]

const EXERCISES: ExerciseSpec[] = [
  {
    id: 'cinco-dedos-do',
    title: 'Los cinco dedos en Do',
    subtitle: 'Do-Re-Mi-Fa-Sol con los dedos 1-2-3-4-5',
    bpm: 60,
    beatsPerMeasure: 4,
    beatsPerNote: 1,
    legato: 0.9,
    velocity: 80,
    blocks: [
      {
        sectionId: 'MD',
        sectionName: 'Mano derecha',
        hand: 'right',
        base: 60, // Do4 (Do central)
        pattern: FIVE_FINGERS,
        repetitions: 4,
      },
      {
        sectionId: 'MI',
        sectionName: 'Mano izquierda',
        hand: 'left',
        base: 48, // Do3
        pattern: FIVE_FINGERS,
        repetitions: 4,
      },
    ],
  },
]

function buildChart(spec: ExerciseSpec): SongChart {
  const ticksPerNote = spec.beatsPerNote * PPQN
  const ticksPerMeasure = spec.beatsPerMeasure * PPQN
  const secondsPerTick = 60 / spec.bpm / PPQN
  const round = (value: number): number => Number(value.toFixed(6))

  const notes: ChartNote[] = []
  const sections: ChartSection[] = []
  let tick = 0
  let counter = 0

  for (const block of spec.blocks) {
    const startTick = tick
    for (let repetition = 0; repetition < block.repetitions; repetition++) {
      for (const semitone of block.pattern) {
        notes.push({
          id: `n${String(++counter).padStart(4, '0')}`,
          pitch: block.base + semitone,
          start: round(tick * secondsPerTick),
          duration: round(ticksPerNote * block.legato * secondsPerTick),
          velocity: spec.velocity,
          hand: block.hand,
          measure: Math.floor(tick / ticksPerMeasure) + 1,
          beat: ((tick % ticksPerMeasure) / ticksPerNote) + 1,
          section: block.sectionId,
        })
        tick += ticksPerNote
      }
    }
    sections.push({
      id: block.sectionId,
      name: block.sectionName,
      start: round(startTick * secondsPerTick),
      end: round(tick * secondsPerTick),
      startTick,
      endTick: tick,
    })
  }

  if (notes.length === 0) throw new Error(`El ejercicio "${spec.id}" no tiene notas`)
  // Cada sección termina donde acaba su última nota (el `tick` al que se ha
  // llegado), que es donde empieza la siguiente.
  const end = round(tick * secondsPerTick)

  const pitches = notes.map((note) => note.pitch)
  return {
    id: spec.id,
    title: spec.title,
    composer: 'Ejercicio de técnica',
    subtitle: spec.subtitle,
    source: {
      url: '',
      license: 'original',
      attribution: 'Ejercicio generado por el proyecto; no procede de una fuente externa.',
    },
    bpm: spec.bpm,
    timeSignature: [spec.beatsPerMeasure, 4],
    pickupTicks: 0,
    ticksPerMeasure,
    duration: end,
    range: { lowMidi: Math.min(...pitches), highMidi: Math.max(...pitches) },
    sections,
    notes,
  }
}

async function main(): Promise<void> {
  const outDir = resolve(root, 'src/exercises/data')
  await mkdir(outDir, { recursive: true })
  for (const spec of EXERCISES) {
    const chart = buildChart(spec)
    await writeFile(resolve(outDir, `${spec.id}.json`), `${JSON.stringify(chart, null, 2)}\n`, 'utf8')
    console.log(
      `✓ ${spec.id}: ${chart.notes.length} notas · ${chart.duration}s · ` +
        `rango MIDI ${chart.range.lowMidi}–${chart.range.highMidi} · ` +
        `${chart.sections.length} secciones`,
    )
  }
}

main().catch((error) => {
  console.error(`✗ ${(error as Error).message}`)
  process.exit(1)
})
