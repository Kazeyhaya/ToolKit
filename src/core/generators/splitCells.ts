import type { ColumnDelimiter, UpdateSettings } from '../settings'
import { stripMatchingQuotes } from '../text'

/** Divisão de uma linha colada em colunas. */

export type FixedDelimiter = Exclude<ColumnDelimiter, 'auto'>

const DELIMITER_CHARS: Record<Exclude<FixedDelimiter, 'space'>, string> = {
  tab: '\t',
  semicolon: ';',
  comma: ',',
}

/** Tab (Excel) tem prioridade, depois ponto e vírgula, vírgula e por fim espaço. */
export function detectDelimiter(
  lines: string[],
  { valueType, decimal }: Pick<UpdateSettings, 'valueType' | 'decimal'>,
): FixedDelimiter {
  if (lines.some((line) => line.includes('\t'))) return 'tab'
  if (lines.some((line) => line.includes(';'))) return 'semicolon'

  // A vírgula pode ser decimal ("807 19,90") ou pontuação ("807 Copo, azul").
  const commaIsDecimal = valueType === 'number' && decimal === 'comma'
  const commaSplitsFirstCell = lines.every((line) => /^\s*[^\s,]+\s*,/.test(line))
  return !commaIsDecimal && commaSplitsFirstCell ? 'comma' : 'space'
}

/** Respeita células entre aspas duplas, como em arquivos CSV. */
export function splitCells(text: string, delimiter: FixedDelimiter): string[] {
  if (delimiter === 'space') return text.trim().split(/\s+/)

  const separator = DELIMITER_CHARS[delimiter]
  const cells: string[] = []
  let cell = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[i + 1] === '"') cell += text[++i]
      else quoted = false
    } else if (char === '"' && !cell.trim()) {
      cell = ''
      quoted = true
    } else if (char === separator) {
      cells.push(cell)
      cell = ''
    } else {
      cell += char
    }
  }
  cells.push(cell)

  // Aspas abertas e nunca fechadas eram parte do texto: divide sem interpretá-las.
  const result = quoted ? text.split(separator) : cells
  return result.map((item) => stripMatchingQuotes(item.trim()))
}
