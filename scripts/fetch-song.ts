/**
 * Descarga el MIDI de la fuente canónica y verifica su integridad.
 *
 *   pnpm chart:fetch            # descarga y actualiza sources.json
 *
 * El MIDI queda en scripts/cache/ (no versionado). El chart JSON sí se
 * versiona, así que ni el build ni la app dependen de la red.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SOURCES } from './lib/sources.ts'

const here = dirname(fileURLToPath(import.meta.url))
const cacheDir = resolve(here, 'cache')
const sourcesPath = resolve(here, 'sources.json')

async function main(): Promise<void> {
  const id = process.argv[2] ?? 'fur-elise'
  const source = SOURCES[id]
  if (!source) throw new Error(`Fuente desconocida: ${id}`)

  await mkdir(cacheDir, { recursive: true })
  const filePath = resolve(cacheDir, `${id}.mid`)

  let bytes: Buffer
  try {
    bytes = await readFile(filePath)
    console.log(`· cache hit: ${filePath} (${bytes.length} bytes)`)
  } catch {
    console.log(`· descargando ${source.url}`)
    const res = await fetch(source.url)
    if (!res.ok) throw new Error(`Descarga fallida: HTTP ${res.status}`)
    bytes = Buffer.from(await res.arrayBuffer())
    await writeFile(filePath, bytes)
    console.log(`· guardado en ${filePath} (${bytes.length} bytes)`)
  }

  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const previous = await readSources()
  const known = previous[id]?.sha256

  if (known && known !== sha256) {
    throw new Error(
      `El hash del MIDI no coincide con el registrado.\n  esperado: ${known}\n  obtenido: ${sha256}\n` +
        `La fuente cambió o la descarga está corrupta.`,
    )
  }

  previous[id] = { ...source, sha256 }
  await writeFile(sourcesPath, `${JSON.stringify(previous, null, 2)}\n`, 'utf8')
  console.log(`· sha256: ${sha256}`)
  console.log(`· sources.json actualizado`)
}

interface StoredSource {
  sha256: string
  [key: string]: unknown
}

async function readSources(): Promise<Record<string, StoredSource>> {
  try {
    return JSON.parse(await readFile(sourcesPath, 'utf8')) as Record<string, StoredSource>
  } catch {
    return {}
  }
}

main().catch((error) => {
  console.error(`✗ ${(error as Error).message}`)
  process.exit(1)
})
