import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import {
  DEFAULT_INPUT_OFFSET_MS,
  DEFAULT_LOOKAHEAD_MS,
  DEFAULT_OCTAVE_TOLERANCE,
  DEFAULT_PX_PER_SECOND,
} from '@/engine/constants'
import type { Hand } from '@/engine/chart'
import type { SourceId } from '@/midi/midi-manager'

const STORAGE_KEY = 'piano-cs.settings.v1'

export interface SettingsSnapshot {
  sourceId: SourceId
  deviceId: string | null
  inputOffsetMs: number
  calibrationOffsetMs: number
  pxPerSecond: number
  hand: Hand | 'both'
  sectionIds: string[]
  rate: number
  lookaheadMs: number
  octaveTolerance: number
  strictExtras: boolean
  autoAdvanceAfterMs: number | null
  metronome: boolean
  showReference: boolean
  showLeftHand: boolean
}

export const useSettingsStore = defineStore('settings', () => {
  const sourceId = ref<SourceId>('web-midi')
  const deviceId = ref<string | null>(null)
  const inputOffsetMs = ref(DEFAULT_INPUT_OFFSET_MS)
  const calibrationOffsetMs = ref(0)
  const pxPerSecond = ref(DEFAULT_PX_PER_SECOND)
  const hand = ref<Hand | 'both'>('both')
  const sectionIds = ref<string[]>([])
  const rate = ref(1)
  const lookaheadMs = ref(DEFAULT_LOOKAHEAD_MS)
  const octaveTolerance = ref(DEFAULT_OCTAVE_TOLERANCE)
  const strictExtras = ref(false)
  const autoAdvanceAfterMs = ref<number | null>(null)
  const metronome = ref(false)
  const showReference = ref(true)
  const showLeftHand = ref(true)

  function snapshot(): SettingsSnapshot {
    return {
      sourceId: sourceId.value,
      deviceId: deviceId.value,
      inputOffsetMs: inputOffsetMs.value,
      calibrationOffsetMs: calibrationOffsetMs.value,
      pxPerSecond: pxPerSecond.value,
      hand: hand.value,
      sectionIds: [...sectionIds.value],
      rate: rate.value,
      lookaheadMs: lookaheadMs.value,
      octaveTolerance: octaveTolerance.value,
      strictExtras: strictExtras.value,
      autoAdvanceAfterMs: autoAdvanceAfterMs.value,
      metronome: metronome.value,
      showReference: showReference.value,
      showLeftHand: showLeftHand.value,
    }
  }

  function restore(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const saved = JSON.parse(raw) as Partial<SettingsSnapshot>
      if (saved.inputOffsetMs !== undefined) inputOffsetMs.value = saved.inputOffsetMs
      if (saved.calibrationOffsetMs !== undefined) calibrationOffsetMs.value = saved.calibrationOffsetMs
      if (saved.pxPerSecond !== undefined) pxPerSecond.value = saved.pxPerSecond
      if (saved.hand !== undefined) hand.value = saved.hand
      if (saved.rate !== undefined) rate.value = saved.rate
      if (saved.lookaheadMs !== undefined) lookaheadMs.value = saved.lookaheadMs
      if (saved.octaveTolerance !== undefined) octaveTolerance.value = saved.octaveTolerance
      if (saved.strictExtras !== undefined) strictExtras.value = saved.strictExtras
      if (saved.autoAdvanceAfterMs !== undefined) autoAdvanceAfterMs.value = saved.autoAdvanceAfterMs
      if (saved.metronome !== undefined) metronome.value = saved.metronome
      if (saved.showReference !== undefined) showReference.value = saved.showReference
    } catch {
      /* ajustes corruptos: se usan los valores por defecto */
    }
  }

  function persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot()))
    } catch {
      /* sin espacio o modo privado */
    }
  }

  watch(
    [inputOffsetMs, calibrationOffsetMs, pxPerSecond, hand, rate, lookaheadMs, octaveTolerance, strictExtras, autoAdvanceAfterMs, metronome, showReference],
    persist,
  )

  restore()

  return {
    sourceId,
    deviceId,
    inputOffsetMs,
    calibrationOffsetMs,
    pxPerSecond,
    hand,
    sectionIds,
    rate,
    lookaheadMs,
    octaveTolerance,
    strictExtras,
    autoAdvanceAfterMs,
    metronome,
    showReference,
    showLeftHand,
    snapshot,
    restore,
    persist,
  }
})
