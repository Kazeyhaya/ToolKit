import type { UpdateSettings } from '../settings'
import { extractScientific, looksLikeHeader, splitLines, stripMatchingQuotes, stripQuotes } from '../text'
import type { PairRow, RejectedLine } from '../types'
import { formatNcm, isNcm, parseDate, parseNumber } from './parseValues'
import { detectDelimiter, splitCells, type FixedDelimiter } from './splitCells'

export interface ParsedPairs {
  rows: PairRow[]
  rejected: RejectedLine[]
  /** Linhas com mais de um candidato a código ou NCM; foi usado o primeiro. */
  ambiguous: number[]
  /** Linhas com mais colunas que a primeira: o separador pode estar dentro de um valor. */
  uneven: number[]
  headerLine: number | null
}

const SCIENTIFIC_REASON = 'número abreviado pelo Excel (ex.: 7,89E+12)'

const emptyResult = (): ParsedPairs => ({
  rows: [],
  rejected: [],
  ambiguous: [],
  uneven: [],
  headerLine: null,
})

export const parsePairs = (input: string, options: UpdateSettings): ParsedPairs =>
  options.source === 'ncm' ? parseNcmPairs(input, options.ncmDots) : parseColumnPairs(input, options)

/* ---------- Código e NCM, em qualquer ordem ---------- */

/** O NCM é reconhecido pelo formato de 8 dígitos; o código tem até 7. */
function parseNcmPairs(input: string, ncmDots: boolean): ParsedPairs {
  const result = emptyResult()

  splitLines(input).forEach((text, index) => {
    const line = index + 1
    const reject = (reason: string) => result.rejected.push({ line, reason })

    if (!/\d/.test(text)) return // linha vazia ou cabeçalho
    if (extractScientific(text).found.length) {
      reject(SCIENTIFIC_REASON)
      return
    }

    const tokens = text.split(/[\t;,\s]+/).map(stripQuotes)
    const ncms = tokens.filter(isNcm)
    const codes = tokens.filter((token) => /^\d{1,7}$/.test(token))
    if (!ncms.length) reject('sem NCM de 8 dígitos')
    else if (!codes.length) reject('sem código de até 7 dígitos')
    else {
      if (ncms.length > 1 || codes.length > 1) result.ambiguous.push(line)
      result.rows.push({ key: codes[0], value: formatNcm(ncms[0], ncmDots), line })
    }
  })
  return result
}

/* ---------- Código e valor pela posição das colunas ---------- */

function parseColumnPairs(input: string, options: UpdateSettings): ParsedPairs {
  const result = emptyResult()
  const filled = splitLines(input)
    .map((text, index) => ({ text, line: index + 1 }))
    .filter(({ text }) => text.trim())

  const delimiter =
    options.delimiter === 'auto'
      ? detectDelimiter(filled.map(({ text }) => text), options)
      : options.delimiter

  const table = filled.map(({ text, line }) => ({ line, cells: readCells(text, delimiter, options) }))
  if (delimiter !== 'space') {
    const expected = table[0]?.cells.length ?? 0
    result.uneven = table.filter(({ cells }) => cells.length > expected).map(({ line }) => line)
  }

  const keyOf = (cells: string[]) => stripQuotes(cells[options.keyColumn - 1] ?? '')
  if (hasHeader(table.map(({ cells }) => keyOf(cells)), options)) {
    result.headerLine = table.shift()?.line ?? null
  }

  for (const { line, cells } of table) {
    const key = keyOf(cells)
    const parsed = parseValue(key, cells[options.valueColumn - 1], options)
    if ('reason' in parsed) result.rejected.push({ line, reason: parsed.reason })
    else result.rows.push({ key, value: parsed.value, line })
  }
  return result
}

/** Com espaço como separador, o restante da linha pertence ao valor: "807 Copo azul". */
function readCells(text: string, delimiter: FixedDelimiter, options: UpdateSettings): string[] {
  const cells = splitCells(text, delimiter)
  if (delimiter !== 'space' || options.valueColumn < options.keyColumn) return cells
  const last = options.valueColumn - 1
  return cells.length > last
    ? [...cells.slice(0, last), stripMatchingQuotes(cells.slice(last).join(' '))]
    : cells
}

type ParsedValue = { value: string | null } | { reason: string }

function parseValue(key: string, raw: string | undefined, options: UpdateSettings): ParsedValue {
  if (!key) return { reason: `sem código na coluna ${options.keyColumn}` }
  if (/^\d+(\s+\d+)+$/.test(key)) return { reason: 'espaço no meio do código' }
  if (raw === undefined) return { reason: `sem a coluna ${options.valueColumn}` }
  if (isScientific(key) || isScientific(raw)) return { reason: SCIENTIFIC_REASON }

  // "NULL" é como o SSMS e outras ferramentas copiam um campo vazio.
  if (raw === '' || raw.toUpperCase() === 'NULL') {
    return options.empty === 'null' ? { value: null } : { reason: 'valor vazio' }
  }
  if (options.valueType === 'text') return { value: raw }
  if (options.valueType === 'number') {
    const value = parseNumber(raw, options.decimal)
    return value === null ? { reason: 'número inválido' } : { value }
  }
  const value = parseDate(raw)
  return value === null ? { reason: 'data inválida' } : { value }
}

function isScientific(cell: string): boolean {
  const { rest, found } = extractScientific(cell)
  return found.length > 0 && !rest.trim()
}

function hasHeader(keys: string[], { header }: UpdateSettings): boolean {
  if (!keys.length || header === 'no') return false
  return header === 'yes' || looksLikeHeader(keys[0], keys.slice(1).filter(Boolean))
}
