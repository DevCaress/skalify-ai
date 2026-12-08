/**
 * Verifica el chart generado contra el MIDI original.
 *
 *   pnpm chart:verify
 *
 * Comprueba el sha256 de la fuente, los metadatos y las guardas de
 * integridad (apertura, ostinato, anclajes de sección).
 */
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeTickToSeconds, parseMidi } from './lib/midi.ts'
import type { SongChart } from '../src/engine/chart.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

const problems: string[] = []

function check(condition: boolean, message: string): void {
  if (!condition) problems.push(message)
}

async function main(): Promise<void> {
  const id = 'fur-elise'
  // 1. Fuente
  const midiBytes = await readFile(resolve(here, 'cache', `${id}.mid`))
  const sha256 = createHash('sha256').update(midiBytes).digest('hex')
  const stored = JSON.parse(await readFile(resolve(here, 'sources.json'), 'utf8')) as Record<
    string,
    { sha256: string }
  >
  check(stored[id]?.sha256 === sha256, `El sha256 de la fuente no coincide (${sha256})`)

  // 2. Chart
  const chart = JSON.parse(
    await readFile(resolve(root, 'src/songs/data', `${id}.json`), 'utf8'),
  ) as SongChart

  check(chart.bpm === 72, `Tempo inesperado: ${chart.bpm}`)
  check(
    chart.timeSignature[0] === 3 && chart.timeSignature[1] === 8,
    `Compás inesperado: ${chart.timeSignature.join('/')}`,
  )
  check(chart.notes.length === 905, `Se esperaban 905 notas, hay ${chart.notes.length}`)
  check(
    Math.abs(chart.duration - 130.417) < 0.5,
    `Duración inesperada: ${chart.duration}s`,
  )

  // 3. Apertura
  const right = chart.notes.filter((note) => note.hand === 'right')
  const opening = right.slice(0, 9).map((note) => note.pitch)
  check(
    opening.join(',') === '76,75,76,75,76,71,74,72,69',
    `Apertura inesperada: ${opening.join(',')}`,
  )
  const left = chart.notes.filter((note) => note.hand === 'left').slice(0, 3).map((note) => note.pitch)
  check(left.join(',') === '45,52,57', `Ostinato inesperado: ${left.join(',')}`)

  // 4. Coherencia con el MIDI
  const midi = parseMidi(new Uint8Array(midiBytes))
  const tickToSeconds = makeTickToSeconds(midi.tempos, midi.ppqn)
  const midiRight = midi.tracks.find((track) => track.name.trim().startsWith('up'))!
  check(
    midiRight.notes.length === right.length,
    `La mano derecha no cuadra: MIDI ${midiRight.notes.length} vs chart ${right.length}`,
  )
  for (let i = 0; i < Math.min(50, right.length); i++) {
    const expected = tickToSeconds(midiRight.notes[i]!.tick)
    check(
      Math.abs(right[i]!.start - expected) < 0.002,
      `La nota ${right[i]!.id} no cuadra con el MIDI (${right[i]!.start} vs ${expected})`,
    )
  }

  // 5. Secciones
  const expectedSections = ['A', 'B', 'A2', 'C', 'A3']
  check(
    chart.sections.map((section) => section.id).join(',') === expectedSections.join(','),
    `Secciones inesperadas: ${chart.sections.map((section) => section.id).join(',')}`,
  )
  for (const note of chart.notes) {
    const section = chart.sections.find(
      (candidate) => note.start >= candidate.start && note.start < candidate.end,
    )
    check(section?.id === note.section, `La nota ${note.id} está en la sección equivocada`)
  }

  if (problems.length) {
    console.error(`✗ ${problems.length} problemas:`)
    for (const problem of problems) console.error(`  · ${problem}`)
    process.exit(1)
  }

  console.log(`✓ Chart verificado: ${chart.notes.length} notas, ${chart.duration}s`)
  console.log(`✓ Secciones: ${chart.sections.map((s) => `${s.id}@${s.start}s`).join(' ')}`)
  console.log(`✓ sha256 de la fuente: ${sha256}`)
}

main().catch((error) => {
  console.error(`✗ ${(error as Error).message}`)
  process.exit(1)
})
