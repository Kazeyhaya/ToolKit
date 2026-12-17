import { detectSeparator, parseCsv, type CsvRow } from '../csv/parseCsv'
import { columnName, columnNumber } from '../excel/references'
import type { ExcelSettings } from '../settings'
import { SEPARATORS, writeForExcel } from '../table'
import { cleanInvisible, plural, sample } from '../text'
import type { InputSummary, Issue } from '../types'
import { writeDivergenceFormula } from './divergenceFormula'
import { cleanCell, isDottedNcm, normalize } from './normalize'

/** Confere se uma coluna se repete sempre com outra: um NCM deve ter sempre o mesmo cClassTrib. */

export type ColumnsOutput = 'groups' | 'rows' | 'formula'

export interface ColumnsOptions {
  /** Posição da coluna base, ex.: NCM. null escolhe pelo nome. */
  base: number | null
  /** Posição da coluna que deve ser sempre igual para a mesma base. null escolhe pelo nome. */
  checked: number | null
  hasHeader: boolean
  /** Trata 389 e 00389, 0201.30.00 e 02013000 como iguais. */
  loose: boolean
  output: ColumnsOutput
  /** Onde a tabela começa na planilha, para os números das linhas baterem. */
  firstRow: number
  firstColumn: string
}

export const DEFAULT_COLUMNS_OPTIONS: ColumnsOptions = {
  base: null,
  checked: null,
  hasHeader: true,
  loose: true,
  output: 'groups',
  firstRow: 1,
  firstColumn: 'A',
}

export interface ColumnsResult {
  text: string
  stats: string[]
  issues: Issue[]
  summary: InputSummary | undefined
  /** Colunas achadas, com a letra da planilha. Vazia quando não há duas. */
  columns: string[]
  base: number
  checked: number
  /** Quantidade de valores da base com divergência. null quando não deu para conferir. */
  divergent: number | null
}

/** Uma linha de dados, com a posição no texto e na planilha. */
export interface DataRow {
  line: number
  sheetRow: number
  base: string
  checked: string
}

/** As linhas de uma base que têm o mesmo valor na coluna conferida. */
interface Variant {
  rows: DataRow[]
}

interface Group {
  rows: DataRow[]
  variants: Variant[]
}

/** Listas maiores que isso não ajudam a achar a linha e não cabem em uma célula. */
const MAX_ROWS_SHOWN = 100
/** A fórmula compara cada linha com todas as outras. */
const SLOW_FORMULA = 5000

export function compareColumns(input: string, options: ColumnsOptions, excel: ExcelSettings): ColumnsResult {
  const nothing: ColumnsResult = {
    text: '',
    stats: [],
    issues: [],
    summary: undefined,
    columns: [],
    base: 0,
    checked: 1,
    divergent: null,
  }
  if (!input.trim()) return nothing
  const fail = (message: string, line = 1): ColumnsResult => ({
    ...nothing,
    issues: [{ level: 'error', message, lines: [line] }],
    summary: summarize(0, [line]),
  })

  const { text } = cleanInvisible(input)
  const separator = detectSeparator(text)
  if (!separator) return fail('Cole pelo menos duas colunas da planilha')
  const parsed = parseCsv(text, SEPARATORS[separator].char)
  if (parsed.openQuote !== undefined) return fail('Há aspas que abrem e não fecham nesta linha', parsed.openQuote)

  const firstColumn = columnNumber(options.firstColumn) || 1
  const width = Math.max(...parsed.rows.map(({ cells }) => cells.length))
  const header = options.hasHeader ? parsed.rows[0].cells : []
  const letters = Array.from({ length: width }, (_, index) => columnName(firstColumn - 1 + index))
  const names = letters.map((letter, index) => cleanCell(header[index] ?? '') || `Coluna ${letter}`)
  const columns = letters.map((letter, index) => (header[index]?.trim() ? `${letter}: ${names[index]}` : `Coluna ${letter}`))

  const { base, checked } = chooseColumns(names, options)
  const found = { ...nothing, columns, base, checked }
  if (base === checked) {
    return { ...found, issues: [{ level: 'error', message: 'Escolha duas colunas diferentes para conferir.' }] }
  }

  const rows = readRows(parsed.rows, options, base, checked)
  if (!rows.length) return { ...found, ...pickFailure(fail('Só achei o cabeçalho: não há linhas para conferir')) }
  const groups = groupRows(rows, options.loose)
  const divergent = groups.filter(({ variants }) => variants.length > 1)
  const divergentLines = divergent.flatMap((group) => group.rows.map(({ line }) => line)).toSorted((a, b) => a - b)
  const [baseName, checkedName] = [names[base], names[checked]]

  const issues = describe({ rows, groups, divergent, divergentLines, baseName, checkedName, options })
  const result: ColumnsResult = {
    ...found,
    stats: [plural(groups.length, `${baseName} diferente`, `${baseName} diferentes`), plural(divergent.length, 'divergente', 'divergentes')],
    issues,
    summary: summarize(rows.length, divergentLines),
    divergent: divergent.length,
  }

  if (options.output === 'formula') {
    const [first, last] = [rows[0].sheetRow, rows.at(-1)!.sheetRow]
    const formula = writeDivergenceFormula(
      { base: letters[base], checked: letters[checked], first, last, rows, loose: options.loose },
      excel,
    )
    issues.push(...formula.issues)
    if (rows.length > SLOW_FORMULA) {
      issues.push({
        level: 'warning',
        message: `São ${plural(rows.length, 'linha', 'linhas')}, e a fórmula compara cada uma com todas: a planilha pode ficar lenta. A lista de divergências daqui não tem esse problema.`,
      })
    }
    issues.push({
      level: 'success',
      message: `Cole na linha ${first}, em uma coluna livre, e arraste até a linha ${last}. Se aparecer #VALOR!, confirme com Ctrl+Shift+Enter.`,
    })
    return { ...result, text: formula.text }
  }

  const table =
    options.output === 'groups'
      ? { header: [baseName, checkedName, 'Quantidade', 'Linhas'], rows: divergent.flatMap(writeGroup) }
      : { header: ['Linha', baseName, checkedName, 'Situação'], rows: writeRows(rows, groups) }
  if (!table.rows.length) return result
  const written = writeForExcel(table)
  return { ...result, text: written.text, issues: [...issues, ...written.issues] }
}

const pickFailure = ({ issues, summary }: ColumnsResult) => ({ issues, summary })

const summarize = (items: number, invalidLines: number[]): InputSummary => ({
  items,
  noun: ['linha de dados', 'linhas de dados'],
  duplicates: null,
  invalid: invalidLines.length,
  invalidNoun: ['com divergência', 'com divergência'],
  invalidLines,
})

/* ---------- Leitura ---------- */

/** Sem escolha, procura NCM e cClassTrib pelo nome; se não achar, usa as duas primeiras. */
function chooseColumns(names: string[], options: ColumnsOptions): { base: number; checked: number } {
  const valid = (index: number | null) => (index !== null && index < names.length ? index : null)
  const find = (pattern: RegExp, except: number | null) =>
    names.findIndex((name, index) => index !== except && pattern.test(name))
  const firstFree = (except: number | null) => (except === 0 ? 1 : 0)

  const chosen = valid(options.checked)
  const byName = find(/ncm/i, chosen)
  const base = valid(options.base) ?? (byName >= 0 ? byName : firstFree(chosen))
  const classification = find(/class/i, base)
  return { base, checked: chosen ?? (classification >= 0 ? classification : firstFree(base)) }
}

function readRows(parsed: CsvRow[], { hasHeader, firstRow }: ColumnsOptions, base: number, checked: number): DataRow[] {
  // Uma célula com quebra de linha ocupa várias linhas do texto, mas uma só da planilha.
  let extraLines = 0
  const rows = parsed.map(({ cells, line }): DataRow => {
    const sheetRow = firstRow + line - 1 - extraLines
    extraLines += cells.join('').split('\n').length - 1
    return { line, sheetRow, base: cleanCell(cells[base] ?? ''), checked: cleanCell(cells[checked] ?? '') }
  })
  return hasHeader ? rows.slice(1) : rows
}

/** Só entram as linhas com os dois valores. */
function groupRows(rows: DataRow[], loose: boolean): Group[] {
  const filled = rows.filter(({ base, checked }) => base && checked)
  return [...Map.groupBy(filled, ({ base }) => normalize(base, loose)).values()].map((group) => ({
    rows: group,
    variants: [...Map.groupBy(group, ({ checked }) => normalize(checked, loose)).values()]
      .map((variant) => ({ rows: variant }))
      .toSorted((a, b) => b.rows.length - a.rows.length),
  }))
}

/* ---------- Resultado ---------- */

const listRows = (rows: DataRow[]) => sample(rows.map(({ sheetRow }) => String(sheetRow)), MAX_ROWS_SHOWN)

/** Uma linha para cada valor achado, do mais comum para o menos. */
const writeGroup = ({ rows, variants }: Group): string[][] =>
  variants.map((variant) => [rows[0].base, variant.rows[0].checked, String(variant.rows.length), listRows(variant.rows)])

/** A situação de cada linha, como na fórmula: as linhas apontadas são as que têm outro valor. */
function writeRows(rows: DataRow[], groups: Group[]): string[][] {
  const situations = new Map<DataRow, string>()
  for (const { rows: all, variants } of groups) {
    for (const variant of variants) {
      const same = new Set(variant.rows)
      const others = variants.length > 1 ? all.filter((row) => !same.has(row)) : []
      const situation = others.length ? `DIVERGENTE - LINHAS: ${listRows(others)}` : 'OK'
      for (const row of variant.rows) situations.set(row, situation)
    }
  }
  return rows.map((row) => [String(row.sheetRow), row.base, row.checked, situations.get(row) ?? ''])
}

/* ---------- Conferência ---------- */

interface Findings {
  rows: DataRow[]
  groups: Group[]
  divergent: Group[]
  divergentLines: number[]
  baseName: string
  checkedName: string
  options: ColumnsOptions
}

function describe({ rows, groups, divergent, divergentLines, baseName, checkedName, options }: Findings): Issue[] {
  const issues: Issue[] = []
  if (divergent.length) {
    const names = sample(divergent.map((group) => group.rows[0].base))
    const place = options.firstRow === 1 ? '' : '. As linhas ao lado são as do texto colado'
    issues.push({
      level: 'error',
      message: `${baseName} com mais de um ${checkedName}: ${names}${place}`,
      lines: divergentLines,
    })
  } else if (groups.length) {
    issues.push({ level: 'success', message: `Nenhuma divergência: cada ${baseName} tem sempre o mesmo ${checkedName}.` })
  }

  const incomplete = rows.filter(({ base, checked }) => !base !== !checked)
  if (incomplete.length) {
    issues.push({
      level: 'warning',
      message: `Falta ${baseName} ou ${checkedName}: não dá para conferir`,
      lines: incomplete.map(({ line }) => line),
    })
  }
  const shortened = rows.filter(({ base, checked }) => [base, checked].some((cell) => /^\d+([.,]\d+)?E\+\d+$/i.test(cell)))
  if (shortened.length) {
    issues.push({
      level: 'warning',
      message: 'O Excel abreviou números nestas linhas, e códigos diferentes podem parecer iguais. Aumente a coluna ou use o formato Texto e copie de novo',
      lines: shortened.map(({ line }) => line),
    })
  }
  const single = groups.filter((group) => group.rows.length === 1).length
  if (single) {
    issues.push({ level: 'info', message: `${plural(single, `${baseName} aparece`, `${baseName} aparecem`)} uma vez só: não há com o que comparar.` })
  }
  const isRewritten = (cells: string[]) => new Set(cells.map((cell) => normalize(cell, false))).size > 1
  const merged = groups.filter(
    (group) =>
      isRewritten(group.rows.map(({ base }) => base)) ||
      group.variants.some((variant) => isRewritten(variant.rows.map(({ checked }) => checked))),
  )
  if (merged.length) {
    const reason = merged.some((group) => group.rows.some(({ base, checked }) => isDottedNcm(base) || isDottedNcm(checked)))
      ? 'só nos zeros à esquerda ou nos pontos'
      : 'só nos zeros à esquerda'
    issues.push({
      level: 'info',
      message: `Tratei como iguais códigos que mudam ${reason}: ${sample(merged.map((group) => group.rows[0].base))}.`,
    })
  }
  return issues
}
