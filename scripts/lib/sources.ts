/**
 * Fuentes de las partituras: URL, sha256 esperado y licencia.
 * Verificadas contra el Mutopia Project (dominio público, edición
 * Breitkopf & Härtel 1888).
 */
export interface SongSource {
  id: string
  url: string
  sha256: string
  license: string
  attribution: string
}

export const SOURCES: Record<string, SongSource> = {
  'fur-elise': {
    id: 'fur-elise',
    url: 'https://www.mutopiaproject.org/ftp/BeethovenLv/WoO59/fur_Elise_WoO59/fur_Elise_WoO59.mid',
    sha256: '',
    license: 'public-domain',
    attribution: 'Für Elise (WoO 59) — L. van Beethoven. Mutopia Project (Mutopia-2015/08/18-931), ed. Breitkopf & Härtel 1888, dominio público.',
  },
}
