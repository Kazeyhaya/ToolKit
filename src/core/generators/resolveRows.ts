import type { ConflictPolicy } from '../settings'
import type { PairRow } from '../types'

export interface ResolvedRows {
  rows: PairRow[]
  /** Linhas idênticas (mesmo código e mesmo valor) removidas. */
  duplicates: number
  /** Códigos que apareceram com valores diferentes, com as linhas envolvidas. */
  conflicts: { key: string; lines: number[] }[]
}

/** Resolve códigos repetidos: primeiro os valores divergentes, depois as repetições idênticas. */
export function resolveRows(
  rows: PairRow[],
  policy: ConflictPolicy,
  dedupe: boolean,
): ResolvedRows {
  const conflicts: ResolvedRows['conflicts'] = []
  const kept = new Set<PairRow>()
  let duplicates = 0

  for (const [key, group] of Map.groupBy(rows, (row) => row.key)) {
    const hasConflict = group.some((row) => row.value !== group[0].value)
    if (hasConflict) conflicts.push({ key, lines: group.map((row) => row.line) })

    const chosen = hasConflict ? applyPolicy(group, policy) : group
    // No conflito fica a última ocorrência, para o valor final seguir a ordem colada.
    const unique = dedupe ? uniqueByValue(chosen, hasConflict) : chosen
    duplicates += chosen.length - unique.length
    for (const row of unique) kept.add(row)
  }

  return { rows: rows.filter((row) => kept.has(row)), duplicates, conflicts }
}

function applyPolicy(group: PairRow[], policy: ConflictPolicy): PairRow[] {
  if (policy === 'first') return group.slice(0, 1)
  if (policy === 'last') return group.slice(-1)
  if (policy === 'skip') return []
  return group
}

function uniqueByValue(group: PairRow[], keepLast: boolean): PairRow[] {
  const byValue = new Map<string | null, PairRow>()
  for (const row of group) {
    if (keepLast || !byValue.has(row.value)) byValue.set(row.value, row)
  }
  return [...byValue.values()]
}
