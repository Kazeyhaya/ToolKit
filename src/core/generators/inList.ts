import { DIALECTS } from '../dialects'
import type { Settings, SortOrder } from '../settings'
import {
  buildInCondition,
  checkCodeSize,
  checkIdentifier,
  checkUnquoted,
  createKeyword,
  effectiveInLimit,
  formatCode,
  formatIdentifier,
  toLiteral,
} from '../sql'
import { plural, sample } from '../text'
import type { GenerationResult, Issue, Token } from '../types'
import { parseCodes, type ParsedCodes } from './parseCodes'

/** Marcadores usados quando o SQL exige um nome que não foi informado. */
const FALLBACK_COLUMN = 'coluna'
const FALLBACK_TABLE = 'tabela'

/** Modo "Lista para IN": transforma códigos colados em uma condição IN. */
export function generateInList(input: string, settings: Settings): GenerationResult {
  const { codes: codeSettings, database, in: options } = settings
  const dialect = DIALECTS[database.dialect]

  const parsed = parseCodes(input, options)
  const issues = describeDiscarded(parsed)

  const codes = parsed.codes.map((token) => formatCode(token.value, codeSettings))
  const unique = codeSettings.dedupe ? [...new Set(codes)] : codes
  if (!unique.length) {
    const notFound: Issue = { level: 'error', message: 'Nenhum código encontrado.' }
    return { sql: '', stats: [], issues: [notFound, ...issues] }
  }

  const items = sortCodes(unique, options.order)
  issues.push(...checkCodeSize(items, codeSettings.size))
  if (!codeSettings.quote) issues.push(...checkUnquoted(items))

  const maxPerIn = effectiveInLimit(options.maxPerIn, dialect)
  const isSplit = maxPerIn > 0 && items.length > maxPerIn
  const needsColumn = options.wrapper !== 'none' || isSplit

  // A coluna digitada tem prioridade sobre o cabeçalho colado.
  const column = resolveName({
    name: options.column.trim() || parsed.header,
    label: 'A coluna',
    fallback: needsColumn ? FALLBACK_COLUMN : '',
    settings,
    issues,
  })
  const condition = buildInCondition(
    column,
    items.map((code) => toLiteral(code, codeSettings.quote, dialect)),
    { ...options, maxPerIn, keyword: createKeyword(options.keywordCase) },
  )

  const stats = [plural(items.length, 'código', 'códigos')]
  const duplicates = codes.length - unique.length
  if (duplicates) stats.push(plural(duplicates, 'duplicado removido', 'duplicados removidos'))
  if (parsed.header) stats.push(`Cabeçalho: ${parsed.header}`)
  if (isSplit) stats.push(`${Math.ceil(items.length / maxPerIn)} blocos de até ${maxPerIn}`)

  return { sql: wrapCondition(condition, settings, issues), stats, issues }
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
    label: 'A tabela',
    fallback: FALLBACK_TABLE,
    settings,
    issues,
  })
  return [
    `${keyword('SELECT')} ${columns.trim() || '*'}`,
    `${keyword('FROM')} ${tableName}`,
    `${keyword('WHERE')} ${condition}${semicolon ? ';' : ''}`,
  ].join('\n')
}

interface NameRequest {
  name: string
  label: string
  fallback: string
  settings: Settings
  issues: Issue[]
}

/** Formata um nome de coluna ou tabela; se estiver vazio, usa o marcador e avisa. */
function resolveName({ name, label, fallback, settings, issues }: NameRequest): string {
  const { dialect, quoteIdentifiers } = settings.database
  if (name) issues.push(...checkIdentifier(label, name, quoteIdentifiers))
  else if (fallback) {
    issues.push({
      level: 'warning',
      message: `${label} não foi informada. "${fallback}" é só um marcador: troque antes de executar.`,
    })
  }
  return formatIdentifier(name || fallback, dialect, quoteIdentifiers)
}

function describeDiscarded({ ignored, scientific }: ParsedCodes): Issue[] {
  const issues: Issue[] = []
  if (scientific.length) {
    issues.push({
      level: 'error',
      message: `O Excel abreviou estes números e os dígitos se perderam: ${sample(values(scientific))}. Mude o formato da coluna para Número ou Texto e copie de novo.`,
      lines: lines(scientific),
    })
  }
  if (ignored.length) {
    issues.push({
      level: 'warning',
      message: `${plural(ignored.length, 'item ignorado', 'itens ignorados')} por não ser só número: ${sample(values(ignored))}`,
      lines: lines(ignored),
    })
  }
  return issues
}

const values = (tokens: Token[]) => tokens.map((token) => token.value)
const lines = (tokens: Token[]) => [...new Set(tokens.map((token) => token.line))]

function sortCodes(codes: string[], order: SortOrder): string[] {
  if (order === 'original') return codes
  const { compare } = new Intl.Collator('pt-BR', { numeric: true })
  return [...codes].sort(order === 'asc' ? compare : (a, b) => compare(b, a))
}
