import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef } from 'vue'
import { AudioEngine } from '@/audio/engine'
import { Calibration } from '@/audio/calibration'
import { Metronome } from '@/audio/metronome'
import { PianoVoice } from '@/audio/piano'
import { SongPlayer } from '@/audio/song-player'
import { COUNT_IN_BEATS } from '@/engine/constants'
import { SongClock } from '@/engine/clock'
import { prepareChart, type ChartNote, type PreparedChart, type SongChart } from '@/engine/chart'
import { Session, type GameState } from '@/engine/session'
import { getProgress, saveProgress } from '@/engine/storage'
import { MidiManager } from '@/midi/midi-manager'
import { SimulatedSource } from '@/midi/simulated'
import type { MidiDeviceInfo, MidiEvent, MidiStatus } from '@/midi/types'
import { getSong, songs } from '@/songs/registry'
import { useSettingsStore } from './settings'

export interface SectionProgress {
  id: string
  name: string
  done: boolean
}

export const useGameStore = defineStore('game', () => {
  const settings = useSettingsStore()

  const audio = new AudioEngine()
  const clock = new SongClock()
  const midi = new MidiManager()
  const session = new Session()

  let songPlayer: SongPlayer | null = null
  let metronome: Metronome | null = null
  let calibration: Calibration | null = null
  const voices = new Map<number, PianoVoice>()

  const songId = ref(songs[0]!.id)
  const chart = shallowRef<SongChart | null>(null)
  const prepared = shallowRef<PreparedChart | null>(null)

  const gameState = ref<GameState>('idle')
  const cursor = ref(0)
  const expectedNoteId = ref<string | null>(null)
  const countInRemaining = ref(0)

  const score = reactive({
    hits: 0,
    misses: 0,
    extras: 0,
    streak: 0,
    maxStreak: 0,
    accuracy: 1,
    stars: 0,
    progress: 0,
    timingErrorMs: 0,
  })

  const midiStatus = ref<MidiStatus>('idle')
  const midiMessage = ref('')
  const devices = ref<MidiDeviceInfo[]>([])
  /** Tonos pulsados ahora mismo (copia reactiva de `session.held`). */
  const heldPitches = ref<number[]>([])
  const lastFeedback = ref<{ pitch: number; kind: 'hit' | 'miss'; at: number } | null>(null)
  const bestProgress = ref(getProgress(songs[0]!.id))

  const song = computed(() => getSong(songId.value))

  /** Notas que se dibujan (las del filtro actual). */
  const visibleNotes = computed<ChartNote[]>(() => prepared.value?.notes ?? [])

  const measureLines = computed<number[]>(() => {
    const current = chart.value
    const prep = prepared.value
    if (!current || !prep) return []
    const secondsPerMeasure = (60 / current.bpm) * (current.timeSignature[0] * 4) / current.timeSignature[1]
    const lines: number[] = []
    const start = prep.notes[0]?.start ?? 0
    const end = prep.duration
    for (let time = Math.ceil(start / secondsPerMeasure) * secondsPerMeasure; time < end; time += secondsPerMeasure) {
      lines.push(time)
    }
    return lines
  })

  const sectionMarkers = computed(() =>
    (prepared.value?.sections ?? []).map((section) => ({ time: section.start, name: section.name })),
  )

  // --- Ciclo de vida -------------------------------------------------------

  function init(): void {
    midi.onStatus((status, message) => {
      midiStatus.value = status
      midiMessage.value = message ?? ''
    })
    midi.onDevices((list) => {
      devices.value = list
    })
    midi.onEvent(handleMidiEvent)
    void midi.use(settings.sourceId)
    loadSong(songId.value)
  }

  function loadSong(id: string): void {
    const entry = getSong(id)
    if (!entry) return
    songId.value = id
    chart.value = entry.chart
    bestProgress.value = getProgress(id)
    if (!settings.sectionIds.length) settings.sectionIds = [...entry.defaultSections]
    applyFilter()
  }

  /** Aplica los filtros actuales (sección, mano, velocidad) al chart. */
  function applyFilter(): void {
    const current = chart.value
    if (!current) return
    const sectionIds = settings.sectionIds.length ? settings.sectionIds : undefined
    const result = prepareChart(current, {
      sectionIds,
      hand: settings.hand === 'both' ? 'both' : settings.hand,
      rate: settings.rate,
    })
    prepared.value = result
    session.load(result.notes, {
      matcher: {
        lookaheadMs: settings.lookaheadMs,
        octaveTolerance: settings.octaveTolerance,
        strictExtras: settings.strictExtras,
      },
      autoAdvanceAfterMs: settings.autoAdvanceAfterMs,
    })
    syncState()
  }

  async function start(): Promise<void> {
    const prep = prepared.value
    if (!prep || prep.notes.length === 0) return
    const ctx = await audio.ensure()

    clock.outputLatency = audio.outputLatency
    clock.inputOffsetMs = settings.inputOffsetMs
    clock.calibrationOffsetMs = settings.calibrationOffsetMs

    session.load(prep.notes, {
      matcher: {
        lookaheadMs: settings.lookaheadMs,
        octaveTolerance: settings.octaveTolerance,
        strictExtras: settings.strictExtras,
      },
      autoAdvanceAfterMs: settings.autoAdvanceAfterMs,
    })

    const now = performance.now()
    const bpm = (chart.value?.bpm ?? 72) * settings.rate
    const countInSeconds = (COUNT_IN_BEATS * 60) / bpm
    const countInMs = countInSeconds * 1000
    clock.start(0, countInMs)
    session.start(countInSeconds, now)

    // Metrónomo de cuenta atrás
    metronome?.stop()
    metronome = new Metronome(ctx, audio.metronomeGain!)
    const audioNow = ctx.currentTime
    metronome.schedule(audioNow + 0.05, bpm, COUNT_IN_BEATS)
    metronome.reset()
    metronome.skip(COUNT_IN_BEATS)

    // Canción de referencia: se programa por ventanas desde el reloj de la
    // canción, así se detiene junto con el juego cuando espera al jugador.
    songPlayer?.stop()
    if (settings.showReference) {
      songPlayer = new SongPlayer(ctx, audio.musicGain!)
      songPlayer.load(prep.notes)
    }

    // Fuente simulada
    const simulated = midi.get('simulated')
    if (simulated instanceof SimulatedSource) {
      simulated.load(prep.notes)
    }

    gameState.value = 'countingIn'
    syncState()
  }

  function stop(): void {
    clock.stop()
    session.state = 'idle'
    songPlayer?.stop()
    metronome?.stop()
    for (const voice of voices.values()) voice.release()
    voices.clear()
    gameState.value = 'idle'
    syncState()
  }

  function toggle(): void {
    if (gameState.value === 'waiting' || gameState.value === 'hit' || gameState.value === 'miss') {
      session.pause()
      clock.freezeAt(clock.songTime())
    } else if (gameState.value === 'paused') {
      session.resume()
      clock.unfreeze()
    }
    syncState()
  }

  // --- Entrada -------------------------------------------------------------

  let sustainPedal = false

  function handleMidiEvent(event: MidiEvent): void {
    if (event.type === 'noteon') {
      // Nota repetida: algunos pianos envían dos note-on por pulsación.
      // Si el tono ya está pulsado, se ignora el segundo.
      if (session.held.has(event.note)) return
      playUserNote(event.note, event.velocity)
      const songTime = clock.songTime(event.time)
      const wallSongTime = clock.wallSongTime(event.time)
      const outcome = session.handleNoteOn(event.note, songTime, performance.now(), wallSongTime)
      if (outcome.kind === 'hit') {
        clock.unfreeze()
        lastFeedback.value = { pitch: event.note, kind: 'hit', at: performance.now() }
      } else if (outcome.kind === 'miss') {
        lastFeedback.value = { pitch: event.note, kind: 'miss', at: performance.now() }
      }
      syncState()
    } else if (event.type === 'noteoff') {
      releaseUserNote(event.note)
      session.handleNoteOff(event.note)
    } else if (event.type === 'cc' && event.controller === 64) {
      // Pedal de sustain: solo afecta al audio.
      if (event.value >= 64) {
        sustainPedal = true
      } else if (sustainPedal) {
        sustainPedal = false
        for (const voice of voices.values()) voice.release()
        voices.clear()
      }
    }
    syncState()
  }

  function playUserNote(pitch: number, velocity: number): void {
    const ctx = audio.ctx
    if (!ctx || !audio.musicGain) return
    // La referencia no debe sonar ese tono a la vez que el usuario.
    songPlayer?.setHeld(pitch, true)
    const voice = new PianoVoice(ctx, audio.musicGain)
    voice.start(pitch, velocity, ctx.currentTime)
    voices.set(pitch, voice)
  }

  function releaseUserNote(pitch: number): void {
    songPlayer?.setHeld(pitch, false)
    const voice = voices.get(pitch)
    if (!voice) return
    if (sustainPedal) return
    voice.release()
    voices.delete(pitch)
  }

  // --- Bucle ---------------------------------------------------------------

  /** Se llama en cada fotograma desde el lienzo. */
  function tick(): void {
    const songTime = clock.songTime()

    // El juego espera: cuando el reloj alcanza la nota pendiente, se congela
    // en ella hasta que el usuario toca la tecla correcta.
    const expected = session.expected
    if (expected && session.state === 'waiting' && songTime >= expected.start) {
      clock.freezeAt(expected.start)
    } else if (session.state === 'paused' && !clock.isFrozen) {
      clock.freezeAt(songTime)
    }

    session.update(songTime, performance.now())

    // La música de referencia y el simulador siguen al reloj de la canción.
    // La nota que espera el usuario se le deja a él, para que no suene doble.
    // Durante la cuenta atrás no se programa nada: el reloj aún no ha salido.
    if (session.state !== 'countingIn') {
      songPlayer?.setExpected(session.expected?.id ?? null)
      songPlayer?.update(clock.songTime())
      if (settings.metronome) {
        metronome?.update(clock.songTime(), (chart.value?.bpm ?? 72) * settings.rate)
      }
      const simulated = midi.get('simulated')
      if (simulated instanceof SimulatedSource) simulated.update(clock.songTime())
    }
    if (gameState.value === 'countingIn') {
      countInRemaining.value = Math.max(0, session.countInUntil - performance.now())
    }
    if (session.state !== gameState.value) {
      if (session.state === 'finished') onFinished()
      gameState.value = session.state
    }
    syncState()
  }

  function syncState(): void {
    gameState.value = session.state
    cursor.value = session.cursor
    expectedNoteId.value = session.expected?.id ?? null
    score.hits = session.score.hits
    score.misses = session.score.misses
    score.extras = session.score.extras
    score.streak = session.score.streak
    score.maxStreak = session.score.maxStreak
    score.accuracy = session.accuracy
    score.stars = session.stars
    score.progress = session.progress
    score.timingErrorMs = session.averageTimingErrorMs
    // `session.held` es un Set plano: se copia a una ref para que el teclado en
    // pantalla refleje al instante las teclas que se pulsan y se sueltan.
    const held = session.held
    const current = heldPitches.value
    if (current.length !== held.size || current.some((pitch) => !held.has(pitch))) {
      heldPitches.value = [...held]
    }
  }

  function onFinished(): void {
    const completedSections = (prepared.value?.sections ?? []).map((section) => section.id)
    bestProgress.value = saveProgress(songId.value, {
      bestAccuracy: session.accuracy,
      bestStreak: session.score.maxStreak,
      stars: session.stars,
      completed: true,
      attempts: 1,
      lastPlayed: Date.now(),
      completedSections,
    })
  }

  // --- Calibración ---------------------------------------------------------

  async function startCalibration(): Promise<void> {
    const ctx = await audio.ensure()
    metronome?.stop()
    metronome = new Metronome(ctx, audio.metronomeGain!)
    calibration = new Calibration(audio, metronome)
    calibration.start(60, 30)
  }

  function stopCalibration(): void {
    calibration?.stop()
    calibration = null
  }

  function registerCalibrationTap(time: number): void {
    calibration?.addTap(time)
  }

  function calibrationResult() {
    return calibration?.result() ?? null
  }

  function applyCalibration(offsetMs: number): void {
    settings.calibrationOffsetMs = Math.round(offsetMs)
    clock.calibrationOffsetMs = settings.calibrationOffsetMs
  }

  // --- Ajustes -------------------------------------------------------------

  function updateMidiSource(id: typeof settings.sourceId): void {
    settings.sourceId = id
    void midi.use(id)
  }

  function selectDevice(id: string | null): void {
    settings.deviceId = id
    midi.selectDevice(id)
  }

  function setHand(hand: 'left' | 'right' | 'both'): void {
    settings.hand = hand
    applyFilter()
  }

  function setSections(ids: string[]): void {
    settings.sectionIds = ids
    applyFilter()
  }

  function setRate(rate: number): void {
    settings.rate = rate
    applyFilter()
  }

  return {
    // estado
    songId,
    chart,
    prepared,
    gameState,
    cursor,
    expectedNoteId,
    countInRemaining,
    score,
    midiStatus,
    midiMessage,
    devices,
    lastFeedback,
    heldPitches,
    bestProgress,
    song,
    visibleNotes,
    measureLines,
    sectionMarkers,
    session,
    clock,
    audio,
    midi,
    // acciones
    init,
    loadSong,
    applyFilter,
    start,
    stop,
    toggle,
    tick,
    handleMidiEvent,
    startCalibration,
    stopCalibration,
    registerCalibrationTap,
    calibrationResult,
    applyCalibration,
    updateMidiSource,
    selectDevice,
    setHand,
    setSections,
    setRate,
  }
})
