<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useGameStore } from '@/stores/game'
import { computeKeyLayout } from '@/render/key-layout'
import { noteName } from '@/engine/notes'

const game = useGameStore()

const rootRef = ref<HTMLDivElement | null>(null)
const width = ref(0)
let observer: ResizeObserver | null = null

const range = computed(() => game.prepared?.range ?? { lowMidi: 48, highMidi: 84 })

/** La misma geometría que usa el lienzo: cada nota cae sobre su tecla. */
const layout = computed(() => computeKeyLayout(range.value.lowMidi, range.value.highMidi, width.value))

const expectedPitch = computed(() => game.visibleNotes[game.cursor]?.pitch ?? null)

function measure(): void {
  if (!rootRef.value) return
  width.value = rootRef.value.getBoundingClientRect().width
}

onMounted(() => {
  measure()
  observer = new ResizeObserver(() => measure())
  if (rootRef.value) observer.observe(rootRef.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
})

function press(pitch: number): void {
  game.handleMidiEvent({ type: 'noteon', note: pitch, velocity: 100, time: performance.now() })
}

function release(pitch: number): void {
  game.handleMidiEvent({ type: 'noteoff', note: pitch, time: performance.now() })
}
</script>

<template>
  <div ref="rootRef" class="keyboard">
    <div
      v-for="key in layout.keys"
      :key="key.pitch"
      class="key"
      :class="{
        black: key.black,
        held: game.heldPitches.includes(key.pitch),
        expected: expectedPitch === key.pitch,
      }"
      :style="{ left: `${key.x}px`, width: `${key.width}px` }"
      :title="noteName(key.pitch)"
      @pointerdown.prevent="press(key.pitch)"
      @pointerup="release(key.pitch)"
      @pointerleave="release(key.pitch)"
      @pointercancel="release(key.pitch)"
    >
      <span v-if="!key.black && key.width > 26" class="label">{{ noteName(key.pitch) }}</span>
    </div>
  </div>
</template>

<style scoped>
.keyboard {
  position: relative;
  height: 124px;
  width: 100%;
  overflow: hidden;
  background: #05060c;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  user-select: none;
  touch-action: none;
}

.key {
  position: absolute;
  top: 0;
  height: 100%;
  border: 1px solid #0b0d16;
  border-radius: 0 0 4px 4px;
  cursor: pointer;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-bottom: 4px;
  font-size: 9px;
  color: #7b829c;
}

.key:not(.black) {
  background: #e9ecf5;
}

.key.black {
  height: 62%;
  z-index: 2;
  background: #232742;
  color: #8f97b8;
  border-radius: 0 0 3px 3px;
}

.key.held:not(.black) {
  background: #c3c9e0;
}

.key.held.black {
  background: #3b4268;
}

.key.expected {
  box-shadow: inset 0 -5px 0 #fde68a;
}

.key.expected:not(.black) {
  background: #fff8e1;
}

.label {
  pointer-events: none;
}
</style>
