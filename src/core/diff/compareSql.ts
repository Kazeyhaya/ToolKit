import { generateFormatted } from '../generators/formatSql'
import type { Settings } from '../settings'
import { plural, splitLines } from '../text'
import type { Issue } from '../types'
import { diffLines, MAX_DIFF_LINES, type DiffOp } from './diffLines'

/** "Comparar SQL": o que mudou de um texto para o outro. */

export interface SqlDiffOptions {
  /** Organiza os dois com o formatador antes: espaços e quebras de linha deixam de contar. */
  organize: boolean
  ignoreCase: boolean
  /** Mostra só as mudanças, com algumas linhas em volta. */
  onlyChanges: boolean
}

export const DEFAULT_SQL_DIFF_OPTIONS: SqlDiffOptions = { organize: true, ignoreCase: true, onlyChanges: false }

export interface SqlDiff {
  /** Uma linha por linha comparada: "  " igual, "- " só no A, "+ " só no B. */
  text: string
  /** Linhas do resultado, para colorir. */
  removedLines: number[]
  addedLines: number[]
  stats: string[]
  issues: Issue[]
}

const CONTEXT = 2

/** Só para comparar: a linha sem espaços nas pontas e, se pedido, sem diferença de maiúsculas. */
const keyOf = (line: string, ignoreCase: boolean) => {
  const trimmed = line.trim().replace(/\s+/g, ' ')
  return ignoreCase ? trimmed.toLowerCase() : trimmed
}

export function compareSql(a: string, b: string, options: SqlDiffOptions, settings: Settings): SqlDiff {
  const empty: SqlDiff = { text: '', removedLines: [], addedLines: [], stats: [], issues: [] }
  if (!a.trim() || !b.trim()) return empty
  const prepare = (text: string) => (options.organize ? generateFormatted(text, settings).sql || text : text)
  const linesA = splitLines(prepare(a)).filter((line, i, all) => line.trim() || i < all.length - 1)
  const linesB = splitLines(prepare(b)).filter((line, i, all) => line.trim() || i < all.length - 1)
  if (linesA.length + linesB.length > MAX_DIFF_LINES) {
    return { ...empty, issues: [{ level: 'error', message: `Os textos passam de ${MAX_DIFF_LINES.toLocaleString('pt-BR')} linhas juntos: grande demais para comparar aqui.` }] }
  }

  const ops = diffLines(linesA, linesB, (x, y) => keyOf(x, options.ignoreCase) === keyOf(y, options.ignoreCase))
  const removed = ops.filter(({ kind }) => kind === 'removed').length
  const added = ops.filter(({ kind }) => kind === 'added').length
  const shown = options.onlyChanges ? withContext(ops) : ops

  const removedLines: number[] = []
  const addedLines: number[] = []
  const text = shown.map((op, index) => {
    if (op === null) return '…'
    if (op.kind === 'removed') removedLines.push(index + 1)
    if (op.kind === 'added') addedLines.push(index + 1)
    return `${op.kind === 'removed' ? '-' : op.kind === 'added' ? '+' : ' '} ${op.text}`
  })

  const issues: Issue[] = []
  if (!removed && !added) {
    const rawSame = a.trim() === b.trim()
    issues.push({
      level: 'success',
      message: rawSame
        ? 'Os dois textos são iguais.'
        : options.organize
          ? 'Iguais no conteúdo: só mudam espaços, quebras de linha ou maiúsculas.'
          : 'Iguais, a não ser por espaços nas pontas das linhas ou maiúsculas.',
    })
  }
  return {
    text: text.join('\n'),
    removedLines,
    addedLines,
    stats: [plural(removed, 'linha só no A', 'linhas só no A'), plural(added, 'linha só no B', 'linhas só no B')],
    issues,
  }
}

/** As mudanças e as linhas em volta; null marca um trecho igual que ficou escondido. */
function withContext(ops: DiffOp[]): (DiffOp | null)[] {
  const keep = ops.map(() => false)
  ops.forEach((op, index) => {
    if (op.kind === 'same') return
    for (let i = Math.max(0, index - CONTEXT); i <= Math.min(ops.length - 1, index + CONTEXT); i++) keep[i] = true
  })
  const result: (DiffOp | null)[] = []
  ops.forEach((op, index) => {
    if (keep[index]) result.push(op)
    else if (result.at(-1) !== null) result.push(null)
  })
  return result
}
