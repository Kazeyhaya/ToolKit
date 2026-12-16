import { DIALECTS } from '../dialects'
import { applyNaming, type NameKind } from '../naming'
import { DEFAULT_SETTINGS, type Settings } from '../settings'
import {
  buildInCondition,
  checkIdentifier,
  createKeyword,
  effectiveInLimit,
  formatIdentifier,
  toLiteral,
} from '../sql'
import { chunk } from '../text'
import type { Issue, PairRow } from '../types'

/** Marcador usado enquanto o campo do valor não é informado. */
const FALLBACK_FIELD = 'campo'

/** Máximo de linhas em cada VALUES. */
const MAX_VALUES_ROWS = 1000

/** Nomes da lista temporária do JOIN. Pouco comuns, para não coincidir com colunas da tabela. */
const VALUES_ALIAS = { table: 'novos', key: 'codigo_lido', value: 'valor_novo' }

export interface UpdateScript {
  sql: string
  /** Quantidade de comandos UPDATE. */
  updates: number
  previewSql: string
  blocked?: string
  issues: Issue[]
}

/** Monta o texto do script de UPDATE a partir de linhas já validadas. */
export function buildUpdateScript(
  rows: PairRow[],
  { codes, database, naming, update: options }: Settings,
): UpdateScript {
  const dialect = DIALECTS[database.dialect]
  const keyword = createKeyword(options.keywordCase)
  const end = options.semicolon ? ';' : ''
  const issues: Issue[] = []

  /* Nomes e valores */

  type NameSetting = 'table' | 'ncmField' | 'valueField' | 'keyField'
  const resolveName = (kind: NameKind, name: NameSetting) => {
    const label = kind === 'table' ? 'A tabela' : 'O campo'
    const typed = options[name].trim() || DEFAULT_SETTINGS.update[name] || FALLBACK_FIELD
    const value = applyNaming(kind, typed, naming)
    issues.push(...checkIdentifier(label, value, database.quoteIdentifiers))
    return formatIdentifier(value, database.dialect, database.quoteIdentifiers)
  }
  const table = resolveName('table', 'table')
  const field = resolveName('column', options.source === 'ncm' ? 'ncmField' : 'valueField')
  const keyField = resolveName('column', 'keyField')

  const isFieldMissing = options.source === 'columns' && !options.valueField.trim()
  if (isFieldMissing) {
    issues.push({
      level: 'error',
      message: `Falta dizer qual campo atualizar. Preencha "Campo do valor" em Destino; "${field}" é só um marcador.`,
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

  const updateWithJoin = (group: PairRow[]) => {
    const { table: list, key, value } = VALUES_ALIAS
    const pairs = group.map((row) => `  (${keyLiteral(row)}, ${valueLiteral(row)})`)
    return [
      `${keyword('UPDATE')} ${table}`,
      `${keyword('SET')} ${field} = ${list}.${value}${setSuffix}`,
      `${keyword('FROM')} ${table}`,
      `${keyword('JOIN')} (${keyword('VALUES')}`,
      pairs.join(',\n'),
      `) ${list} (${key}, ${value}) ${keyword('ON')} ${table}.${keyField} = ${list}.${key}`,
      ...(extraWhere ? [`${keyword('WHERE')} ${extraWhere}`] : []),
    ].join('\n') + end
  }

  const updateRow = (row: PairRow) =>
    [
      `${keyword('UPDATE')} ${table}`,
      `${keyword('SET')} ${field} = ${valueLiteral(row)}${setSuffix}`,
      `${keyword('WHERE')} ${keyField} = ${keyLiteral(row)}${whereSuffix}${end}`,
    ].join(options.style === 'multi' ? '\n' : ' ')

  /* Script */

  const buildUpdates = () => {
    if (options.style === 'case') return [updateWithCase()]
    if (options.style === 'join') return chunk(rows, MAX_VALUES_ROWS).map(updateWithJoin)
    return rows.map(updateRow)
  }
  const updates = buildUpdates()
  const statements = [
    ...(options.transaction && dialect.beginTransaction ? [keyword(dialect.beginTransaction) + end] : []),
    ...(options.previewSelect ? [previewSelect()] : []),
    ...updates,
  ]

  if (!options.semicolon && dialect.requiresSemicolon && statements.length > 1) {
    issues.push({
      level: 'error',
      message: `${dialect.label} exige ponto e vírgula entre os comandos.`,
    })
  }

  const separator = options.style === 'single' ? '\n' : '\n\n'
  const closing = options.transaction
    ? [
        '',
        '-- Confira o resultado e execute só uma destas linhas:',
        `-- ${keyword('ROLLBACK')}${end}`,
        `-- ${keyword('COMMIT')}${end}`,
      ]
    : []
  if (options.transaction) {
    issues.push({
      level: 'info',
      message: 'A transação fica aberta, e a tabela pode ficar bloqueada, até você executar ROLLBACK ou COMMIT.',
    })
  }
  return {
    sql: [statements.join(separator), ...closing].join('\n'),
    updates: updates.length,
    previewSql: previewSelect(),
    blocked: isFieldMissing ? 'Preencha o "Campo do valor" para copiar ou baixar.' : undefined,
    issues,
  }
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
