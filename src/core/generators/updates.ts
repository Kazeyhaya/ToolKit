import type { ConflictPolicy, Settings } from '../settings'
import { checkCodeSize, checkUnquoted, formatCode, isTooLong } from '../sql'
import { cleanInvisible, plural, sample } from '../text'
import type { GenerationResult, InputSummary, Issue, PairRow } from '../types'
import { parsePairs, type ParsedPairs } from './parsePairs'
import { describeInvisible, uniqueLines } from './readCodes'
import { resolveRows, type ResolvedRows } from './resolveRows'
import { buildUpdateScript } from './updateScript'

/** Modo "UPDATE por código": cada linha colada vira a atualização de um registro. */
export function generateUpdates(input: string, settings: Settings): GenerationResult {
  const { codes, update: options } = settings
  const isNcm = options.source === 'ncm'
  // Nestes formatos, um comando só atualiza muitos códigos.
  const isGrouped = options.style === 'case' || options.style === 'join'

  if (!isNcm && options.keyColumn === options.valueColumn) {
    return failure('A coluna do código e a coluna do valor precisam ser diferentes.')
  }

  if (options.style === 'join' && settings.database.dialect !== 'sqlserver') {
    return failure('O formato com JOIN + VALUES só funciona no SQL Server. Troque o banco ou o formato.')
  }

  const cleaned = cleanInvisible(input)
  const parsed = parsePairs(cleaned.text, options)
  const formatted: PairRow[] = []
  for (const row of parsed.rows) {
    const key = formatCode(row.key, codes)
    if (isTooLong(key, codes)) {
      parsed.rejected.push({ line: row.line, reason: `código com mais de ${codes.size} dígitos` })
    } else formatted.push({ ...row, key })
  }

  // Um comando agrupado aceita um único valor por código, então o conflito precisa ser resolvido.
  const policy = isGrouped && options.conflict === 'all' ? 'last' : options.conflict
  const resolved = resolveRows(formatted, policy, codes.dedupe || isGrouped)
  const { rows } = resolved
  const summary: InputSummary = {
    items: rows.length,
    noun: ['linha válida', 'linhas válidas'],
    duplicates: resolved.duplicates,
    invalid: parsed.rejected.length,
    invalidLines: uniqueLines(parsed.rejected),
  }

  const issues = [
    ...describeParsing(parsed),
    ...describeConflicts(resolved, policy),
    ...describeInvisible(cleaned.lines),
  ]
  if (!rows.length) {
    const message = `Nenhum par de código e ${isNcm ? 'NCM' : 'valor'} para gerar.`
    return { ...failure(message, issues), input: summary }
  }

  const keys = rows.map((row) => row.key)
  issues.push(...checkCodeSize(keys, codes.size))
  if (!codes.quote) {
    const ncms = isNcm ? rows.map((row) => row.value ?? '') : []
    issues.push(...checkUnquoted([...keys, ...ncms]))
  }

  const script = buildUpdateScript(rows, settings)
  issues.push(...script.issues)

  const updates = plural(script.updates, 'UPDATE', 'UPDATEs')
  const stats = [isGrouped ? `${updates} para ${plural(rows.length, 'código', 'códigos')}` : updates]
  if (parsed.headerLine) stats.push(`Linha ${parsed.headerLine} lida como cabeçalho`)
  return {
    sql: script.sql,
    previewSql: script.previewSql,
    blocked: script.blocked,
    stats,
    issues,
    input: summary,
  }
}

function describeParsing({ rejected, ambiguous, uneven }: ParsedPairs): Issue[] {
  const issues: Issue[] = []
  for (const [reason, group] of Map.groupBy(rejected, (item) => item.reason)) {
    issues.push({
      level: 'error',
      message: `${plural(group.length, 'linha ficou', 'linhas ficaram')} fora do script: ${reason}`,
      lines: group.map((item) => item.line),
    })
  }
  if (ambiguous.length) {
    issues.push({
      level: 'warning',
      message: 'Há mais de um código ou NCM possível na linha. Foi usado o primeiro',
      lines: ambiguous,
    })
  }
  if (uneven.length) {
    issues.push({
      level: 'warning',
      message: 'Há mais colunas que na primeira linha. Confira se o separador não faz parte do valor',
      lines: uneven,
    })
  }
  return issues
}

const CONFLICT_OUTCOME: Record<ConflictPolicy, string> = {
  all: 'Todos foram gerados e o último prevalece',
  first: 'Foi usado o primeiro valor',
  last: 'Foi usado o último valor',
  skip: 'Eles ficaram fora do script',
}

function describeConflicts({ conflicts }: ResolvedRows, policy: ConflictPolicy): Issue[] {
  if (!conflicts.length) return []
  const keys = sample(conflicts.map((conflict) => conflict.key))
  return [
    {
      level: 'warning',
      message: `${plural(conflicts.length, 'código', 'códigos')} com valores diferentes (${keys}). ${CONFLICT_OUTCOME[policy]}`,
      lines: conflicts.flatMap((conflict) => conflict.lines),
    },
  ]
}

const failure = (message: string, issues: Issue[] = []): GenerationResult => ({
  sql: '',
  stats: [],
  issues: [{ level: 'error', message }, ...issues],
})
