/**
 * Convierte el MIDI de Für Elise (Mutopia, dominio público) al formato de
 * chart que consume la app.
 *
 *   pnpm chart:build
 *
 * El chart resultante se versiona en src/songs/data/fur-elise.json.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeTickToSeconds, parseMidi, type MidiFile, type RawNote } from './lib/midi.ts'
import { SOURCES } from './lib/sources.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')

/**
 * Rejilla de compases de Für Elise.
 *
 * El MIDI exportado por LilyPond tiene la anacrusis (4 corcheas) antes del
 * primer compás: la primera nota real (A4 en la mano derecha y A2 en la
 * izquierda) cae en el tick 768. Cada compás de 3/8 mide 576 ticks a PPQN 384.
 */
const PICKUP_TICKS = 768
const TICKS_PER_MEASURE = 576
const TICKS_PER_EIGHTH = 192

/**
 * Firmas de sección: la secuencia de alturas con la que empieza cada bloque
 * musical (extraídas del LilyPond original). Se buscan secuencialmente, cada
 * una a partir del inicio de la anterior, de modo que la repetición del tema
 * no se confunde con su primera aparición.
 */
/**
 * El tema principal completo (anacrusis + compases 1 a 6) en la mano derecha.
 * Se usa como ancla del último bloque: la figura de anacrusis suelta también
 * aparece como voz interior del final en Fa mayor, así que hace falta el
 * bloque entero para no confundirlas.
 */
const THEME_BODY = [
  76, 75, 76, 75, 76, 71, 74, 72, // anacrusis: E5 D#5 E5 D#5 E5 B4 D5 C5
  69, 60, 64, 69, // compás 1: A4 (C4 E4 A4)
  71, 64, 68, 71, // compás 2: B4 (E4 G#4 B4)
  72, 64, 76, 75, // compás 3: C5 (E4 E5 D#5)
  76, 75, 76, 71, 74, 72, // compás 4: E5 D#5 E5 B4 D5 C5
  69, 60, 64, 69, // compás 5
  71, 64, 72, 71, // compás 6: B4 (E4 C5 B4)
  69, // final alternativo: A4
]

const SECTION_ANCHORS: { id: string; name: string; signature: number[]; minSeconds: number }[] = [
  {
    id: 'A',
    name: 'Apertura (La menor)',
    signature: [76, 75, 76, 75, 76, 71, 74, 72, 69],
    minSeconds: 0,
  },
  {
    id: 'B',
    name: 'Episodio (Do mayor)',
    signature: [65, 69, 72],
    minSeconds: 20,
  },
  {
    id: 'A2',
    name: 'Retorno del tema',
    signature: [76, 75, 76, 75, 76, 71, 74, 72],
    minSeconds: 40,
  },
  {
    id: 'C',
    name: 'Final (Fa mayor)',
    signature: [64, 67, 73, 70],
    minSeconds: 60,
  },
  {
    id: 'A3',
    name: 'Tema final',
    signature: THEME_BODY,
    minSeconds: 100,
  },
]

function fail(message: string): never {
  throw new Error(message)
}

function findSignature(notes: RawNote[], signature: number[], fromTick: number): RawNote {
  for (let i = 0; i <= notes.length - signature.length; i++) {
    if (notes[i]!.tick < fromTick) continue
    let ok = true
    for (let k = 0; k < signature.length; k++) {
      if (notes[i + k]!.pitch !== signature[k]) {
        ok = false
        break
      }
    }
    if (ok) return notes[i]!
  }
  return fail(`No se encontró la firma [${signature.join(', ')}] a partir del tick ${fromTick}`)
}

function main(): Promise<void> {
  return (async () => {
    const id = 'fur-elise'
    const source = SOURCES[id]!
    const midiBytes = await readFile(resolve(here, 'cache', `${id}.mid`))
    const midi: MidiFile = parseMidi(new Uint8Array(midiBytes))

    // --- Metadatos ------------------------------------------------------
    const tempo = midi.tempos[0]
    if (!tempo) fail('El MIDI no tiene eventos de tempo')
    const timeSig = midi.timeSignatures[0]
    if (!timeSig) fail('El MIDI no tiene compás')
    if (timeSig.numerator !== 3 || timeSig.denominator !== 8) {
      fail(`Compás inesperado ${timeSig.numerator}/${timeSig.denominator} (se esperaba 3/8)`)
    }
    if (Math.abs(tempo.bpm - 72) > 0.5) fail(`Tempo inesperado ${tempo.bpm} BPM (se esperaba 72)`)

    const tickToSeconds = makeTickToSeconds(midi.tempos, midi.ppqn)

    // --- Pistas ---------------------------------------------------------
    // LilyPond nombra las pistas "up:" / "down:" (con dos puntos finales).
    const trackName = (name: string): string => name.trim().replace(/[^a-z]+$/i, '').toLowerCase()
    const rightTrack = midi.tracks.find((t) => trackName(t.name) === 'up')
    const leftTrack = midi.tracks.find((t) => trackName(t.name) === 'down')
    if (!rightTrack) fail('No se encontró la pista "up" (mano derecha)')
    if (!leftTrack) fail('No se encontró la pista "down" (mano izquierda)')
    if (!rightTrack.notes.length) fail('La pista "up" no tiene notas')

    // --- Guardas de integridad ------------------------------------------
    const rightPitches = rightTrack.notes.map((n) => n.pitch)
    const expectedOpening = [76, 75, 76, 75, 76, 71, 74, 72, 69]
    for (let i = 0; i < expectedOpening.length; i++) {
      if (rightPitches[i] !== expectedOpening[i]) {
        fail(
          `La apertura no coincide (esperado ${expectedOpening.join(',')}, ` +
            `obtenido ${rightPitches.slice(0, expectedOpening.length).join(',')}). ` +
            `El MIDI descargado no es el de Für Elise.`,
        )
      }
    }
    const leftPitches = leftTrack.notes.map((n) => n.pitch)
    const expectedLeft = [45, 52, 57]
    for (let i = 0; i < expectedLeft.length; i++) {
      if (leftPitches[i] !== expectedLeft[i]) {
        fail(`El ostinato de la mano izquierda no coincide (obtenido ${leftPitches.slice(0, 3).join(',')})`)
      }
    }

    // --- Secciones ------------------------------------------------------
    const lastTick = Math.max(
      rightTrack.notes[rightTrack.notes.length - 1]!.tick + rightTrack.notes[rightTrack.notes.length - 1]!.durationTicks,
      leftTrack.notes[leftTrack.notes.length - 1]!.tick +
        leftTrack.notes[leftTrack.notes.length - 1]!.durationTicks,
    )

    const sections: { id: string; name: string; startTick: number; endTick: number }[] = []
    let searchFrom = 0
    for (const anchor of SECTION_ANCHORS) {
      const note = findSignature(rightTrack.notes, anchor.signature, searchFrom)
      const minTick = Math.round(anchor.minSeconds * (midi.ppqn * 60) / tempo.bpm)
      if (note.tick < minTick) {
        fail(`La sección "${anchor.id}" aparece en ${note.tick} ticks, antes de lo esperado (${minTick})`)
      }
      if (sections.length) {
        sections[sections.length - 1]!.endTick = note.tick
      }
      sections.push({ id: anchor.id, name: anchor.name, startTick: note.tick, endTick: lastTick })
      searchFrom = note.tick + 1
      console.log(
        `· sección ${anchor.id.padEnd(2)} «${anchor.name}» → tick ${note.tick} (${tickToSeconds(note.tick).toFixed(1)}s)`,
      )
    }
    sections[sections.length - 1]!.endTick = lastTick

    // --- Notas -----------------------------------------------------------
    const sectionForTick = (tick: number): string => {
      for (const section of sections) {
        if (tick >= section.startTick && tick < section.endTick) return section.id
      }
      return sections[sections.length - 1]!.id
    }

    const measureForTick = (tick: number): number =>
      tick < PICKUP_TICKS ? 0 : Math.floor((tick - PICKUP_TICKS) / TICKS_PER_MEASURE) + 1

    const beatForTick = (tick: number): number => {
      const barStart = tick < PICKUP_TICKS ? 0 : PICKUP_TICKS + (measureForTick(tick) - 1) * TICKS_PER_MEASURE
      return Math.round((tick - barStart) / TICKS_PER_EIGHTH) + 1
    }

    interface ChartNote {
      id: string
      pitch: number
      start: number
      duration: number
      velocity: number
      hand: 'left' | 'right'
      measure: number
      beat: number
      section: string
    }

    const notes: ChartNote[] = []
    let counter = 0
    for (const [hand, track] of [
      ['right', rightTrack],
      ['left', leftTrack],
    ] as const) {
      for (const note of track.notes) {
        notes.push({
          id: `n${String(++counter).padStart(4, '0')}`,
          pitch: note.pitch,
          start: Number(tickToSeconds(note.tick).toFixed(6)),
          duration: Number(tickToSeconds(note.durationTicks).toFixed(6)),
          velocity: note.velocity,
          hand,
          measure: measureForTick(note.tick),
          beat: beatForTick(note.tick),
          section: sectionForTick(note.tick),
        })
      }
    }
    notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch)
    notes.forEach((note, index) => {
      note.id = `n${String(index + 1).padStart(4, '0')}`
    })

    const pitches = notes.map((n) => n.pitch)
    const chart = {
      id,
      title: 'Für Elise (WoO 59)',
      composer: 'L. van Beethoven',
      subtitle: 'Bagatela nº 25 en La menor',
      source: {
        url: source.url,
        license: source.license,
        attribution: source.attribution,
      },
      bpm: Number(tempo.bpm.toFixed(3)),
      timeSignature: [timeSig.numerator, timeSig.denominator] as [number, number],
      pickupTicks: PICKUP_TICKS,
      ticksPerMeasure: TICKS_PER_MEASURE,
      duration: Number(tickToSeconds(lastTick).toFixed(3)),
      range: {
        lowMidi: Math.min(...pitches),
        highMidi: Math.max(...pitches),
      },
      sections: sections.map((section) => ({
        id: section.id,
        name: section.name,
        start: Number(tickToSeconds(section.startTick).toFixed(6)),
        end: Number(tickToSeconds(section.endTick).toFixed(6)),
        startTick: section.startTick,
        endTick: section.endTick,
      })),
      notes,
    }

    const outDir = resolve(root, 'src/songs/data')
    await mkdir(outDir, { recursive: true })
    await writeFile(resolve(outDir, `${id}.json`), `${JSON.stringify(chart, null, 2)}\n`, 'utf8')
    console.log(`\n✓ ${notes.length} notas (${rightTrack.notes.length} derecha, ${leftTrack.notes.length} izquierda)`)
    console.log(`✓ duración ${chart.duration}s · rango MIDI ${chart.range.lowMidi}–${chart.range.highMidi}`)
    console.log(`✓ escrito en src/songs/data/${id}.json`)
  })()
}

main().catch((error) => {
  console.error(`✗ ${(error as Error).message}`)
  process.exit(1)
})
