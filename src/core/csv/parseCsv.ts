import { splitLines } from '../text'
import { SEPARATORS, type Separator } from '../table'

/** Leitura de CSV. Aceita células entre aspas com o separador, aspas e quebras de linha dentro. */

export interface CsvRow {
  cells: string[]
  /** Linha do texto em que começa. */
  line: number
}

export interface ParsedCsv {
  rows: CsvRow[]
  /** Linha em que abre uma aspa que nunca fecha. */
  openQuote?: number
  /** Linhas com texto depois da aspa que fecha, como "abc"def. */
  looseQuotes: number[]
}

/** Cada linha com algo escrito vira uma lista de células. Espera quebras de linha "\n". */
export function parseCsv(text: string, separator: string): ParsedCsv {
  const rows: CsvRow[] = []
  const looseQuotes = new Set<number>()
  let cells: string[] = []
  let cell = ''
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start'
  let line = 1
  let rowLine = 1
  let quoteLine = 1

  const endCell = () => {
    cells.push(cell)
    cell = ''
    state = 'start'
  }
  const endRow = () => {
    endCell()
    if (cells.length > 1 || cells[0].trim()) rows.push({ cells, line: rowLine })
    cells = []
  }

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (state === 'quoted') {
      if (char === '\n') line++
      if (char !== '"') cell += char
      else if (text[i + 1] === '"') cell += text[++i]
      else state = 'closed'
    } else if (char === separator) endCell()
    else if (char === '\n') {
      endRow()
      rowLine = ++line
    } else if (char === '"' && state === 'start' && !cell.trim()) {
      cell = ''
      state = 'quoted'
      quoteLine = line
    } else if (state === 'closed') {
      if (char === ' ') continue
      looseQuotes.add(line)
      cell += char
      state = 'plain'
    } else {
      cell += char
      if (char !== ' ') state = 'plain'
    }
  }
  const isOpen = state === 'quoted'
  endRow()
  return { rows, looseQuotes: [...looseQuotes], ...(isOpen && { openQuote: quoteLine }) }
}

/** Na dúvida, vale a ordem: a vírgula por último, porque também aparece em decimais. */
const PRIORITY: Separator[] = ['tab', 'semicolon', 'pipe', 'comma']
const SAMPLE_LINES = 30

/** O separador que divide mais linhas na mesma quantidade de colunas. null = uma coluna só. */
export function detectSeparator(text: string): Separator | null {
  const start = splitLines(text.slice(0, 200_000)).slice(0, SAMPLE_LINES).join('\n')
  let best: { separator: Separator; score: number } | null = null
  for (const separator of PRIORITY) {
    const counts = parseCsv(start, SEPARATORS[separator].char).rows.map(({ cells }) => cells.length)
    const groups = [...Map.groupBy(counts.filter((count) => count > 1), (count) => count).values()]
    const score = Math.max(0, ...groups.map((group) => group.length))
    if (score > (best?.score ?? 0)) best = { separator, score }
  }
  return best?.separator ?? null
}
