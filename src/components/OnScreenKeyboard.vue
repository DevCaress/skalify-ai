<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '@/stores/game'
import { isBlackKey, noteName } from '@/engine/notes'

const game = useGameStore()

interface Key {
  pitch: number
  black: boolean
  /** Porcentaje de la izquierda (para las blancas) o del centro (para las negras). */
  left: number
  width: number
}

const range = computed(() => game.prepared?.range ?? { lowMidi: 48, highMidi: 84 })

const keys = computed<Key[]>(() => {
  const { lowMidi, highMidi } = range.value
  const whites: number[] = []
  for (let pitch = lowMidi; pitch <= highMidi; pitch++) {
    if (!isBlackKey(pitch)) whites.push(pitch)
  }
  if (whites.length === 0) return []

  const whiteWidth = 100 / whites.length
  const blackWidth = whiteWidth * 0.62
  const result: Key[] = []
  let whiteIndex = 0

  for (let pitch = lowMidi; pitch <= highMidi; pitch++) {
    if (!isBlackKey(pitch)) {
      result.push({ pitch, black: false, left: whiteIndex * whiteWidth, width: whiteWidth })
      whiteIndex += 1
    } else {
      // La tecla negra se apoya en el borde derecho de la tecla blanca anterior.
      const left = whiteIndex * whiteWidth - blackWidth / 2
      result.push({ pitch, black: true, left, width: blackWidth })
    }
  }
  return result
})

const expectedPitch = computed(() => game.visibleNotes[game.cursor]?.pitch ?? null)

function press(pitch: number): void {
  game.handleMidiEvent({ type: 'noteon', note: pitch, velocity: 100, time: performance.now() })
}

function release(pitch: number): void {
  game.handleMidiEvent({ type: 'noteoff', note: pitch, time: performance.now() })
}
</script>

<template>
  <div class="keyboard">
    <div
      v-for="key in keys"
      :key="key.pitch"
      class="key"
      :class="{
        black: key.black,
        held: game.session.held.has(key.pitch),
        expected: expectedPitch === key.pitch,
      }"
      :style="{ left: `${key.left}%`, width: `${key.width}%` }"
      :title="noteName(key.pitch)"
      @pointerdown.prevent="press(key.pitch)"
      @pointerup="release(key.pitch)"
      @pointerleave="release(key.pitch)"
      @pointercancel="release(key.pitch)"
    >
      <span v-if="!key.black" class="label">{{ noteName(key.pitch) }}</span>
    </div>
  </div>
</template>

<style scoped>
.keyboard {
  position: relative;
  height: 96px;
  width: 100%;
  border-radius: 10px;
  overflow: hidden;
  background: #05060c;
  border: 1px solid rgba(255, 255, 255, 0.07);
  user-select: none;
  touch-action: none;
}

.key {
  position: absolute;
  top: 0;
  height: 100%;
  border: 1px solid #0b0d16;
  cursor: pointer;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-bottom: 4px;
  font-size: 9px;
  color: #7b829c;
}

.key.white,
.key:not(.black) {
  background: #e9ecf5;
}

.key.black {
  height: 62%;
  z-index: 2;
  background: #232742;
  color: #8f97b8;
}

.key.held:not(.black) {
  background: #c3c9e0;
}

.key.held.black {
  background: #3b4268;
}

.key.expected {
  box-shadow: inset 0 -4px 0 #fde68a;
}

.key.expected:not(.black) {
  background: #fff8e1;
}

.label {
  pointer-events: none;
}
</style>
