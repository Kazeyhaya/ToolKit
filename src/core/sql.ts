import { DIALECTS, type Dialect, type DialectId } from './dialects'
import type { CodeSettings, KeywordCase } from './settings'
import { chunk, plural, sample } from './text'
import type { Issue } from './types'

/** Blocos básicos de SQL usados pelos geradores. */

export type Keyword = (word: string) => string

export const createKeyword =
  (keywordCase: KeywordCase): Keyword =>
  (word) =>
    keywordCase === 'upper' ? word.toUpperCase() : word.toLowerCase()

/* ---------- Códigos ---------- */

/** Aplica a regra de zeros. Códigos com letras nunca são alterados. */
export function formatCode(code: string, { zeros, addedZeros, size }: CodeSettings): string {
  if (!/^\d+$/.test(code)) return code
  if (zeros === 'pad') return code.padStart(size, '0')
  if (zeros === 'add') return '0'.repeat(addedZeros) + code
  if (zeros === 'strip') return code.replace(/^0+(?=\d)/, '')
  return code
}

/** Passa do tamanho definido, sem contar os zeros adicionados de propósito. */
const exceedsSize = (formattedCode: string, { zeros, addedZeros, size }: CodeSettings) => {
  const added = zeros === 'add' && /^\d+$/.test(formattedCode) ? addedZeros : 0
  return size > 0 && formattedCode.length - added > size
}

/** Um código numérico maior que o tamanho definido não existe na base. */
export const isTooLong = (formattedCode: string, settings: CodeSettings) =>
  /^\d+$/.test(formattedCode) && exceedsSize(formattedCode, settings)

export function checkCodeSize(codes: string[], settings: CodeSettings): Issue[] {
  const longer = [...new Set(codes.filter((code) => exceedsSize(code, settings)))]
  if (!longer.length) return []
  return [
    {
      level: 'warning',
      message: `${plural(longer.length, 'código', 'códigos')} com mais de ${settings.size} caracteres: ${sample(longer)}`,
    },
  ]
}

/* ---------- Valores ---------- */

export function toLiteral(value: string, quote: boolean, dialect: Dialect): string {
  if (!quote) return value
  const escaped = dialect.backslashEscapes ? value.replaceAll('\\', '\\\\') : value
  return `'${escaped.replaceAll("'", "''")}'`
}

/** Aponta valores que, sem aspas, quebram o SQL ou mudam de conteúdo. */
export function checkUnquoted(values: string[]): Issue[] {
  const issues: Issue[] = []
  const invalid = values.filter((value) => !/^-?\d+(\.\d+)?$/.test(value))
  if (invalid.length) {
    issues.push({
      level: 'error',
      message: `Sem aspas, estes valores geram SQL inválido: ${sample(invalid)}`,
    })
  }
  if (values.some((value) => /^0\d+$/.test(value))) {
    issues.push({
      level: 'warning',
      message: 'Sem aspas, o banco lê os códigos como número e descarta os zeros à esquerda.',
    })
  }
  return issues
}

/* ---------- Nomes de tabelas e colunas ---------- */

const QUOTED_PART = /^(\[.*\]|".*"|`.*`)$/
const PLAIN_PART = /^[\p{L}_#@][\p{L}\d_$#@]*$/u

export function formatIdentifier(name: string, dialectId: DialectId, quote: boolean): string {
  if (!quote) return name
  const [open, close] = DIALECTS[dialectId].identifierQuotes
  return name
    .split('.')
    .map((part) =>
      QUOTED_PART.test(part) || !part ? part : open + part.replaceAll(close, close + close) + close,
    )
    .join('.')
}

export function checkIdentifier(label: string, name: string, quoted: boolean): Issue[] {
  if (quoted) return []
  // Parte vazia é válida: banco..tabela, no SQL Server.
  const isValid = name
    .split('.')
    .every((part) => !part || QUOTED_PART.test(part) || PLAIN_PART.test(part))
  if (isValid) return []
  return [
    {
      level: 'warning',
      message: `${label} "${name}" tem caracteres fora do padrão. Confira o nome ou ative "Delimitar nomes".`,
    },
  ]
}

/* ---------- Condição IN ---------- */

export interface InConditionOptions {
  keyword: Keyword
  negate?: boolean
  perLine?: number
  indent?: number
  commaStart?: boolean
  maxPerIn?: number
}

/**
 * Monta `coluna IN (...)`. Quando passa de `maxPerIn`, divide em grupos unidos por
 * OR (ou AND no NOT IN), entre parênteses para não alterar o resto do WHERE.
 */
export function buildInCondition(
  column: string,
  literals: string[],
  options: InConditionOptions,
): string {
  const { keyword, negate = false, maxPerIn = 0 } = options
  const operator = keyword(negate ? 'NOT IN' : 'IN')
  const head = column ? `${column} ${operator}` : operator

  const groups = chunk(literals, maxPerIn).map(
    (group) => `${head} (\n${formatList(group, options)}\n)`,
  )
  if (groups.length === 1) return groups[0]
  return `(\n${groups.join(`\n${keyword(negate ? 'AND' : 'OR')} `)}\n)`
}

function formatList(
  literals: string[],
  { perLine = 10, indent = 0, commaStart = false }: InConditionOptions,
): string {
  const margin = ' '.repeat(indent)
  const lines = chunk(literals, perLine).map((line) => line.join(', '))
  return commaStart
    ? lines.map((line, i) => `${margin}${i ? ', ' : ''}${line}`).join('\n')
    : lines.map((line) => margin + line).join(',\n')
}

/** Menor limite entre o escolhido pelo usuário e o do banco (0 = sem limite). */
export function effectiveInLimit(chosen: number, dialect: Dialect): number {
  const limits = [chosen, dialect.maxInItems].filter((limit) => limit > 0)
  return limits.length ? Math.min(...limits) : 0
}
