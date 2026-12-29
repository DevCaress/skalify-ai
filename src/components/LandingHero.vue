<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { noteName } from '@/engine/notes'
import { computeKeyLayout } from '@/render/key-layout'
import { theme } from '@/render/theme'

/**
 * Maqueta animada del juego para el hero de la landing.
 *
 * No toca el motor real: es un guion fijo y determinista (notas, pulsaciones y
 * un tramo en el que el reloj se congela) que ilustra la mecánica —acierto en
 * verde y avanza, fallo en rojo y espera— sin poder afectar al juego.
 */

type Hand = 'right' | 'left'
type NoteState = 'pending' | 'hit' | 'miss'
type Tone = 'accent' | 'hit' | 'miss'

interface ScriptNote {
  pitch: number
  hand: Hand
}

interface Press {
  /** Instante del bucle, en segundos. */
  t: number
  pitch: number
  kind: 'hit' | 'miss'
}

/** Rango del teclado de la maqueta: de La2 a Sol5. */
const LOW_MIDI = 45
const HIGH_MIDI = 79

const LANE_HEIGHT = 220
const KEYBOARD_HEIGHT = 84
/** Píxeles por segundo de canción: en un carril de 220 px se ven ~2 s por adelantado. */
const PX_PER_SECOND = 110
/** Segundos de canción entre notas del guion. */
const STEP = 0.4
/** Duración dibujada de cada nota. */
const NOTE_SECONDS = 0.3
/** Tiempo de canción que pasa antes de la primera nota: las notas entran por arriba. */
const PREROLL = 2.6
/** Segundos que el juego espera tras el fallo. */
const WAIT = 1.3
/** Cola antes de reiniciar el bucle. */
const TAIL = 1.2
/** Cuánto se ve pulsada una tecla. */
const PRESS_SECONDS = 0.22

/** Nota del guion en la que se falla. */
const MISS_INDEX = 8

/** Apertura de Für Elise; la mano izquierda entra después del fallo. */
const SCRIPT: ScriptNote[] = [
  { pitch: 76, hand: 'right' }, // Mi5
  { pitch: 75, hand: 'right' }, // Re#5
  { pitch: 76, hand: 'right' }, // Mi5
  { pitch: 75, hand: 'right' }, // Re#5
  { pitch: 76, hand: 'right' }, // Mi5
  { pitch: 71, hand: 'right' }, // Si4
  { pitch: 74, hand: 'right' }, // Re5
  { pitch: 72, hand: 'right' }, // Do5
  { pitch: 69, hand: 'right' }, // La4 — aquí se falla
  { pitch: 45, hand: 'left' }, // La2
  { pitch: 52, hand: 'left' }, // Mi3
  { pitch: 57, hand: 'left' }, // La3
  { pitch: 60, hand: 'right' }, // Do4
  { pitch: 64, hand: 'right' }, // Mi4
  { pitch: 69, hand: 'right' }, // La4
  { pitch: 71, hand: 'right' }, // Si4
  { pitch: 72, hand: 'right' }, // Do5
  { pitch: 76, hand: 'right' }, // Mi5
]

/** Adelanto de cada pulsación sobre la línea de golpeo: la nota se ve entera al acertar. */
const LEADS = [0.03, 0.05, 0.02, 0.06, 0.03, 0.04, 0.02, 0.05, 0.03, 0.04, 0.02, 0.05, 0.03, 0.06, 0.02, 0.04, 0.03, 0.05]

const FREEZE_SONG = MISS_INDEX * STEP
const FREEZE_REAL = PREROLL + FREEZE_SONG
const CORRECT_AT = FREEZE_REAL + WAIT
const LOOP = PREROLL + (SCRIPT.length - 1) * STEP + WAIT + TAIL

/** Teclas equivocadas: Fa#4 y Do#5, que no aparecen en el guion. */
const WRONG_PRESSES: Press[] = [
  { t: FREEZE_REAL + 0.35, pitch: 66, kind: 'miss' },
  { t: FREEZE_REAL + 0.85, pitch: 73, kind: 'miss' },
]

/** Instante en el que se acierta cada nota del guion. */
function hitTime(index: number): number {
  if (index === MISS_INDEX) return CORRECT_AT
  const lead = LEADS[index % LEADS.length]!
  if (index < MISS_INDEX) return PREROLL + index * STEP - lead
  return CORRECT_AT + (index * STEP - FREEZE_SONG) - lead
}

const PRESSES: Press[] = [
  ...SCRIPT.map((note, index) => ({ t: hitTime(index), pitch: note.pitch, kind: 'hit' as const })),
  ...WRONG_PRESSES,
].sort((a, b) => a.t - b.t)

/** Reloj de la canción: se congela en la nota fallada hasta que se toca la correcta. */
function songTimeAt(real: number): number {
  if (real <= FREEZE_REAL) return real - PREROLL
  if (real <= CORRECT_AT) return FREEZE_SONG
  return real - PREROLL - WAIT
}

/** Fotograma fijo para «prefers-reduced-motion»: el juego esperando la nota correcta. */
const STATIC_FRAME = FREEZE_REAL + 0.6

const LABEL =
  'Simulación del juego: las notas caen hacia el teclado. Las acertadas se pintan de verde y la pieza avanza; una nota fallada se pinta de rojo y el juego se queda esperando.'

const rootRef = ref<HTMLElement | null>(null)
const stageRef = ref<HTMLElement | null>(null)
const width = ref(480)
const now = ref(0)
const inView = ref(true)
const reducedMotion = ref(false)

const palette: Record<string, string> = {
  '--lane': theme.laneBackground,
  '--grid': theme.gridLine,
  '--right': theme.rightHand,
  '--left': theme.leftHand,
  '--hit': theme.hit,
  '--hit-glow': theme.hitGlow,
  '--miss': theme.miss,
  '--miss-glow': theme.missGlow,
  '--ring': theme.expectedRing,
  '--white-key': theme.whiteKey,
  '--black-key': theme.blackKey,
  '--hit-line': theme.hitLine,
}

const layout = computed(() => computeKeyLayout(LOW_MIDI, HIGH_MIDI, width.value))
const noteHeight = NOTE_SECONDS * PX_PER_SECOND
const song = computed(() => songTimeAt(now.value))

const hits = computed(() => SCRIPT.reduce((total, _, index) => total + (now.value >= hitTime(index) ? 1 : 0), 0))
const misses = computed(() => WRONG_PRESSES.reduce((total, press) => total + (now.value >= press.t ? 1 : 0), 0))
const lastMissAt = computed(() => {
  let last = -1
  for (const press of WRONG_PRESSES) if (now.value >= press.t) last = press.t
  return last
})
/** Aciertos encadenados desde el último fallo. */
const streak = computed(() => {
  let total = 0
  for (let index = 0; index < SCRIPT.length; index++) {
    const at = hitTime(index)
    if (now.value >= at && at > lastMissAt.value) total++
  }
  return total
})
const accuracy = computed(() => {
  const attempts = hits.value + misses.value
  return attempts ? Math.round((hits.value / attempts) * 100) : 100
})
const expectedIndex = computed(() => SCRIPT.findIndex((_, index) => now.value < hitTime(index)))
const expectedName = computed(() => (expectedIndex.value >= 0 ? noteName(SCRIPT[expectedIndex.value]!.pitch) : '—'))

const caption = computed<{ text: string; tone: Tone }>(() => {
  const t = now.value
  if (t < PREROLL + STEP * 2) return { text: 'Las notas caen hacia la línea de golpeo', tone: 'accent' }
  if (t >= FREEZE_REAL && t < CORRECT_AT) return { text: 'Falla: rojo, y el juego te espera', tone: 'miss' }
  if (t >= CORRECT_AT && t < CORRECT_AT + 1.5) return { text: 'Toca la correcta y la música sigue', tone: 'hit' }
  return { text: 'Acierta: verde, y el juego avanza', tone: 'hit' }
})

/** Destello rojo al fallar. */
const flash = computed(() => {
  let value = 0
  for (const press of WRONG_PRESSES) {
    if (now.value >= press.t) value = Math.max(value, 1 - (now.value - press.t) / 0.6)
  }
  return Math.max(0, value)
})

const notes = computed(() =>
  SCRIPT.map((note, index) => {
    const key = layout.value.byPitch.get(note.pitch)
    const y = LANE_HEIGHT - (index * STEP - song.value) * PX_PER_SECOND - noteHeight
    let state: NoteState = 'pending'
    if (now.value >= hitTime(index)) state = 'hit'
    else if (index === MISS_INDEX && now.value >= WRONG_PRESSES[0]!.t) state = 'miss'
    return {
      id: index,
      hand: note.hand,
      state,
      expected: index === expectedIndex.value,
      x: key ? key.x + 1 : 0,
      width: key ? Math.max(2, key.width - 2) : 0,
      y,
      visible: y > -noteHeight && y < LANE_HEIGHT,
    }
  }),
)

const keys = computed(() =>
  layout.value.keys.map((key) => {
    const press = PRESSES.find(
      (item) => item.pitch === key.pitch && now.value >= item.t && now.value < item.t + PRESS_SECONDS,
    )
    return {
      pitch: key.pitch,
      black: key.black,
      x: key.x,
      width: key.width,
      label: !key.black && key.width > 20 ? noteName(key.pitch) : '',
      expected: expectedIndex.value >= 0 && SCRIPT[expectedIndex.value]!.pitch === key.pitch,
      pressed: press ? press.kind : null,
    }
  }),
)

const gridLines = computed(() => layout.value.keys.filter((key) => !key.black).map((key) => key.x))

// --- Bucle de animación ------------------------------------------------------

let raf = 0
let lastTs = 0
let resize: ResizeObserver | null = null
let intersection: IntersectionObserver | null = null
let motionQuery: MediaQueryList | null = null

function frame(ts: number): void {
  raf = requestAnimationFrame(frame)
  const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0
  lastTs = ts
  now.value = (now.value + dt) % LOOP
}

/** Solo se anima si está en pantalla, con la pestaña visible y sin «reducir movimiento». */
function sync(): void {
  const running = inView.value && !reducedMotion.value && !document.hidden
  if (running && !raf) {
    lastTs = 0
    raf = requestAnimationFrame(frame)
  } else if (!running && raf) {
    cancelAnimationFrame(raf)
    raf = 0
  }
}

function measure(): void {
  width.value = stageRef.value?.clientWidth || 480
}

function onMotionChange(event: MediaQueryListEvent): void {
  reducedMotion.value = event.matches
  if (reducedMotion.value) now.value = STATIC_FRAME
  sync()
}

function onVisibilityChange(): void {
  sync()
}

onMounted(() => {
  measure()
  resize = new ResizeObserver(measure)
  if (stageRef.value) resize.observe(stageRef.value)

  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion.value = motionQuery.matches
  if (reducedMotion.value) now.value = STATIC_FRAME
  motionQuery.addEventListener('change', onMotionChange)

  intersection = new IntersectionObserver(
    (entries) => {
      inView.value = entries.some((entry) => entry.isIntersecting)
      sync()
    },
    { threshold: 0.1 },
  )
  if (rootRef.value) intersection.observe(rootRef.value)

  document.addEventListener('visibilitychange', onVisibilityChange)
  sync()
})

onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
  resize?.disconnect()
  intersection?.disconnect()
  motionQuery?.removeEventListener('change', onMotionChange)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <div ref="rootRef" class="hero-roll" role="img" :aria-label="LABEL" :style="palette">
    <div class="caption" :class="caption.tone" aria-hidden="true">
      <i></i>
      <span>{{ caption.text }}</span>
    </div>

    <div class="hud" aria-hidden="true">
      <div class="stat">
        <span class="label">Precisión</span>
        <strong>{{ accuracy }}%</strong>
      </div>
      <div class="stat optional">
        <span class="label">Aciertos</span>
        <strong>{{ hits }}</strong>
      </div>
      <div class="stat">
        <span class="label">Fallos</span>
        <strong class="bad">{{ misses }}</strong>
      </div>
      <div class="stat">
        <span class="label">Racha</span>
        <strong>{{ streak }}</strong>
      </div>
      <div class="stat grow"></div>
      <div class="stat">
        <span class="label">Toca</span>
        <strong class="toca">{{ expectedName }}</strong>
      </div>
    </div>

    <div class="legend" aria-hidden="true">
      <span><i class="dot right"></i>mano derecha</span>
      <span><i class="dot left"></i>mano izquierda</span>
      <span><i class="dot hit"></i>acertada</span>
      <span><i class="dot miss"></i>fallada</span>
    </div>

    <div ref="stageRef" class="stage" aria-hidden="true">
      <div class="lane" :style="{ height: `${LANE_HEIGHT}px` }">
        <span v-for="x in gridLines" :key="x" class="grid" :style="{ left: `${x}px` }"></span>
        <span
          v-for="note in notes"
          :key="note.id"
          class="note"
          :class="[note.hand, note.state, { expected: note.expected, hidden: !note.visible }]"
          :style="{
            transform: `translate(${note.x}px, ${note.y}px)`,
            width: `${note.width}px`,
            height: `${noteHeight}px`,
          }"
        ></span>
        <span class="hitline"></span>
        <span class="vignette" :style="{ opacity: flash }"></span>
      </div>

      <div class="keyboard" :style="{ height: `${KEYBOARD_HEIGHT}px` }">
        <span
          v-for="key in keys"
          :key="key.pitch"
          class="key"
          :class="{
            black: key.black,
            expected: key.expected,
            pressed: key.pressed,
            hit: key.pressed === 'hit',
            miss: key.pressed === 'miss',
          }"
          :style="{ left: `${key.x}px`, width: `${key.width}px` }"
          >{{ key.label }}</span
        >
      </div>
    </div>
  </div>
</template>

<style scoped>
.hero-roll {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 16px;
  background: var(--panel);
  border: 1px solid rgba(255, 255, 255, 0.06);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45);
}

.caption {
  align-self: center;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 100%;
  height: 34px;
  padding: 0 16px 0 14px;
  border-radius: 999px;
  background: rgba(8, 10, 18, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.12);
  font-size: clamp(12px, 3.4vw, 14px);
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
}

.caption i {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--accent);
}

.caption.hit i {
  background: var(--hit);
}

.caption.miss {
  border-color: rgba(239, 68, 68, 0.7);
}

.caption.miss i {
  background: var(--miss);
}

.caption span {
  overflow: hidden;
  text-overflow: ellipsis;
}

.hud {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 9px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.stat.grow {
  flex: 1;
}

.label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--muted);
}

.stat strong {
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.stat strong.bad {
  color: #f87171;
}

.stat strong.toca {
  color: var(--ring);
}

@media (max-width: 420px) {
  .hud {
    gap: 12px;
  }

  .stat.optional {
    display: none;
  }
}

.legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  padding: 0 2px;
  font-size: 11px;
  color: var(--muted);
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 3px;
}

.dot.right {
  background: var(--right);
}

.dot.left {
  background: var(--left);
}

.dot.hit {
  background: var(--hit);
}

.dot.miss {
  background: var(--miss);
}

.stage {
  position: relative;
  overflow: hidden;
  border-radius: 12px;
  background: #0b0d16;
}

.lane {
  position: relative;
  overflow: hidden;
  background: var(--lane);
}

.grid {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--grid);
}

.note {
  position: absolute;
  left: 0;
  top: 0;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  will-change: transform;
}

.note.hidden {
  display: none;
}

.note.right {
  background: var(--right);
}

.note.left {
  background: var(--left);
}

.note.hit {
  background: var(--hit);
  border-color: transparent;
  box-shadow: 0 0 14px var(--hit-glow);
}

.note.miss {
  background: var(--miss);
  border-color: transparent;
  box-shadow: 0 0 14px var(--miss-glow);
}

.note.expected {
  box-shadow:
    0 0 0 2px var(--ring),
    0 0 18px rgba(253, 230, 138, 0.35);
}

.hitline {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--hit-line), transparent);
  opacity: 0.5;
}

.vignette {
  position: absolute;
  inset: 0;
  box-shadow: inset 0 0 80px 4px rgba(239, 68, 68, 0.6);
  pointer-events: none;
}

.keyboard {
  position: relative;
  background: #05060c;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  user-select: none;
}

.key {
  position: absolute;
  top: 0;
  height: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-bottom: 4px;
  border: 1px solid #0b0d16;
  border-radius: 0 0 4px 4px;
  background: var(--white-key);
  color: #7b829c;
  font-size: 9px;
}

.key.black {
  height: 62%;
  z-index: 2;
  background: var(--black-key);
  color: #8f97b8;
  border-radius: 0 0 3px 3px;
}

.key.expected {
  background: #fff8e1;
  box-shadow: inset 0 -5px 0 var(--ring);
}

.key.black.expected {
  background: #4a4433;
  box-shadow: inset 0 -4px 0 var(--ring);
}

/* En la app la tecla pulsada se ve gris; aquí se tiñe del resultado, como en
   el vídeo de demostración, para que la mecánica se entienda de un vistazo. */
.key.pressed.hit {
  background: #86efac;
}

.key.black.pressed.hit {
  background: #16a34a;
}

.key.pressed.miss {
  background: #fca5a5;
}

.key.black.pressed.miss {
  background: #dc2626;
}
</style>
