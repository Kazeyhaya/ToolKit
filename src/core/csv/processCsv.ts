import { formatJson } from '../json/formatJson'
import type { JsonEntry, JsonNode } from '../json/parseJson'
import { SEPARATORS, writeCsv, writeForExcel, type Separator } from '../table'
import { cleanInvisible, extractScientific, plural, sample } from '../text'
import type { InputSummary, Issue } from '../types'
import { detectSeparator, parseCsv, type CsvRow } from './parseCsv'

/** Ponto de entrada de "Formatar CSV": confere as colunas e troca o formato. */

export type CsvOutput = 'csv' | 'excel' | 'json'

export interface CsvOptions {
  from: Separator | 'auto'
  output: CsvOutput
  to: Separator
  hasHeader: boolean
  trim: boolean
  quoteAll: boolean
  /** No JSON, escreve sem aspas as colunas que só têm números. */
  numbers: boolean
}

export const DEFAULT_CSV_OPTIONS: CsvOptions = {
  from: 'auto',
  output: 'csv',
  to: 'semicolon',
  hasHeader: true,
  trim: true,
  quoteAll: false,
  numbers: false,
}

export interface CsvResult {
  text: string
  stats: string[]
  issues: Issue[]
  summary: InputSummary | undefined
}

export function processCsv(input: string, options: CsvOptions): CsvResult {
  if (!input.trim()) return { text: '', stats: [], issues: [], summary: undefined }

  const { text, lines: invisibleLines } = cleanInvisible(input)
  const fail = (message: string, line: number): CsvResult => ({
    text: '',
    stats: [],
    issues: [{ level: 'error', message, lines: [line] }],
    summary: summarize(0, [line]),
  })
  if (/^\s*(?:\{|\[\s*[{["\]])/.test(text)) {
    return fail('Isto é um JSON. Abra em Formatar JSON e escolha CSV em O que gerar', 1)
  }

  // "sep=;" na primeira linha é um recado para o Excel, não um dado.
  const [declaration, declared] = /^sep=(.)[ ]*(?:\n|$)/i.exec(text) ?? []
  const known = (Object.keys(SEPARATORS) as Separator[]).find((key) => SEPARATORS[key].char === declared)
  // A linha continua contando, para os números baterem com o texto colado.
  const content = declaration ? text.slice(declaration.trimEnd().length) : text
  const separator = options.from === 'auto' ? (known ?? detectSeparator(content)) : options.from

  const parsed = parseCsv(content, SEPARATORS[separator ?? 'semicolon'].char)
  if (parsed.openQuote !== undefined) {
    return fail('Há aspas que abrem e não fecham. Se fazem parte do texto, escreva duas: ""', parsed.openQuote)
  }
  // O Excel costuma gravar linhas só com separadores no fim do arquivo.
  const isBlank = ({ cells }: CsvRow) => !cells.some((cell) => cell.trim())
  const blankLines = parsed.rows.filter(isBlank).map(({ line }) => line)
  const filled = parsed.rows.filter((row) => !isBlank(row))
  const rows = options.trim
    ? filled.map((row) => ({ ...row, cells: row.cells.map((cell) => cell.trim()) }))
    : filled
  if (!rows.length) return fail('Só achei separadores: não há dados para gerar', 1)

  const size = expectedSize(rows, options.hasHeader)
  const cut = rows.map((row) => ({ ...row, cells: dropEmptyEnd(row.cells, size) }))
  const missing = cut.filter(({ cells }) => cells.length < size)
  const extra = cut.filter(({ cells }) => cells.length > size)
  const width = Math.max(size, ...extra.map(({ cells }) => cells.length))
  const grid = cut.map(({ cells }) => [...cells, ...Array<string>(width - cells.length).fill('')])

  const head = options.hasHeader ? grid[0] : []
  const data = options.hasHeader ? grid.slice(1) : grid
  const names = nameColumns(head, width)
  const issues = [
    ...describeSeparator(separator, options),
    ...describeColumns(missing, extra, size, separator),
    ...describeNames(head, options),
    ...describeCells(cut, parsed.looseQuotes, invisibleLines),
  ]

  if (blankLines.length) {
    const count = plural(blankLines.length, 'linha vazia', 'linhas vazias')
    issues.push({ level: 'info', message: `Tirei ${count}, só com separadores`, lines: blankLines })
  }

  const output = write(head, names, data, options)
  const problems = [...missing, ...extra].map(({ line }) => line).toSorted((a, b) => a - b)
  return {
    text: output.text,
    stats: [plural(data.length, 'linha', 'linhas'), plural(width, 'coluna', 'colunas')],
    issues: [...issues, ...output.issues],
    summary: summarize(data.length, problems),
  }
}

const summarize = (items: number, invalidLines: number[]): InputSummary => ({
  items,
  noun: ['linha de dados', 'linhas de dados'],
  duplicates: null,
  invalid: invalidLines.length,
  invalidNoun: ['erro', 'erros'],
  invalidLines,
})

/* ---------- Colunas ---------- */

/** O cabeçalho manda. Sem ele, vale a quantidade de colunas mais comum. */
function expectedSize(rows: CsvRow[], hasHeader: boolean): number {
  const groups = [...Map.groupBy(rows, ({ cells }) => cells.length)]
  let size = hasHeader ? rows[0].cells.length : groups.toSorted(([, a], [, b]) => b.length - a.length)[0][0]
  // Colunas do fim em branco em todas as linhas vêm de separadores a mais.
  while (size > 1 && rows.every(({ cells }) => !cells[size - 1]?.trim())) size--
  return size
}

/** Um separador a mais no fim da linha não é uma coluna. */
function dropEmptyEnd(cells: string[], size: number): string[] {
  let end = cells.length
  while (end > size && !cells[end - 1].trim()) end--
  return cells.slice(0, end)
}

/** Nomes únicos: no JSON, dois campos iguais viram um só. */
function nameColumns(head: string[], width: number): string[] {
  const used = new Set<string>()
  return Array.from({ length: width }, (_, index) => {
    const base = head[index]?.trim() || `coluna ${index + 1}`
    let name = base
    for (let copy = 2; used.has(name); copy++) name = `${base} ${copy}`
    used.add(name)
    return name
  })
}

/* ---------- Avisos ---------- */

function describeSeparator(separator: Separator | null, { from }: CsvOptions): Issue[] {
  if (from !== 'auto') return []
  if (separator) return [{ level: 'success', message: `Separador encontrado: ${SEPARATORS[separator].name}.` }]
  return [{ level: 'warning', message: 'Não achei um separador: li tudo como uma coluna só.' }]
}

function describeColumns(missing: CsvRow[], extra: CsvRow[], size: number, separator: Separator | null): Issue[] {
  const issues: Issue[] = []
  const expected = plural(size, 'coluna', 'colunas')
  const linesOf = (rows: CsvRow[]) => rows.map(({ line }) => line)
  if (missing.length) {
    const count = plural(missing.length, 'linha tem', 'linhas têm')
    issues.push({
      level: 'error',
      message: `${count} colunas faltando: o esperado é ${expected}. Deixei em branco no fim`,
      lines: linesOf(missing),
    })
  }
  if (extra.length) {
    const count = plural(extra.length, 'linha tem', 'linhas têm')
    const name = separator ? SEPARATORS[separator].name : 'separador'
    issues.push({
      level: 'error',
      message: `${count} colunas sobrando: o esperado é ${expected}. Se um texto tem ${name}, ele precisa ficar entre aspas`,
      lines: linesOf(extra),
    })
  }
  return issues
}

function describeNames(head: string[], { hasHeader, output }: CsvOptions): Issue[] {
  if (!hasHeader) return []
  const repeated = [...new Set(head.filter((name, index) => name && head.indexOf(name) !== index))]
  if (!repeated.length) return []
  const ending = output === 'json' ? ' No JSON, numerei os repetidos.' : ''
  return [{ level: 'warning', message: `Nome de coluna repetido: ${sample(repeated)}.${ending}` }]
}

function describeCells(rows: CsvRow[], looseQuotes: number[], invisibleLines: number[]): Issue[] {
  const issues: Issue[] = []
  const shortened = rows.filter(({ cells }) => cells.some((cell) => extractScientific(cell).found.length))
  if (shortened.length) {
    issues.push({
      level: 'warning',
      message: 'O Excel abreviou números, como 7,89E+12, e os dígitos se perderam. Gere o arquivo de novo com a coluna em Texto',
      lines: shortened.map(({ line }) => line),
    })
  }
  if (looseQuotes.length) {
    issues.push({ level: 'warning', message: 'Há texto depois das aspas que fecham. Confira a célula', lines: looseQuotes })
  }
  if (invisibleLines.length) {
    issues.push({ level: 'info', message: 'Tirei espaços invisíveis', lines: invisibleLines })
  }
  return issues
}

/* ---------- Saída ---------- */

function write(
  head: string[],
  names: string[],
  data: string[][],
  { output, to, quoteAll, numbers, hasHeader }: CsvOptions,
): { text: string; issues: Issue[] } {
  if (output === 'json') {
    return { text: toJson(names, data, numbers), issues: [] }
  }
  if (output === 'csv') {
    return { text: writeCsv(hasHeader ? [head, ...data] : data, SEPARATORS[to].char, quoteAll), issues: [] }
  }
  const result = writeForExcel({ header: names, rows: data })
  // Sem cabeçalho, os nomes servem só para os avisos.
  return hasHeader ? result : { ...result, text: result.text.slice(result.text.indexOf('\n') + 1) }
}

/** Números sem zeros à esquerda: 1.234,50 e 1234.50. */
const COMMA_DECIMAL = /^-?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:\.\d{3})+)(?:,\d+)?$/
const DOT_DECIMAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/

/**
 * Como ler os números de uma coluna, ou null para deixá-la como texto. A coluna inteira
 * decide: um código como 00389 mantém todos os outros como texto.
 */
function numberReader(cells: string[]): ((text: string) => string) | null {
  const filled = cells.filter(Boolean)
  if (!filled.length || filled.some((cell) => cell.replace(/\D/g, '').length > 15)) return null
  const isComma = filled.every((cell) => COMMA_DECIMAL.test(cell))
  const isDot = filled.every((cell) => DOT_DECIMAL.test(cell))
  // "1.234" sozinho pode ser mil ou um e pouco: na dúvida, não converte.
  if (isComma && isDot && filled.some((cell) => cell.includes('.'))) return null
  if (isDot) return (text) => text
  return isComma ? (text) => text.replaceAll('.', '').replace(',', '.') : null
}

function toJson(names: string[], data: string[][], withNumbers: boolean): string {
  const readers = names.map((_, column) => (withNumbers ? numberReader(data.map((row) => row[column])) : null))
  const toNode = (cell: string, column: number): JsonNode => {
    const read = readers[column]
    if (!read) return { kind: 'string', raw: JSON.stringify(cell) }
    return cell ? { kind: 'number', raw: read(cell) } : { kind: 'literal', raw: 'null' }
  }
  const items = data.map(
    (row): JsonNode => ({
      kind: 'object',
      entries: names.map(
        (name, column): JsonEntry => ({ name, raw: JSON.stringify(name), start: 0, value: toNode(row[column], column) }),
      ),
    }),
  )
  return formatJson({ kind: 'array', items }, { indent: '  ', joinShort: false, sortNames: false, readable: false })
}
