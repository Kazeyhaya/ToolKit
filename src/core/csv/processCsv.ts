import type { Grid } from '../grid'
import { formatJson } from '../json/formatJson'
import type { JsonEntry, JsonNode } from '../json/parseJson'
import { SEPARATORS, writeCsv, writeForExcel, type Separator } from '../table'
import { cleanInvisible, extractScientific, plural, sample } from '../text'
import type { InputSummary, Issue } from '../types'
import { MAX_CELL_LENGTH, type Sheet } from '../xlsx/workbook'
import { detectColumns, numberReader, type ColumnType, type NumberStyle } from './columnTypes'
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
  /** Na planilha, como reconhecer números e datas. */
  numberStyle: NumberStyle
}

export const DEFAULT_CSV_OPTIONS: CsvOptions = {
  from: 'auto',
  output: 'csv',
  to: 'semicolon',
  hasHeader: true,
  trim: true,
  quoteAll: false,
  numbers: false,
  numberStyle: 'auto',
}

export interface CsvResult {
  text: string
  stats: string[]
  issues: Issue[]
  summary: InputSummary | undefined
  /** Como a planilha vai ficar. Só quando a saída é para o Excel. */
  grid?: Grid
}

/** O CSV já separado em colunas, todas as linhas com a mesma quantidade. */
interface CsvTable {
  /** Como está no arquivo. Vazio quando a primeira linha já é dado. */
  head: string[]
  /** Nomes completos e sem repetição. */
  names: string[]
  data: string[][]
  issues: Issue[]
  summary: InputSummary
}

export function processCsv(input: string, options: CsvOptions): CsvResult {
  const table = readTable(input, options)
  if (!table) return { text: '', stats: [], issues: [], summary: undefined }
  const { head, names, data, issues, summary } = table
  if (!names.length) return { text: '', stats: [], issues, summary }

  const output = write(head, names, data, options)
  return {
    text: output.text,
    stats: [plural(data.length, 'linha', 'linhas'), plural(names.length, 'coluna', 'colunas')],
    issues: [...issues, ...output.issues],
    summary,
    grid: output.grid,
  }
}

/** As mesmas linhas, com cada coluna no seu tipo, para gravar em .xlsx. */
export function csvToSheet(input: string, options: CsvOptions, sheetName: string): Sheet | null {
  const table = readTable(input, { ...options, output: 'excel' })
  if (!table?.names.length) return null
  const { names, data } = table
  const types = detectColumns(names, data, options.numberStyle)
  return {
    name: sheetName,
    columns: names.map((name, index) => ({ name, format: types[index].format })),
    rows: data.map((row) => row.map((cell, index) => types[index].read(cell))),
    hasHeader: options.hasHeader,
  }
}

/** null = nada colado. Sem colunas = não deu para ler, e `issues` diz o motivo. */
function readTable(input: string, options: CsvOptions): CsvTable | null {
  if (!input.trim()) return null

  const { text, lines: invisibleLines } = cleanInvisible(input)
  const fail = (message: string, line: number): CsvTable => ({
    head: [],
    names: [],
    data: [],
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
  const names = nameColumns(head, width, options.output === 'excel')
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

  const problems = [...missing, ...extra].map(({ line }) => line).toSorted((a, b) => a - b)
  return { head, names, data, issues, summary: summarize(data.length, problems) }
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

/** O Excel não aceita mais que isto no nome da coluna de uma tabela. */
const MAX_NAME_LENGTH = 255

/**
 * Nomes únicos: no JSON, dois campos iguais viram um só. A tabela do Excel também não
 * aceita repetidos, e para ela "Nome" e "nome" são iguais.
 */
function nameColumns(head: string[], width: number, forExcel: boolean): string[] {
  const used = new Set<string>()
  const key = (name: string) => (forExcel ? name.toLowerCase() : name)
  return Array.from({ length: width }, (_, index) => {
    const written = head[index]?.trim() || `coluna ${index + 1}`
    const base = forExcel ? written.replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH - 5) : written
    let name = base
    for (let copy = 2; used.has(key(name)); copy++) name = `${base} ${copy}`
    used.add(key(name))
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
  const ending = { csv: '', excel: ' Na planilha, numerei os repetidos.', json: ' No JSON, numerei os repetidos.' }[output]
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
  const long = rows.filter(({ cells }) => cells.some((cell) => cell.length > MAX_CELL_LENGTH))
  if (long.length) {
    issues.push({
      level: 'warning',
      message: `O Excel aceita ${MAX_CELL_LENGTH.toLocaleString('pt-BR')} caracteres por célula. No .xlsx, o que passa disso é cortado`,
      lines: long.map(({ line }) => line),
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
  { output, to, quoteAll, numbers, hasHeader, numberStyle }: CsvOptions,
): { text: string; issues: Issue[]; grid?: Grid } {
  if (output === 'json') {
    return { text: toJson(names, data, numbers), issues: [] }
  }
  if (output === 'csv') {
    return { text: writeCsv(hasHeader ? [head, ...data] : data, SEPARATORS[to].char, quoteAll), issues: [] }
  }
  const { text, issues } = writeForExcel({ header: names, rows: data })
  const types = detectColumns(names, data, numberStyle)
  return {
    // Sem cabeçalho, os nomes servem só para os avisos.
    text: hasHeader ? text : text.slice(text.indexOf('\n') + 1),
    issues: [
      ...describeSheet(names, types),
      // Estes avisos são para quem copia e cola.
      ...issues.map((issue) => ({
        ...issue,
        message: `${issue.message} ${issue.level === 'warning' ? 'No .xlsx, isso já vem certo.' : 'No .xlsx, ficou como estava.'}`,
      })),
    ],
    grid: { columns: names.map((name, index) => ({ name, kind: types[index].kind, show: types[index].show })), hasHeader, rows: data },
  }
}

/** O que vai mudar de tipo no .xlsx, para conferir antes de baixar. */
function describeSheet(names: string[], types: ColumnType[]): Issue[] {
  const namesOf = (test: (type: ColumnType) => boolean) => names.filter((_, index) => test(types[index]))
  const numbers = namesOf(({ kind }) => kind === 'number')
  const dates = namesOf(({ kind }) => kind === 'date')
  const ambiguous = namesOf(({ isAmbiguous }) => Boolean(isAmbiguous))
  const issues: Issue[] = []

  const found = [numbers.length && `números em ${sample(numbers)}`, dates.length && `datas em ${sample(dates)}`]
  const list = found.filter(Boolean).join('; ')
  issues.push({
    level: 'info',
    message: list
      ? `No .xlsx: ${list}. As outras colunas vão como texto, com os zeros à esquerda.`
      : 'No .xlsx, todas as colunas vão como texto, com os zeros à esquerda.',
  })
  if (ambiguous.length) {
    issues.push({
      level: 'warning',
      message: `Não sei se 1.234 é mil ou um e pouco em: ${sample(ambiguous)}. Deixei como texto. Escolha em Números e datas`,
    })
  }
  return issues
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
