import { findFunction, type ExcelFunction } from './functions'

/** Lê uma fórmula do Excel, com funções em inglês ou português e separador ";" ou ",". */

interface Span {
  /** Trecho da fórmula que o nó ocupa. */
  from: number
  to: number
}

export type Operator = '&' | '+' | '-' | '*' | '/' | '^' | '=' | '<>' | '<' | '>' | '<=' | '>='

export type FormulaNode = Span &
  (
    | { type: 'text'; value: string }
    | { type: 'number'; value: number }
    | { type: 'boolean'; value: boolean }
    /** Célula, coluna de tabela ou nome definido. `name` vem sem os cifrões. */
    | { type: 'cell'; name: string }
    /** Várias células, ex.: A1:A100. Só é calculado dentro de TEXTJOIN e SUMPRODUCT. */
    | { type: 'range'; name: string }
    /** `fn` é undefined quando o conversor não conhece a função. */
    | { type: 'call'; name: string; fn: ExcelFunction | undefined; args: FormulaNode[] }
    | { type: 'binary'; operator: Operator; left: FormulaNode; right: FormulaNode }
    | { type: 'negative'; value: FormulaNode }
    | { type: 'percent'; value: FormulaNode }
    /** Argumento deixado em branco. */
    | { type: 'blank' }
  )

export interface Formula {
  source: string
  root: FormulaNode
  /** O Excel em português separa os argumentos com ";" e os decimais com vírgula. */
  decimal: ',' | '.'
}

export class FormulaError extends Error {
  position: number
  constructor(message: string, position: number) {
    super(message)
    this.position = position
  }
}

const TEXT = /"(?:[^"]|"")*"/y
const CELL = /((?:'(?:[^']|'')+'|[\p{L}\d_.]+)!)?(\$?[A-Za-z]{1,3}\$?\d+)(?![\p{L}\d_(.])/uy
const RANGE =
  /(?:(?:'(?:[^']|'')+'|[\p{L}\d_.]+)!)?(?:\$?[A-Za-z]{1,3}\$?\d*:\$?[A-Za-z]{1,3}\$?\d*|\$?\d+:\$?\d+)(?![\p{L}\d_(.])/uy
const TABLE_COLUMN = /(?:[\p{L}_][\p{L}\d_.]*)?\[(?:[^[\]]|\[[^\]]*\])*\]/uy
const NAME = /[\p{L}_][\p{L}\d_.]*/uy
const COMPARISON = /<>|<=|>=|[=<>]/y

/** Níveis de precedência, do que junta por último para o que junta primeiro. */
const LEVELS: RegExp[] = [COMPARISON, /&/y, /[+-]/y, /[*/]/y, /\^/y]

export function parseFormula(source: string): Formula {
  const usesSemicolon = source.replace(/"(?:[^"]|"")*"/g, '').includes(';')
  const number = usesSemicolon ? /\d+(?:[.,]\d+)?/y : /\d+(?:\.\d+)?/y
  const separator = usesSemicolon ? ';' : ','
  let position = 0

  const skipSpaces = () => {
    while (/\s/.test(source[position] ?? '')) position++
  }
  const match = (pattern: RegExp): string | null => {
    pattern.lastIndex = position
    const found = pattern.exec(source)
    if (!found) return null
    position = pattern.lastIndex
    return found[0]
  }
  const eat = (char: string) => {
    skipSpaces()
    if (source[position] !== char) return false
    position++
    return true
  }
  const fail = (message: string, at = position): never => {
    throw new FormulaError(message, at)
  }

  const readLevel = (level: number): FormulaNode => {
    if (level === LEVELS.length) return readUnary()
    skipSpaces()
    let left = readLevel(level + 1)
    for (;;) {
      skipSpaces()
      const operator = match(LEVELS[level]) as Operator | null
      if (!operator) return left
      const right = readLevel(level + 1)
      left = { type: 'binary', operator, left, right, from: left.from, to: right.to }
    }
  }

  const readUnary = (): FormulaNode => {
    skipSpaces()
    const from = position
    if (eat('-')) {
      const value = readUnary()
      return { type: 'negative', value, from, to: value.to }
    }
    if (eat('+')) return readUnary()
    let node = readValue()
    while (eat('%')) node = { type: 'percent', value: node, from, to: position }
    return node
  }

  const readValue = (): FormulaNode => {
    skipSpaces()
    const from = position
    const span = () => ({ from, to: position })

    const char = source[position]
    if (char === undefined) return fail('A fórmula termina antes do esperado. Confira se ela foi copiada inteira.')
    if (char === '“' || char === '”') {
      return fail('A fórmula tem aspas curvas (“ ”), que o Excel não aceita. Troque por aspas retas (").')
    }
    if (char === '"') {
      const text = match(TEXT)
      if (text === null) return fail('Falta fechar as aspas de um texto da fórmula.')
      return { type: 'text', value: text.slice(1, -1).replaceAll('""', '"'), ...span() }
    }
    if (eat('(')) {
      const inner = readLevel(0)
      if (!eat(')')) fail('Falta fechar um parêntese.', from)
      return inner
    }

    const range = match(RANGE)
    if (range) return { type: 'range', name: range.replaceAll('$', '').toUpperCase(), ...span() }
    const cell = match(CELL)
    if (cell) {
      const reference = /[^!]*$/.exec(cell)![0]
      const sheet = cell.slice(0, cell.length - reference.length)
      return { type: 'cell', name: sheet + reference.replaceAll('$', '').toUpperCase(), ...span() }
    }
    const tableColumn = match(TABLE_COLUMN)
    if (tableColumn) return { type: 'cell', name: tableColumn, ...span() }
    const digits = match(number)
    if (digits) return { type: 'number', value: Number(digits.replace(',', '.')), ...span() }

    const name = match(NAME)
    if (!name) return fail(`Não esperava "${char}" neste ponto da fórmula.`)
    if (eat('(')) {
      const args = readArguments(from)
      return { type: 'call', name: name.toUpperCase(), fn: findFunction(name), args, ...span() }
    }
    if (/^(true|verdadeiro)$/i.test(name)) return { type: 'boolean', value: true, ...span() }
    if (/^(false|falso)$/i.test(name)) return { type: 'boolean', value: false, ...span() }
    return { type: 'cell', name, ...span() }
  }

  const readArguments = (start: number): FormulaNode[] => {
    if (eat(')')) return []
    const args: FormulaNode[] = []
    for (;;) {
      skipSpaces()
      const isBlank = source[position] === separator || source[position] === ')'
      args.push(isBlank ? { type: 'blank', from: position, to: position } : readLevel(0))
      if (eat(')')) return args
      if (!eat(separator)) {
        fail(
          position >= source.length
            ? 'Falta fechar um parêntese.'
            : `Não esperava "${source[position]}" neste ponto da fórmula.`,
          position >= source.length ? start : position,
        )
      }
    }
  }

  eat('=')
  const root = readLevel(0)
  skipSpaces()
  if (position < source.length) fail(`Não esperava "${source[position]}" neste ponto da fórmula.`)
  return { source, root, decimal: usesSemicolon ? ',' : '.' }
}

/** Células e intervalos usados em um trecho, sem repetir, na ordem em que aparecem. */
export function cellsOf(node: FormulaNode): string[] {
  const found = new Set<string>()
  const visit = (current: FormulaNode, isJoined: boolean): void => {
    if (current.type === 'cell' || (current.type === 'range' && isJoined)) found.add(current.name)
    else if (current.type === 'call') current.args.forEach((arg) => visit(arg, isJoined || current.fn === 'TEXTJOIN' || current.fn === 'SUMPRODUCT'))
    else if (current.type === 'binary') [current.left, current.right].forEach((side) => visit(side, isJoined))
    else if (current.type === 'negative' || current.type === 'percent') visit(current.value, isJoined)
  }
  visit(node, false)
  return [...found]
}

/** Intervalos usados em um trecho. */
export function rangesOf(node: FormulaNode): string[] {
  if (node.type === 'range') return [node.name]
  if (node.type === 'call') return node.args.flatMap(rangesOf)
  if (node.type === 'binary') return [node.left, node.right].flatMap(rangesOf)
  return node.type === 'negative' || node.type === 'percent' ? rangesOf(node.value) : []
}
