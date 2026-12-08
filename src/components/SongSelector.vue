<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '@/stores/game'
import { useSettingsStore } from '@/stores/settings'
import { songs } from '@/songs/registry'

const game = useGameStore()
const settings = useSettingsStore()

const sections = computed(() => game.chart?.sections ?? [])

const selectedSections = computed({
  get: () => settings.sectionIds,
  set: (value: string[]) => {
    game.setSections(value)
  },
})

function toggleSection(id: string): void {
  const current = settings.sectionIds
  const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
  selectedSections.value = next
}

function selectAll(): void {
  selectedSections.value = sections.value.map((section) => section.id)
}

function selectDefault(): void {
  const song = songs.find((entry) => entry.id === game.songId)
  selectedSections.value = song?.defaultSections ?? []
}

function onRateChange(event: Event): void {
  game.setRate(Number((event.target as HTMLSelectElement).value))
}
</script>

<template>
  <div class="panel">
    <h3>Canción</h3>

    <label class="field">
      <span>Pieza</span>
      <select
        :value="game.songId"
        @change="game.loadSong(($event.target as HTMLSelectElement).value)"
      >
        <option v-for="song in songs" :key="song.id" :value="song.id">
          {{ song.title }} — {{ song.composer }}
        </option>
      </select>
    </label>

    <div class="field">
      <span>Secciones</span>
      <div class="chips">
        <button
          v-for="section in sections"
          :key="section.id"
          class="chip"
          :class="{ active: settings.sectionIds.includes(section.id) }"
          @click="toggleSection(section.id)"
        >
          {{ section.id }}
        </button>
      </div>
      <div class="chips actions">
        <button class="chip ghost" @click="selectAll">Todas</button>
        <button class="chip ghost" @click="selectDefault">A-B-A</button>
      </div>
    </div>

    <label class="field">
      <span>Mano</span>
      <div class="chips">
        <button
          class="chip"
          :class="{ active: settings.hand === 'both' }"
          @click="game.setHand('both')"
        >
          Ambas
        </button>
        <button
          class="chip"
          :class="{ active: settings.hand === 'right' }"
          @click="game.setHand('right')"
        >
          Derecha
        </button>
        <button
          class="chip"
          :class="{ active: settings.hand === 'left' }"
          @click="game.setHand('left')"
        >
          Izquierda
        </button>
      </div>
    </label>

    <label class="field">
      <span>Velocidad</span>
      <select :value="settings.rate" @change="onRateChange">
        <option :value="0.5">50%</option>
        <option :value="0.75">75%</option>
        <option :value="1">100%</option>
      </select>
    </label>

    <div class="chips actions">
      <button class="chip ghost" @click="game.toggle()">
        {{ game.gameState === 'paused' ? 'Reanudar' : 'Pausa' }}
      </button>
      <button class="chip ghost" @click="game.stop()">Detener</button>
    </div>
  </div>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 12px;
  background: var(--panel);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

h3 {
  margin: 0;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--muted);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}

.field > span {
  color: #cbd5f5;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #171a2b;
  color: #94a3b8;
  font-size: 12px;
  cursor: pointer;
}

.chip.active {
  background: rgba(139, 124, 255, 0.18);
  border-color: rgba(139, 124, 255, 0.55);
  color: #e0e7ff;
}

.chip.ghost {
  background: transparent;
}

.chip:hover {
  border-color: rgba(255, 255, 255, 0.3);
}

select {
  padding: 6px 8px;
  border-radius: 8px;
  background: #171a2b;
  color: #e2e8f0;
  border: 1px solid rgba(255, 255, 255, 0.08);
}
</style>
