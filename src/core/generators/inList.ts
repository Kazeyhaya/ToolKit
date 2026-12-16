import { DIALECTS } from '../dialects'
import { applyNaming, applyNamingToList, type NameKind } from '../naming'
import type { Settings } from '../settings'
import {
  buildInCondition,
  checkIdentifier,
  checkUnquoted,
  createKeyword,
  effectiveInLimit,
  formatIdentifier,
  toLiteral,
} from '../sql'
import type { GenerationResult, Issue } from '../types'
import { readCodes, sortCodes } from './readCodes'

/** Marcadores usados quando o SQL exige um nome que não foi informado. */
const FALLBACK_COLUMN = 'coluna'
const FALLBACK_TABLE = 'tabela'

/** Modo "Lista para IN": transforma códigos colados em uma condição IN. */
export function generateInList(input: string, settings: Settings): GenerationResult {
  const { codes: codeSettings, database, in: options } = settings
  const dialect = DIALECTS[database.dialect]

  const list = readCodes(input, options, codeSettings)
  const { issues } = list
  if (!list.codes.length) {
    const notFound: Issue = { level: 'error', message: 'Nenhum código válido encontrado.' }
    return { sql: '', stats: [], issues: [notFound, ...issues], input: list.input }
  }

  const items = sortCodes(list.codes, options.order)
  if (!codeSettings.quote) issues.push(...checkUnquoted(items))

  const maxPerIn = effectiveInLimit(options.splitBlocks ? options.maxPerIn : 0, dialect)
  const isSplit = maxPerIn > 0 && items.length > maxPerIn
  const needsColumn = options.wrapper !== 'none' || isSplit

  // A coluna digitada tem prioridade sobre o cabeçalho colado.
  const column = resolveName({
    name: options.column.trim() || list.header,
    kind: 'column',
    fallback: needsColumn ? FALLBACK_COLUMN : '',
    settings,
    issues,
  })
  const condition = buildInCondition(
    column,
    items.map((code) => toLiteral(code, codeSettings.quote, dialect)),
    { ...options, maxPerIn, keyword: createKeyword(options.keywordCase) },
  )

  const stats: string[] = []
  if (list.header) stats.push(`Nome da coluna: ${list.header}`)
  if (isSplit) stats.push(`${Math.ceil(items.length / maxPerIn)} blocos de até ${maxPerIn}`)

  return { sql: wrapCondition(condition, settings, issues), stats, issues, input: list.input }
}

/** Acrescenta o que vem antes do IN: nada, WHERE, AND ou um SELECT completo. */
function wrapCondition(condition: string, settings: Settings, issues: Issue[]): string {
  const { wrapper, table, columns, semicolon, keywordCase } = settings.in
  const keyword = createKeyword(keywordCase)
  if (wrapper === 'none') return condition
  if (wrapper === 'and') return `${keyword('AND')} ${condition}`
  if (wrapper === 'where') return `${keyword('WHERE')} ${condition}`

  const tableName = resolveName({
    name: table.trim(),
    kind: 'table',
    fallback: FALLBACK_TABLE,
    settings,
    issues,
  })
  return [
    `${keyword('SELECT')} ${applyNamingToList(columns.trim() || '*', settings.naming)}`,
    `${keyword('FROM')} ${tableName}`,
    `${keyword('WHERE')} ${condition}${semicolon ? ';' : ''}`,
  ].join('\n')
}

const NAME_LABELS: Record<NameKind, string> = { table: 'A tabela', column: 'A coluna' }

interface NameRequest {
  kind: NameKind
  name: string
  fallback: string
  settings: Settings
  issues: Issue[]
}

/** Formata um nome de coluna ou tabela; se estiver vazio, usa o marcador e avisa. */
function resolveName({ kind, name, fallback, settings, issues }: NameRequest): string {
  const { dialect, quoteIdentifiers } = settings.database
  const label = NAME_LABELS[kind]
  const fullName = applyNaming(kind, name || fallback, settings.naming)
  if (name) issues.push(...checkIdentifier(label, fullName, quoteIdentifiers))
  else if (fallback) {
    issues.push({
      level: 'warning',
      message: `${label} não foi informada. "${fullName}" é só um marcador: troque antes de executar.`,
    })
  }
  return formatIdentifier(fullName, dialect, quoteIdentifiers)
}
