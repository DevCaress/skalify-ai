/**
 * Registro de ejercicios de técnica.
 *
 * Los charts se generan con `pnpm exercise:build` (scripts/build-exercises.ts)
 * y se versionan en src/exercises/data. Para añadir un ejercicio, se describe
 * en ese script, se regenera el chart y se agrega su entrada aquí.
 */

import type { SongChart } from '@/engine/chart'
import cincoDedosData from './data/cinco-dedos-do.json'

export interface ExerciseEntry {
  id: string
  title: string
  /** Qué se practica: «Posición de la mano», «Escalas», «Arpegios»… */
  focus: string
  description?: string
  subtitle?: string
  chart: SongChart
  defaultSections: string[]
}

export const exercises: ExerciseEntry[] = [
  {
    id: 'cinco-dedos-do',
    title: 'Los cinco dedos en Do',
    focus: 'Posición de la mano',
    description:
      'Do-Re-Mi-Fa-Sol con los dedos 1-2-3-4-5, subiendo y bajando. Primero la mano derecha y después la izquierda.',
    subtitle: 'Do-Re-Mi-Fa-Sol con los dedos 1-2-3-4-5',
    chart: cincoDedosData as unknown as SongChart,
    defaultSections: ['MD', 'MI'],
  },
]

export function getExercise(id: string): ExerciseEntry | undefined {
  return exercises.find((exercise) => exercise.id === id)
}
