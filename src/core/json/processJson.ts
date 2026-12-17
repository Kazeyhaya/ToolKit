import { SEPARATORS, writeCsv, writeForExcel, type Separator } from '../table'
import { plural, sample, splitLines } from '../text'
import type { InputSummary, Issue } from '../types'
import { formatJson } from './formatJson'
import { buildJsonTable, type JsonList } from './jsonTable'
import { decodeString, JsonError, parseJson, type ParsedJson } from './parseJson'

/** Ponto de entrada de "Formatar JSON": texto colado + opções = resultado e avisos. */

export type JsonOutput = 'pretty' | 'compact' | 'table' | 'csv'
export type JsonIndent = '2' | '4' | 'tab'

export interface JsonOptions {
  output: JsonOutput
  indent: JsonIndent
  joinShort: boolean
  sortNames: boolean
  readable: boolean
  /** Lista que vira tabela. null = a principal. */
  list: string | null
  decimalComma: boolean
  /** Separador do CSV. */
  separator: Separator
  withParents: boolean
}

export const DEFAULT_JSON_OPTIONS: JsonOptions = {
  output: 'pretty',
  indent: '2',
  joinShort: false,
  sortNames: false,
  readable: true,
  list: null,
  decimalComma: true,
  separator: 'semicolon',
  withParents: false,
}

export interface JsonResult {
  text: string
  stats: string[]
  issues: Issue[]
  summary: InputSummary | undefined
  /** Listas que podem virar tabela. */
  lists: JsonList[]
  selectedList: JsonList | null
}

const INDENTS: Record<JsonIndent, string> = { '2': '  ', '4': '    ', tab: '\t' }

/** Linha e coluna, a partir de 1. */
function locate(source: string, position: number): { line: number; column: number } {
  const lines = source.slice(0, position).split('\n')
  return { line: lines.length, column: lines.at(-1)!.length + 1 }
}

function linesOf(source: string, positions: number[]): number[] {
  const result = new Set<number>()
  let line = 1
  let index = 0
  for (const position of positions.toSorted((a, b) => a - b)) {
    for (; index < position; index++) if (source[index] === '\n') line++
    result.add(line)
  }
  return [...result]
}

/** Em um JSON de uma linha só, o trecho ajuda mais do que o número da linha. */
function describeError(source: string, { message, position }: JsonError): Issue {
  const { line, column } = locate(source, position)
  const start = Math.max(source.lastIndexOf('\n', position - 1) + 1, position - 20)
  const end = source.indexOf('\n', position)
  const excerpt = source.slice(start, Math.min(end < 0 ? source.length : end, position + 25)).trim()
  return {
    level: 'error',
    message: `${message}. Coluna ${column.toLocaleString('pt-BR')}${excerpt && `, perto de: ${excerpt}`}`,
    lines: [line],
  }
}

/** Tenta abrir um JSON guardado dentro de um texto, como em logs: "{\"codigo\":1}". */
function openNested(text: string): ParsedJson | null {
  if (!/^\s*[{[]/.test(text)) return null
  try {
    return parseJson(text)
  } catch {
    return null
  }
}

function read(source: string): { json: ParsedJson; isNested: boolean } {
  try {
    const json = parseJson(source)
    const nested = json.root.kind === 'string' && openNested(decodeString(json.root.raw))
    return nested ? { json: nested, isNested: true } : { json, isNested: false }
  } catch (error) {
    if (/^\s*[{[][\s[{]*\\"/.test(source)) {
      try {
        const nested = openNested(decodeString(`"${source.trim()}"`))
        if (nested) return { json: nested, isNested: true }
      } catch {
        // Vale o erro do texto como foi colado.
      }
    }
    throw error
  }
}

export function processJson(input: string, options: JsonOptions): JsonResult {
  const empty = { text: '', stats: [], lists: [], selectedList: null }
  if (!input.trim()) return { ...empty, issues: [], summary: undefined }

  const source = splitLines(input).join('\n')
  const summarize = (invalidLines: number[]): InputSummary => ({
    items: splitLines(input).length,
    noun: ['linha', 'linhas'],
    duplicates: null,
    invalid: invalidLines.length,
    invalidNoun: ['erro', 'erros'],
    invalidLines,
  })

  let reading: ReturnType<typeof read>
  try {
    reading = read(source)
  } catch (error) {
    if (!(error instanceof JsonError)) throw error
    const issue = describeError(source, error)
    return { ...empty, issues: [issue], summary: summarize(issue.lines!) }
  }

  const { json, isNested } = reading
  const { root, repeated, invisible } = json
  const issues: Issue[] = [{ level: 'success', message: 'O JSON está bem escrito.' }]
  // As posições são do texto de dentro, então não servem para as linhas coladas.
  const at = (positions: number[]) => (isNested ? undefined : linesOf(source, positions))

  if (isNested) issues.push({ level: 'info', message: 'O JSON estava dentro de um texto, com barras nas aspas. Tirei as barras.' })
  if (repeated.length) {
    const names = sample([...new Set(repeated.map(({ name }) => name))])
    issues.push({
      level: 'warning',
      message: `Campo repetido no mesmo objeto: ${names}. A maioria dos sistemas usa só o último valor`,
      lines: at(repeated.map(({ start }) => start)),
    })
  }
  if (invisible.length) issues.push({ level: 'info', message: 'Tirei espaços invisíveis', lines: at(invisible) })

  const summary = summarize([])
  if (options.output === 'pretty' || options.output === 'compact') {
    const isPretty = options.output === 'pretty'
    const text = formatJson(root, { ...options, indent: isPretty ? INDENTS[options.indent] : '' })
    const stats = [
      ...(isPretty ? [plural(text.split('\n').length, 'linha', 'linhas')] : []),
      plural([...text].length, 'caractere', 'caracteres'),
      ...(root.kind === 'array' ? [plural(root.items.length, 'item na lista', 'itens na lista')] : []),
    ]
    return { text, stats, issues, summary, lists: [], selectedList: null }
  }

  const table = buildJsonTable(root, options)
  const { header, rows } = table
  const isCsv = options.output === 'csv'
  const result = isCsv
    ? { text: writeCsv([header, ...rows], SEPARATORS[options.separator].char), issues: [] }
    : writeForExcel(table)
  return {
    text: header.length ? result.text : '',
    stats: [plural(rows.length, 'linha', 'linhas'), plural(header.length, 'coluna', 'colunas')],
    issues: [...issues, ...result.issues],
    summary,
    lists: table.lists,
    selectedList: table.selected,
  }
}
