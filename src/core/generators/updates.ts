import type { ConflictPolicy, Settings } from '../settings'
import { checkCodeSize, checkUnquoted, formatCode } from '../sql'
import { plural, sample } from '../text'
import type { GenerationResult, Issue } from '../types'
import { parsePairs, type ParsedPairs } from './parsePairs'
import { resolveRows, type ResolvedRows } from './resolveRows'
import { buildUpdateScript } from './updateScript'

/** Modo "UPDATE por código": cada linha colada vira a atualização de um registro. */
export function generateUpdates(input: string, settings: Settings): GenerationResult {
  const { codes, update: options } = settings
  const isNcm = options.source === 'ncm'
  const isCase = options.style === 'case'

  if (!isNcm && options.keyColumn === options.valueColumn) {
    return failure('A coluna do código e a coluna do valor precisam ser diferentes.')
  }

  const parsed = parsePairs(input, options)
  const formatted = parsed.rows.map((row) => ({ ...row, key: formatCode(row.key, codes) }))

  // O CASE aceita um único valor por código, então o conflito precisa ser resolvido.
  const policy = isCase && options.conflict === 'all' ? 'last' : options.conflict
  const resolved = resolveRows(formatted, policy, codes.dedupe || isCase)
  const { rows } = resolved

  const issues = [...describeParsing(parsed), ...describeConflicts(resolved, policy)]
  if (!rows.length) {
    return failure(`Nenhum par de código e ${isNcm ? 'NCM' : 'valor'} para gerar.`, issues)
  }

  const keys = rows.map((row) => row.key)
  issues.push(...checkCodeSize(keys, codes.size))
  if (!codes.quote) {
    const ncms = isNcm ? rows.map((row) => row.value ?? '') : []
    issues.push(...checkUnquoted([...keys, ...ncms]))
  }

  const script = buildUpdateScript(rows, settings)
  issues.push(...script.issues)

  const stats = [
    isCase
      ? `1 UPDATE para ${plural(rows.length, 'código', 'códigos')}`
      : plural(rows.length, 'UPDATE', 'UPDATEs'),
  ]
  if (resolved.duplicates) {
    stats.push(plural(resolved.duplicates, 'duplicado removido', 'duplicados removidos'))
  }
  if (parsed.headerLine) stats.push(`Linha ${parsed.headerLine} lida como cabeçalho`)
  return { sql: script.sql, stats, issues }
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
