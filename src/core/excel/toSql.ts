import { convertDialect } from '../convertDialect'
import { generateFormatted } from '../generators/formatSql'
import type { Settings } from '../settings'
import { splitLines } from '../text'
import type { Issue } from '../types'
import { evaluate, ExcelValueError, UnsupportedError, type CellValues } from './evaluate'
import { cellsOf, FormulaError, parseFormula, type Formula, type FormulaNode } from './parseFormula'

/** Transforma uma fórmula do Excel no SQL que ela gera, já formatado. */

export interface FormulaCell {
  name: string
  /** Trecho da fórmula que usa a célula, ex.: TEXT(VALUE(A4);"00000"). */
  usage: string
}

export interface SqlResult {
  text: string
  stats: string[]
  cells: FormulaCell[]
  issues: Issue[]
}

/** Uma fórmula começa com "="; um SQL, não. */
export const isFormula = (input: string) => /^\s*"?=/.test(input)

export function formulaToSql(input: string, settings: Settings, values: CellValues): SqlResult {
  const source = cleanPasted(input)
  let formula: Formula
  try {
    formula = parseFormula(source)
  } catch (error) {
    if (!(error instanceof FormulaError)) throw error
    const line = splitLines(source.slice(0, error.position)).length
    return { text: '', stats: [], cells: [], issues: [{ level: 'error', message: error.message, lines: [line] }] }
  }

  // Célula sem valor aparece entre chaves no SQL.
  const filled = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''))
  const renderer = new Renderer(formula, filled)
  const sql = renderer.render(formula.root).trim()
  const cells = cellsOf(formula.root).map((name) => ({ name, usage: findUsage(formula, name) }))
  const { issues } = renderer

  if (!sql) {
    issues.push({ level: 'warning', message: 'Com estes valores, a fórmula não devolve nenhum texto.' })
    return { text: '', stats: [], cells, issues }
  }
  const missing = cells.filter(({ name }) => !(name in filled)).map(({ name }) => `{${name}}`)
  if (missing.length) {
    issues.push({
      level: 'info',
      message: `${missing.join(', ')} ${missing.length === 1 ? 'marca a célula' : 'marcam as células'} da planilha. Preencha um valor de exemplo em "Células da fórmula" para ver o SQL final.`,
    })
  }

  const converted = convertDialect(sql, settings.database.dialect)
  issues.push(...converted.issues)
  const formatted = generateFormatted(converted.sql, settings)
  if (!formatted.sql) {
    issues.push({
      level: 'warning',
      message: `Este é o texto que a fórmula gera, sem formatar. ${formatted.issues[0]?.message ?? ''}`.trim(),
    })
    return { text: converted.sql, stats: [], cells, issues }
  }
  return { text: formatted.sql, stats: formatted.stats, cells, issues: [...issues, ...formatted.issues] }
}

/** Ao copiar a célula em modo texto, o Excel põe a fórmula inteira entre aspas. */
function cleanPasted(input: string): string {
  const text = input.trimEnd()
  return /^\s*"=[\s\S]*"$/.test(text) ? text.trimStart().slice(1, -1).replaceAll('""', '"') : text
}

const isJoin = (node: FormulaNode) =>
  (node.type === 'binary' && node.operator === '&') ||
  (node.type === 'call' && (node.fn === 'CONCATENATE' || node.fn === 'CONCAT'))

const partsOf = (node: FormulaNode): FormulaNode[] =>
  node.type === 'binary' ? [node.left, node.right] : node.type === 'call' ? node.args : []

class Renderer {
  issues: Issue[] = []
  private formula: Formula
  private cells: CellValues

  constructor(formula: Formula, cells: CellValues) {
    this.formula = formula
    this.cells = cells
  }

  /** Cada trecho é calculado à parte: um que falta não impede os outros. */
  render(node: FormulaNode): string {
    if (isJoin(node)) return partsOf(node).map((part) => this.render(part)).join('')

    const names = cellsOf(node)
    if (names.every((name) => name in this.cells)) {
      const value = this.calculate(node)
      if (value !== null) return value
    } else if (node.type === 'call' && node.fn === 'IF') {
      this.add({
        level: 'info',
        message:
          'A fórmula tem uma condição (IF). Sem os valores das células, o SQL mostra só um dos caminhos dela.',
      })
      // O caminho que usa mais células é o comando completo; o outro costuma ser vazio ou NULL.
      const [best] = node.args
        .slice(1)
        .toSorted((a, b) => cellsOf(b).length - cellsOf(a).length || b.to - b.from - (a.to - a.from))
      if (best && cellsOf(best).length) return this.render(best)
    }
    return `{${names.join('+') || this.sourceOf(node).replace(/[{}]/g, '')}}`
  }

  /** null quando o Excel daria erro ou o conversor não conhece a função. */
  private calculate(node: FormulaNode): string | null {
    try {
      return evaluate(node, this.formula, this.cells)
    } catch (error) {
      const where = this.sourceOf(node)
      if (error instanceof ExcelValueError) {
        this.add({ level: 'error', message: `O Excel mostraria #VALOR! em ${where}: ${error.message}.` })
      } else if (error instanceof UnsupportedError) {
        this.add({
          level: 'warning',
          message: `Não sei calcular ${error.message}, em ${where}. O trecho ficou marcado entre chaves no SQL.`,
        })
      } else throw error
      return null
    }
  }

  private sourceOf = ({ from, to }: FormulaNode) => this.formula.source.slice(from, to)

  private add(issue: Issue) {
    if (!this.issues.some(({ message }) => message === issue.message)) this.issues.push(issue)
  }
}

/** O maior trecho em volta da célula que não junta outros textos. */
function findUsage({ root, source }: Formula, name: string): string {
  let node = root
  for (;;) {
    const canOpen = isJoin(node) || (node.type === 'call' && node.fn === 'IF')
    const inner = canOpen && partsOf(node).findLast((part) => cellsOf(part).includes(name))
    if (!inner) return source.slice(node.from, node.to)
    node = inner
  }
}
