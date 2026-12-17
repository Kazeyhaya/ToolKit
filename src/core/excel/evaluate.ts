import type { ExcelFunction } from './functions'
import { rangesOf, type Formula, type FormulaNode, type Operator } from './parseFormula'

/** Calcula a fórmula como o Excel faria, com os valores informados para as células. */

type Value = string | number | boolean

/** A fórmula usa algo que o conversor não calcula. */
export class UnsupportedError extends Error {}
/** O Excel mostraria um erro, como #VALOR!. */
export class ExcelValueError extends Error {}

/** Em um intervalo, os valores vêm separados por ponto e vírgula, vírgula ou espaço. */
export type CellValues = Record<string, string>

const readItems = (text: string) => text.split(text.includes(';') ? /\s*;\s*/ : /[,\s]+/)

export function evaluate(node: FormulaNode, formula: Formula, cells: CellValues): string {
  const { decimal } = formula
  /** Item do intervalo em cálculo. Um trecho com intervalo é calculado uma vez para cada item. */
  let item: number | undefined

  const toText = (value: Value): string => {
    if (typeof value === 'number') return String(value).replace('.', decimal)
    if (typeof value === 'boolean') return (value ? 'true' : 'false').toUpperCase()
    return value
  }
  const toNumber = (value: Value): number => {
    if (typeof value === 'number') return value
    if (typeof value === 'boolean') return value ? 1 : 0
    const number = readNumber(value, decimal)
    if (number === null) throw new ExcelValueError(`"${value}" não é um número`)
    return number
  }
  const isTrue = (value: Value) => (typeof value === 'boolean' ? value : toNumber(value) !== 0)

  const visit = (current: FormulaNode): Value => {
    switch (current.type) {
      case 'text':
      case 'number':
      case 'boolean':
        return current.value
      case 'blank':
        return ''
      case 'cell':
        if (!(current.name in cells)) throw new UnsupportedError(`sem valor para ${current.name}`)
        return cells[current.name]
      case 'range':
        if (item === undefined) throw new UnsupportedError('um intervalo de células')
        if (!(current.name in cells)) throw new UnsupportedError(`sem valor para ${current.name}`)
        return readItems(cells[current.name])[item] ?? ''
      case 'negative':
        return -toNumber(visit(current.value))
      case 'percent':
        return toNumber(visit(current.value)) / 100
      case 'binary':
        return calculate(current.operator, visit(current.left), visit(current.right))
      case 'call':
        if (!current.fn) throw new UnsupportedError(`a função ${current.name}`)
        return call(current.fn, current.args)
    }
  }

  const calculate = (operator: Operator, left: Value, right: Value): Value => {
    if (operator === '&') return toText(left) + toText(right)
    if (['=', '<>', '<', '>', '<=', '>='].includes(operator)) {
      const order = compare(left, right, decimal)
      if (operator === '=') return order === 0
      if (operator === '<>') return order !== 0
      if (operator === '<') return order < 0
      if (operator === '>') return order > 0
      return operator === '<=' ? order <= 0 : order >= 0
    }
    const [a, b] = [toNumber(left), toNumber(right)]
    if (operator === '+') return a + b
    if (operator === '-') return a - b
    if (operator === '*') return a * b
    if (operator === '^') return a ** b
    if (b === 0) throw new ExcelValueError('há uma divisão por zero')
    return a / b
  }

  /** Os valores de um argumento: um, ou um para cada célula do intervalo. */
  const visitAll = (node: FormulaNode): Value[] => {
    const sizes = rangesOf(node).map((name) => readItems(cells[name] ?? '').length)
    if (!sizes.length) return [visit(node)]
    const outer = item
    try {
      return Array.from({ length: Math.max(...sizes) }, (_, index) => {
        item = index
        return visit(node)
      })
    } finally {
      item = outer
    }
  }

  const call = (fn: ExcelFunction, args: FormulaNode[]): Value => {
    const value = (index: number): Value => {
      if (!args[index]) throw new UnsupportedError(`${fn} com argumentos faltando`)
      return visit(args[index])
    }
    const text = (index: number) => toText(value(index))
    const number = (index: number, missing = 1) => (args[index] ? toNumber(value(index)) : missing)

    switch (fn) {
      case 'SUBSTITUTE':
        return substitute(text(0), text(1), text(2), args[3] ? number(3) : 0)
      case 'TEXT':
        return formatText(value(0), text(1), decimal)
      case 'VALUE':
        return toNumber(value(0))
      case 'TRIM':
        return text(0).trim().replace(/ +/g, ' ')
      case 'CLEAN':
        // eslint-disable-next-line no-control-regex
        return text(0).replace(/[\x00-\x1f]/g, '')
      case 'UPPER':
        return text(0).toUpperCase()
      case 'LOWER':
        return text(0).toLowerCase()
      case 'LEFT':
        return text(0).slice(0, number(1))
      case 'RIGHT': {
        const size = number(1)
        return size > 0 ? text(0).slice(-size) : ''
      }
      case 'MID':
        return text(0).slice(number(1) - 1, number(1) - 1 + number(2))
      case 'LEN':
        return text(0).length
      case 'CONCATENATE':
      case 'CONCAT':
        return args.map((_, index) => text(index)).join('')
      case 'CHAR':
        return String.fromCharCode(number(0))
      case 'REPT':
        return text(0).repeat(Math.max(0, Math.trunc(number(1))))
      case 'TEXTJOIN': {
        const skipsEmpty = isTrue(value(1))
        const items = args.slice(2).flatMap(visitAll).map(toText)
        return items.filter((text) => text || !skipsEmpty).join(text(0))
      }
      case 'SUMPRODUCT':
        if (args.length !== 1) throw new UnsupportedError('SUMPRODUCT com mais de um argumento')
        return visitAll(args[0]).reduce<number>((total, part) => total + toNumber(part), 0)
      case 'ROW': {
        const [cell] = args
        const first = cell && 'name' in cell ? /\d+/.exec(cell.name.replace(/^.*!/, '')) : null
        if (!first) throw new UnsupportedError('ROW sem uma célula')
        return Number(first[0]) + (cell.type === 'range' ? (item ?? 0) : 0)
      }
      case 'INDEX':
        // INDEX(...;0;0) devolve o intervalo inteiro. Escolher uma célula não é calculado.
        if (number(1, 0) || number(2, 0)) throw new UnsupportedError('INDEX com linha ou coluna')
        return value(0)
      case 'IF':
        return isTrue(value(0)) ? value(1) : args[2] ? value(2) : false
      case 'IFERROR':
        try {
          return value(0)
        } catch (error) {
          if (error instanceof ExcelValueError) return value(1)
          throw error
        }
      case 'AND':
        return args.every((_, index) => isTrue(value(index)))
      case 'OR':
        return args.some((_, index) => isTrue(value(index)))
      case 'NOT':
        return !isTrue(value(0))
      case 'ISBLANK':
        return value(0) === ''
      case 'YEAR':
        return toDate(toNumber(value(0))).getUTCFullYear()
      case 'MONTH':
        return toDate(toNumber(value(0))).getUTCMonth() + 1
      case 'DAY':
        return toDate(toNumber(value(0))).getUTCDate()
      case 'ROUND': {
        const factor = 10 ** number(1, 0)
        return Math.round(number(0) * factor) / factor
      }
      case 'INT':
        return Math.floor(number(0))
      case 'ABS':
        return Math.abs(number(0))
    }
  }

  return toText(visit(node))
}

/* ---------- Números e datas ---------- */

const DAY = 86_400_000
/** Dia zero do calendário do Excel. */
const EPOCH = Date.UTC(1899, 11, 30)

const toDate = (serial: number) => new Date(EPOCH + Math.floor(serial) * DAY)

/** Lê 12,5, 1.250,00, 12.5, 31/12/2026 e 2026-12-31. Datas viram o número de série do Excel. */
function readNumber(text: string, decimal: string): number | null {
  const clean = text.trim()
  const date = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(clean)
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(clean)
  const [year, month, day] = date ? [date[3], date[2], date[1]] : iso ? iso.slice(1) : []
  if (year) {
    const time = Date.UTC(Number(year), Number(month) - 1, Number(day))
    return new Date(time).getUTCMonth() === Number(month) - 1 ? (time - EPOCH) / DAY : null
  }
  const isPlain = /^[+-]?\d+(\.\d+)?$/.test(clean)
  const isBrazilian = /^[+-]?(\d+|\d{1,3}(\.\d{3})+)(,\d+)?$/.test(clean)
  // "1.250" serve nos dois jeitos: vale o do Excel de quem escreveu a fórmula.
  if (isBrazilian && (decimal === ',' || !isPlain)) return Number(clean.replaceAll('.', '').replace(',', '.'))
  return isPlain ? Number(clean) : null
}

function compare(left: Value, right: Value, decimal: string): number {
  if (typeof left === 'number' || typeof right === 'number') {
    const [a, b] = [left, right].map((value) => (typeof value === 'string' ? readNumber(value, decimal) : Number(value)))
    if (a !== null && b !== null) return a - b
  }
  return String(left).localeCompare(String(right), 'pt-BR', { sensitivity: 'accent' })
}

function substitute(text: string, from: string, to: string, occurrence: number): string {
  if (!from) return text
  if (!occurrence) return text.replaceAll(from, to)
  let count = 0
  return text.replaceAll(from, (found) => (++count === occurrence ? to : found))
}

/** Função TEXT: zeros à esquerda, casas decimais e datas. Outros formatos não são calculados. */
function formatText(value: Value, format: string, decimal: string): string {
  if (format === '@') return String(value)
  const number = typeof value === 'string' ? readNumber(value, decimal) : Number(value)
  if (number === null) return String(value) // como no Excel: um texto passa sem mudança

  const sign = number < 0 ? '-' : ''
  if (/^0+$/.test(format)) return sign + String(Math.round(Math.abs(number))).padStart(format.length, '0')

  const decimals = new RegExp(`^(?:#[.,]##)?(0+)\\${decimal}(0+)$`).exec(format)
  if (decimals) {
    const [integer, fraction] = Math.abs(number).toFixed(decimals[2].length).split('.')
    const padded = integer.padStart(decimals[1].length, '0')
    const thousands = decimal === ',' ? '.' : ','
    const grouped = format.startsWith('#') ? padded.replace(/\B(?=(\d{3})+$)/g, thousands) : padded
    return sign + grouped + decimal + fraction
  }

  if (/^(?:[dmya]+|[\s/.-])+$/i.test(format) && /[dya]/i.test(format)) {
    const date = toDate(number)
    const parts: Record<string, number> = {
      d: date.getUTCDate(),
      m: date.getUTCMonth() + 1,
      y: date.getUTCFullYear(),
      a: date.getUTCFullYear(),
    }
    return format.replace(/d+|m+|y+|a+/gi, (token) => {
      const part = parts[token[0].toLowerCase()]
      if (/^[ya]/i.test(token)) return token.length > 2 ? String(part) : String(part % 100).padStart(2, '0')
      if (token.length > 2) throw new UnsupportedError(`o formato "${format}"`)
      return String(part).padStart(token.length, '0')
    })
  }
  throw new UnsupportedError(`o formato "${format}"`)
}
