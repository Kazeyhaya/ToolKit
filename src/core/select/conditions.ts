import { DIALECTS } from '../dialects'
import { parseDate, parseNumber } from '../generators/parseValues'
import type { Settings } from '../settings'
import { buildInCondition, checkCodeSize, checkUnquoted, formatCode, toLiteral } from '../sql'
import type { Issue } from '../types'
import type { Writer } from './buildSelect'
import { isLike, isList, kindOf, needsValue, type Operator, type SelectCondition } from './options'
import { splitValues } from './splitList'

/** Cada linha de "Condições" vira um pedaço do WHERE. */

export interface Built {
  /** Vazio enquanto a condição está incompleta. */
  sql: string
  issues: Issue[]
}

interface Context {
  ignoreCase: boolean
  writer: Writer
  settings: Settings
  /** Número da condição na tela, para os avisos. */
  position: number
}

const SYMBOLS: Partial<Record<Operator, string>> = { eq: '=', ne: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }

export function buildCondition(condition: SelectCondition, context: Context): Built {
  const { writer, settings, position } = context
  const { operator } = condition
  const fail = (message: string): Built => ({ sql: '', issues: [{ level: 'error', message: `Condição ${position}: ${message}` }] })

  const name = condition.column.trim()
  if (!name) return fail('escreva o nome da coluna.')
  const kind = kindOf(condition)
  const plain = writer.column(name)
  const trimmed = condition.trim ? writer.trim(plain) : plain
  const issues: Issue[] = []
  if (condition.trim && operator !== 'null' && operator !== 'notNull') {
    issues.push({ level: 'info', message: 'TRIM na condição impede o uso do índice: em tabelas grandes, a consulta pode demorar.' })
  }

  if (!needsValue(operator)) return { sql: buildEmptyCheck(operator, plain, trimmed, settings), issues }

  const ignoresCase = context.ignoreCase && kind === 'text'
  const upper = (sql: string) => (ignoresCase ? `UPPER(${sql})` : sql)
  const column = upper(trimmed)

  const texts = isList(operator)
    ? splitValues(condition.value, separatorsOf(condition))
    : [condition.value, ...(operator === 'between' ? [condition.valueTo] : [])].map((value) => cleanValue(value, kind))
  if (!texts.length || texts.some((value) => value === '')) {
    return fail(operator === 'between' ? 'preencha os dois valores.' : 'falta o valor. Para achar campos sem nada, use "está vazio".')
  }

  if (isLike(operator)) return { sql: `${column} LIKE ${upper(likePattern(texts[0], operator, settings))}${escapeClause(texts[0], settings)}`, issues }

  const read = readValues(texts, kind, context)
  if ('error' in read) return fail(read.error)
  issues.push(...read.issues)
  const literals = read.literals.map(upper)

  if (kind === 'number' && /(^|\.)["[`]?c_cod/i.test(plain)) {
    issues.push({
      level: 'warning',
      message: `Condição ${position}: ${name} parece guardar texto. Se for, troque Número por Código ou Texto, ou o PostgreSQL recusa a comparação.`,
    })
  }
  if (kind === 'date' && ['eq', 'lte', 'between'].includes(operator)) {
    issues.push({
      level: 'info',
      message: 'Se a coluna também guarda a hora, a data vale só até 00:00 do dia. Para incluir o dia todo, use "menor que" com o dia seguinte.',
    })
  }

  if (isList(operator)) {
    const { maxInItems } = DIALECTS[settings.database.dialect]
    const unique = settings.codes.dedupe || kind !== 'code' ? [...new Set(literals)] : literals
    return {
      sql: buildInCondition(column, unique, { keyword: (word) => word, negate: operator === 'notIn', maxPerIn: maxInItems }),
      issues,
    }
  }
  if (operator === 'between') return { sql: `${column} BETWEEN ${literals[0]} AND ${literals[1]}`, issues }
  return { sql: `${column} ${SYMBOLS[operator]} ${literals[0]}`, issues }
}

/* ---------- Vazio e nulo ---------- */

/** "Vazio" inclui o campo nulo e o texto sem nada. Para o Oracle, os dois são a mesma coisa. */
function buildEmptyCheck(operator: Operator, plain: string, trimmed: string, { database }: Settings): string {
  if (operator === 'null') return `${plain} IS NULL`
  if (operator === 'notNull') return `${plain} IS NOT NULL`
  if (database.dialect === 'oracle') return `${trimmed} IS ${operator === 'blank' ? '' : 'NOT '}NULL`
  return operator === 'blank' ? `(${plain} IS NULL OR ${trimmed} = '')` : `${trimmed} <> ''`
}

/* ---------- Valores ---------- */

/** Número com vírgula decimal só cabe em uma lista separada por ponto e vírgula. */
const separatorsOf = ({ kind, value }: SelectCondition) =>
  kind === 'number' && /[;\t\r\n]/.test(value) ? ';\t\r\n' : ',;\t\r\n'

/** Em texto, os espaços das pontas fazem parte do valor. Aspas em volta são sobra do SQL. */
export function cleanValue(value: string, kind: string): string {
  const quoted = /^\s*'((?:[^']|'')*)'\s*$/.exec(value)
  if (quoted && kind !== 'expression') return quoted[1].replaceAll("''", "'")
  return value.trim() === '' || kind !== 'text' ? value.trim() : value
}

export type Reading = { literals: string[]; issues: Issue[] } | { error: string }

export function readValues(values: string[], kind: string, { settings, writer }: Pick<Context, 'settings' | 'writer'>): Reading {
  const dialect = DIALECTS[settings.database.dialect]
  const { codes } = settings
  switch (kind) {
    case 'number':
      return readNumbers(values)
    case 'date': {
      const dates = values.map(parseDate)
      const invalid = values.find((_, index) => !dates[index])
      return invalid ? { error: `"${invalid}" não é uma data. Use 31/12/2026.` } : { literals: dates.map((date) => dialect.dateLiteral(date!)), issues: [] }
    }
    case 'code': {
      const formatted = values.map((value) => formatCode(value.trim(), codes))
      return {
        literals: formatted.map((code) => toLiteral(code, codes.quote, dialect)),
        issues: [...checkCodeSize(formatted, codes), ...(codes.quote ? [] : checkUnquoted(formatted))],
      }
    }
    case 'expression':
      return { literals: values.map(writer.column), issues: [] }
    default:
      return { literals: values.map((value) => toLiteral(value, true, dialect)), issues: [] }
  }
}

/** "10,5", "1.234,56" e "10.5" são aceitos. Texto em um campo de número quebraria o SQL. */
function readNumbers(values: string[]): Reading {
  const issues: Issue[] = []
  const literals: string[] = []
  for (const value of values) {
    const isPlain = /^-?\d+(\.\d+)?$/.test(value)
    const number = isPlain ? value : parseNumber(value, 'comma')
    if (number === null) return { error: `"${value}" não é um número. Se a coluna guarda texto, escolha Texto.` }
    if (/^-?\d{1,3}\.\d{3}$/.test(value)) {
      issues.push({ level: 'warning', message: `${value} foi lido com ponto decimal. Para mil, escreva ${value.replace('.', '')}.` })
    }
    if (/^0\d/.test(number)) {
      issues.push({ level: 'warning', message: `${value} como número perde os zeros à esquerda. Para código, escolha Código.` })
    }
    literals.push(number)
  }
  return { literals, issues }
}

/* ---------- LIKE ---------- */

const wildcardsOf = ({ database }: Settings) => (database.dialect === 'sqlserver' ? /[%_![]/g : /[%_!]/g)

/** A barra também precisa do ESCAPE: sozinha, ela já é especial no PostgreSQL e no MySQL. */
const needsEscape = (value: string, settings: Settings) => /\\/.test(value) || (value.replaceAll('!', '').search(wildcardsOf(settings)) >= 0)

function likePattern(value: string, operator: Operator, settings: Settings): string {
  const text = needsEscape(value, settings) ? value.replace(wildcardsOf(settings), '!$&') : value
  const pattern = `${operator === 'starts' ? '' : '%'}${text}${operator === 'ends' ? '' : '%'}`
  return toLiteral(pattern, true, DIALECTS[settings.database.dialect])
}

const escapeClause = (value: string, settings: Settings) => (needsEscape(value, settings) ? " ESCAPE '!'" : '')
