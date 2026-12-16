import { generateFormatted } from './generators/formatSql'
import { generateInList } from './generators/inList'
import { generateUpdates } from './generators/updates'
import type { Settings } from './settings'
import type { GenerationResult, Mode } from './types'

type Generator = (input: string, settings: Settings) => GenerationResult

/** Um gerador por modo. Um modo novo entra aqui e em core/modes.ts. */
const GENERATORS: Record<Mode, Generator> = {
  in: generateInList,
  update: generateUpdates,
  format: generateFormatted,
}

/** Ponto de entrada da lógica: texto colado + parâmetros = SQL e conferência. */
export function generateSql(input: string, settings: Settings): GenerationResult {
  if (!input.trim()) return { sql: '', stats: [], issues: [] }
  return GENERATORS[settings.mode](input, settings)
}
