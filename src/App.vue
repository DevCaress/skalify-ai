<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useGameStore } from '@/stores/game'
import { useSettingsStore } from '@/stores/settings'
import GameCanvas from '@/components/GameCanvas.vue'
import Hud from '@/components/Hud.vue'
import LandingView from '@/components/LandingView.vue'
import LibraryView from '@/components/LibraryView.vue'
import OnScreenKeyboard from '@/components/OnScreenKeyboard.vue'
import MidiSettings from '@/components/MidiSettings.vue'
import SongSelector from '@/components/SongSelector.vue'
import CalibrationPanel from '@/components/CalibrationPanel.vue'
import { MAX_LOOKAHEAD_MS, MAX_OCTAVE_TOLERANCE } from '@/engine/constants'

const game = useGameStore()
const settings = useSettingsStore()

/** Vista activa: la landing, la biblioteca (elegir categoría y pieza) o el juego. */
type View = 'landing' | 'library' | 'game'
const view = ref<View>('landing')

/** Hash de cada vista, para poder enlazarlas y para que funcione el botón atrás. */
const HASHES: Record<Exclude<View, 'landing'>, string> = {
  library: 'biblioteca',
  game: 'juego',
}

/**
 * El motor (MIDI, audio y chart) se inicializa la primera vez que se entra en la
 * biblioteca o en el juego. En la landing no tiene sentido pedir permiso MIDI
 * ni intentar conectar el puente local antes de que el usuario pulse nada.
 */
let initialized = false
function ensureInit(): void {
  if (initialized || view.value === 'landing') return
  initialized = true
  game.init()
}

function viewFromUrl(): View {
  const hash = window.location.hash.replace(/^#\/?/, '')
  if (hash === HASHES.library) return 'library'
  if (hash === HASHES.game) return 'game'
  return 'landing'
}

function syncFromUrl(): void {
  const next = viewFromUrl()
  // Si se sale del juego con el botón atrás, la partida no debe seguir sonando.
  if (view.value === 'game' && next !== 'game') game.stop()
  view.value = next
  ensureInit()
}

function go(next: View): void {
  if (next !== view.value) {
    const { pathname, search } = window.location
    const url = next === 'landing' ? `${pathname}${search}` : `${pathname}${search}#${HASHES[next]}`
    window.history.pushState(null, '', url)
    view.value = next
    window.scrollTo(0, 0)
  }
  ensureInit()
}

onMounted(() => {
  syncFromUrl()
  window.addEventListener('popstate', syncFromUrl)
  window.addEventListener('hashchange', syncFromUrl)
})

onBeforeUnmount(() => {
  window.removeEventListener('popstate', syncFromUrl)
  window.removeEventListener('hashchange', syncFromUrl)
})

function openSong(id: string): void {
  game.stop()
  game.loadSong(id)
  go('game')
}

function showLibrary(): void {
  game.stop()
  go('library')
}

function showLanding(): void {
  game.stop()
  go('landing')
}
</script>

<template>
  <div class="app">
    <header v-if="view !== 'landing'">
      <div class="brand">
        <button class="logo" type="button" aria-label="Ir al inicio de piano-cs" @click="showLanding">♪</button>
        <div>
          <h1><button type="button" class="home" @click="showLanding">piano-cs</button></h1>
          <p>Aprende a tocar con tu piano MIDI</p>
        </div>
      </div>
      <div class="actions">
        <button v-if="view === 'library'" class="ghost" @click="showLanding">Inicio</button>
        <template v-else>
          <button class="ghost" @click="showLibrary">Biblioteca</button>
          <button class="primary start" @click="game.start()">
            {{ game.gameState === 'waiting' || game.gameState === 'hit' ? 'Reiniciar' : 'Empezar' }}
          </button>
        </template>
      </div>
    </header>

    <LandingView v-if="view === 'landing'" @enter="showLibrary" />
    <LibraryView v-else-if="view === 'library'" @open="openSong" />

    <main v-else>
      <section class="stage">
        <Hud />
        <p class="legend">
          <span class="dot right"></span> mano derecha
          <span class="dot left"></span> mano izquierda
          <span class="dot hit"></span> acertada
          <span class="dot miss"></span> fallada
        </p>
        <div class="canvas-wrap">
          <GameCanvas />
        </div>
        <OnScreenKeyboard />
      </section>

      <aside>
        <SongSelector />
        <MidiSettings />
        <CalibrationPanel />

        <div class="panel">
          <h3>Juego</h3>

          <label class="field">
            <span>
              Adelanto de la nota siguiente
              <em>{{ settings.lookaheadMs }} ms</em>
            </span>
            <input
              type="range"
              min="0"
              :max="MAX_LOOKAHEAD_MS"
              step="50"
              :value="settings.lookaheadMs"
              @input="
                settings.lookaheadMs = Number(($event.target as HTMLInputElement).value);
                game.applyFilter()
              "
            />
          </label>

          <label class="field">
            <span>
              Tolerancia de octava
              <em>{{ settings.octaveTolerance }} semitonos</em>
            </span>
            <input
              type="range"
              min="0"
              :max="MAX_OCTAVE_TOLERANCE"
              step="1"
              :value="settings.octaveTolerance"
              @input="
                settings.octaveTolerance = Number(($event.target as HTMLInputElement).value);
                game.applyFilter()
              "
            />
          </label>

          <label class="check">
            <input v-model="settings.metronome" type="checkbox" />
            <span>Metrónomo</span>
          </label>

          <label class="check">
            <input v-model="settings.showReference" type="checkbox" />
            <span>Audio de referencia</span>
          </label>

          <label class="check">
            <input
              type="checkbox"
              :checked="settings.strictExtras"
              @change="
                settings.strictExtras = ($event.target as HTMLInputElement).checked;
                game.applyFilter()
              "
            />
            <span>Penalizar notas extra</span>
          </label>

          <label class="field">
            <span>
              Avanza tras
              <em>{{ settings.autoAdvanceAfterMs === null ? 'nunca' : `${settings.autoAdvanceAfterMs / 1000} s` }}</em>
            </span>
            <input
              type="range"
              min="0"
              max="6"
              step="1"
              :value="settings.autoAdvanceAfterMs === null ? 6 : settings.autoAdvanceAfterMs / 1000"
              @input="
                const seconds = Number(($event.target as HTMLInputElement).value);
                settings.autoAdvanceAfterMs = seconds >= 6 ? null : seconds * 1000;
                game.applyFilter()
              "
            />
          </label>
          <p class="hint">
            Por defecto el juego <strong>espera indefinidamente</strong> a que toques la nota
            correcta. Una nota incorrecta se pone en rojo y no desbloquea el avance.
          </p>
        </div>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.app {
  max-width: 1240px;
  margin: 0 auto;
  padding: 20px 20px 40px;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* La marca vuelve a la landing: el logo y el nombre son botones, pero se ven
   igual que antes. La especificidad baja de `:where` deja ganar a `.logo`. */
:where(.brand) button {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-align: left;
  cursor: pointer;
}

:where(.brand) button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

.logo {
  display: grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(135deg, #8b7cff, #2dd4bf);
  color: #0b0d16;
  font-size: 20px;
  font-weight: 700;
}

h1 {
  margin: 0;
  font-size: 19px;
  letter-spacing: -0.01em;
}

.brand p {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 16px;
  align-items: start;
}

@media (max-width: 900px) {
  main {
    grid-template-columns: minmax(0, 1fr);
  }
}

.stage {
  display: flex;
  flex-direction: column;
  gap: 12px;
  position: relative;
  height: min(78vh, 760px);
}

.canvas-wrap {
  flex: 1;
  min-height: 280px;
}

aside {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  background: var(--panel);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.panel h3 {
  margin: 0;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--muted);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 13px;
}

.field span {
  display: flex;
  justify-content: space-between;
  color: #cbd5f5;
}

.field em {
  font-style: normal;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

input[type='range'] {
  width: 100%;
  accent-color: #8b7cff;
}

.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #cbd5f5;
}

.hint {
  margin: 0;
  font-size: 11px;
  color: var(--muted);
  line-height: 1.5;
}

.hint strong {
  color: #cbd5f5;
}

.legend {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 11px;
  color: var(--muted);
}

.dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 3px;
  margin-left: 10px;
}

.dot:first-child {
  margin-left: 0;
}

.dot.right {
  background: #8b7cff;
}

.dot.left {
  background: #2dd4bf;
}

.dot.hit {
  background: #22c55e;
}

.dot.miss {
  background: #ef4444;
}


.actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

button.ghost {
  padding: 9px 16px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: #cbd5f5;
  font-size: 14px;
  cursor: pointer;
}

button.ghost:hover {
  border-color: rgba(255, 255, 255, 0.3);
}
</style>
