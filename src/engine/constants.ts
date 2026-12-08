/** Constantes de ajuste del motor. Un solo sitio para tocar a mano. */

// --- Render ---------------------------------------------------------------
export const KEYBOARD_STRIP_W = 148
export const HIT_LINE_X = KEYBOARD_STRIP_W + 96
export const DEFAULT_PX_PER_SECOND = 210
export const MIN_PX_PER_SECOND = 90
export const MAX_PX_PER_SECOND = 420
export const DEFAULT_PX_PER_SEMITONE = 21
export const MIN_PX_PER_SEMITONE = 12
export const MAX_PX_PER_SEMITONE = 34

// --- Matching -------------------------------------------------------------
/** Margen para tocar la nota siguiente antes de tiempo (0 = desactivado). */
export const DEFAULT_LOOKAHEAD_MS = 0
export const MAX_LOOKAHEAD_MS = 500
/** Tolerancia de octava: 0 = coincidencia exacta de tono. */
export const DEFAULT_OCTAVE_TOLERANCE = 0
export const MAX_OCTAVE_TOLERANCE = 12
/** Duración del estado transitorio de acierto/fallo. */
export const FEEDBACK_MS = 240
/** Duración de la marca de "nota extra". */
export const EXTRA_MARK_MS = 420
/** Precisión temporal: |error| en ms. */
export const TIMING_PERFECT_MS = 50
export const TIMING_GREAT_MS = 100
export const TIMING_GOOD_MS = 200

// --- Latencia -------------------------------------------------------------
export const DEFAULT_INPUT_OFFSET_MS = 0
export const MIN_INPUT_OFFSET_MS = -200
export const MAX_INPUT_OFFSET_MS = 200
export const FALLBACK_OUTPUT_LATENCY_SEC = 0.02

// --- Calibración ----------------------------------------------------------
export const CALIBRATION_BPM = 100
export const CALIBRATION_TAPS_REQUIRED = 12
export const CALIBRATION_TAP_WINDOW_MS = 250
export const CALIBRATION_MAX_STDDEV_MS = 60

// --- Puntuación -----------------------------------------------------------
export const STARS_2_ACCURACY = 0.6
export const STARS_3_ACCURACY = 0.85

// --- Audio ----------------------------------------------------------------
export const PIANO_ATTACK = 0.004
export const PIANO_DECAY = 0.9
export const PIANO_SUSTAIN = 0.18
export const PIANO_RELEASE = 0.35
export const PIANO_FILTER_HZ = 3200
export const COUNT_IN_BEATS = 4
export const COUNT_IN_SECONDS = 3
