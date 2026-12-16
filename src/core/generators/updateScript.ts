import { DIALECTS } from '../dialects'
import { DEFAULT_SETTINGS, type Settings } from '../settings'
import {
  buildInCondition,
  checkIdentifier,
  createKeyword,
  effectiveInLimit,
  formatIdentifier,
  toLiteral,
} from '../sql'
import type { Issue, PairRow } from '../types'

/** Marcador usado enquanto o campo do valor não é informado. */
const FALLBACK_FIELD = 'campo'

/** Monta o texto do script de UPDATE a partir de linhas já validadas. */
export function buildUpdateScript(
  rows: PairRow[],
  { codes, database, update: options }: Settings,
): { sql: string; issues: Issue[] } {
  const dialect = DIALECTS[database.dialect]
  const keyword = createKeyword(options.keywordCase)
  const end = options.semicolon ? ';' : ''
  const issues: Issue[] = []

  /* Nomes e valores */

  const resolveName = (label: string, name: 'table' | 'ncmField' | 'valueField' | 'keyField') => {
    const value = options[name].trim() || DEFAULT_SETTINGS.update[name] || FALLBACK_FIELD
    issues.push(...checkIdentifier(label, value, database.quoteIdentifiers))
    return formatIdentifier(value, database.dialect, database.quoteIdentifiers)
  }
  const table = resolveName('A tabela', 'table')
  const field = resolveName('O campo', options.source === 'ncm' ? 'ncmField' : 'valueField')
  const keyField = resolveName('O campo', 'keyField')

  if (options.source === 'columns' && !options.valueField.trim()) {
    issues.push({
      level: 'error',
      message: `O campo do valor não foi informado. "${FALLBACK_FIELD}" é só um marcador: troque antes de executar.`,
    })
  }

  const keyLiteral = (row: PairRow) => toLiteral(row.key, codes.quote, dialect)
  const valueLiteral = ({ value }: PairRow) => {
    if (value === null) return keyword('NULL')
    if (options.source === 'ncm') return toLiteral(value, codes.quote, dialect)
    if (options.valueType === 'number') return value
    if (options.valueType === 'date') return dialect.dateLiteral(value)
    return toLiteral(value, true, dialect)
  }

  const extraSet = cleanExtraSet(options.extraSet)
  const extraWhere = cleanExtraWhere(options.extraWhere)
  const setSuffix = extraSet && `, ${extraSet}`
  const whereSuffix = extraWhere && ` ${keyword('AND')} ${extraWhere}`

  /* Comandos */

  const whereAllKeys = () => {
    const condition = buildInCondition(keyField, [...new Set(rows.map(keyLiteral))], {
      keyword,
      maxPerIn: effectiveInLimit(0, dialect),
    })
    return `${keyword('WHERE')} ${condition}${whereSuffix}${end}`
  }

  const previewSelect = () =>
    [
      `${keyword('SELECT')} ${keyField}, ${field}`,
      `${keyword('FROM')} ${table}`,
      whereAllKeys(),
    ].join('\n')

  const updateWithCase = () =>
    [
      `${keyword('UPDATE')} ${table}`,
      `${keyword('SET')} ${field} = ${keyword('CASE')} ${keyField}`,
      ...rows.map(
        (row) => `  ${keyword('WHEN')} ${keyLiteral(row)} ${keyword('THEN')} ${valueLiteral(row)}`,
      ),
      keyword('END') + setSuffix,
      whereAllKeys(),
    ].join('\n')

  const updateRow = (row: PairRow) =>
    [
      `${keyword('UPDATE')} ${table}`,
      `${keyword('SET')} ${field} = ${valueLiteral(row)}${setSuffix}`,
      `${keyword('WHERE')} ${keyField} = ${keyLiteral(row)}${whereSuffix}${end}`,
    ].join(options.style === 'multi' ? '\n' : ' ')

  /* Script */

  const hasTransaction = options.transaction !== 'none'
  const statements = [
    ...(hasTransaction && dialect.beginTransaction ? [keyword(dialect.beginTransaction) + end] : []),
    ...(options.previewSelect ? [previewSelect()] : []),
    ...(options.style === 'case' ? [updateWithCase()] : rows.map(updateRow)),
    ...(hasTransaction ? [keyword(options.transaction) + end] : []),
  ]

  if (!options.semicolon && dialect.requiresSemicolon && statements.length > 1) {
    issues.push({
      level: 'error',
      message: `${dialect.label} exige ponto e vírgula entre os comandos.`,
    })
  }
  return { sql: statements.join(options.style === 'single' ? '\n' : '\n\n'), issues }
}

/** Aceita "set a = 1," ou ", a = 1" e devolve "a = 1". */
const cleanExtraSet = (text: string) =>
  text
    .trim()
    .replace(/^set\s+/i, '')
    .replace(/^[,\s]+|[,;\s]+$/g, '')

/** Aceita "and x = 1" ou "where x = 1"; protege com parênteses quando há OR. */
function cleanExtraWhere(text: string): string {
  const condition = text
    .trim()
    .replace(/^(and|where)\s+/i, '')
    .replace(/[;\s]+$/, '')
  return /\bor\b/i.test(condition) ? `(${condition})` : condition
}
