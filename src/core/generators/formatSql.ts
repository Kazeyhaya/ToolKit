import {
  formatDialect,
  mysql,
  plsql,
  postgresql,
  sql as standardSql,
  transactsql,
  type DialectOptions,
} from 'sql-formatter'
import { DIALECTS, type DialectId } from '../dialects'
import type { FormatSettings, Settings } from '../settings'
import { plural, splitLines } from '../text'
import type { GenerationResult, InputSummary, Issue } from '../types'
import { restoreNames } from './restoreNames'
import { isSameSql } from './sqlIntegrity'

const GRAMMARS: Record<DialectId, DialectOptions> = {
  generic: standardSql,
  sqlserver: transactsql,
  postgres: postgresql,
  mysql,
  oracle: plsql,
}

/** Com "Padrão SQL" escolhido, tenta cada banco até um conseguir ler o SQL. */
const DETECTION_ORDER: DialectId[] = ['generic', 'sqlserver', 'postgres', 'mysql', 'oracle']

/** BEGIN que abre um bloco de código, e não uma transação. */
const PROCEDURAL_BLOCK = /\bbegin\b(?!\s*(?:tran|work\b|;|$))/i
const PROCEDURAL_NOTICE: Issue = {
  level: 'info',
  message: 'Blocos com BEGIN e END saem com recuo simplificado. O conteúdo deles não mudou.',
}

/** Modo "Formatar SQL": organiza um SQL pronto sem mudar o que ele faz. */
export function generateFormatted(input: string, settings: Settings): GenerationResult {
  const { dialect } = settings.database
  const candidates = dialect === 'generic' ? DETECTION_ORDER : [dialect]
  const batches = splitBatches(input)

  const failures: Failure[] = []
  for (const candidate of candidates) {
    const attempt = formatBatches(batches, candidate, settings.format)
    if ('sql' in attempt) {
      return {
        sql: attempt.sql,
        stats: [plural(splitLines(attempt.sql).length, 'linha', 'linhas')],
        issues: PROCEDURAL_BLOCK.test(input) ? [PROCEDURAL_NOTICE] : [],
        input: summarize(input),
      }
    }
    failures.push(attempt)
  }
  const issue = describeFailure(failures, dialect)
  return { sql: '', stats: [], issues: [issue], input: summarize(input, issue.lines) }
}

const summarize = (input: string, invalidLines: number[] = []): InputSummary => ({
  items: splitLines(input.trimEnd()).length,
  noun: ['linha', 'linhas'],
  duplicates: null,
  invalid: invalidLines.length,
  invalidLines,
})

/* ---------- Lotes ---------- */

interface Batch {
  sql: string
  /** Linha em que o lote começa no texto colado. */
  line: number
  /** Separador que vem depois do lote. */
  separator: string
}

/** GO (SQL Server) e / (Oracle) precisam continuar sozinhos na linha. */
function splitBatches(input: string): Batch[] {
  const batches: Batch[] = []
  let current: string[] = []
  let start = 1
  splitLines(input).forEach((text, index) => {
    if (/^\s*(go(\s+\d+)?|\/)\s*$/i.test(text)) {
      batches.push({ sql: current.join('\n'), line: start, separator: text.trim() })
      current = []
      start = index + 2
    } else {
      current.push(text)
    }
  })
  batches.push({ sql: current.join('\n'), line: start, separator: '' })
  return batches
}

/* ---------- Formatação ---------- */

interface Failure {
  /** "changed": a biblioteca leu o SQL, mas o resultado não seria equivalente. */
  reason: 'syntax' | 'changed'
  line?: number
  column?: number
  near?: string
}

function formatBatches(
  batches: Batch[],
  dialect: DialectId,
  options: FormatSettings,
): { sql: string } | Failure {
  const parts: string[] = []
  for (const batch of batches) {
    if (batch.sql.trim()) {
      try {
        const { backslashEscapes } = DIALECTS[dialect]
        const formatted = runFormatter(batch.sql, dialect, options)
        if (!isSameSql(batch.sql, formatted, backslashEscapes)) return { reason: 'changed' }
        parts.push(restoreNames(batch.sql, formatted, backslashEscapes))
      } catch (error) {
        return readSyntaxError(error, batch.line)
      }
    }
    if (batch.separator) parts.push(batch.separator)
  }
  return { sql: parts.join('\n') }
}

const runFormatter = (sql: string, dialect: DialectId, options: FormatSettings) =>
  formatDialect(sql, {
    dialect: GRAMMARS[dialect],
    keywordCase: options.keywordCase,
    dataTypeCase: options.keywordCase,
    functionCase: options.functionCase,
    indentStyle: options.indentStyle,
    tabWidth: options.indent,
    useTabs: options.useTabs,
    logicalOperatorNewline: options.logicalOperator,
    linesBetweenQueries: options.linesBetween,
    expressionWidth: options.expressionWidth,
    // Parâmetros de aplicações: :cod, @cod, $1, ?, #{cod}, ${cod}, {0} e %s.
    paramTypes: {
      named: [':', '@'],
      numbered: ['$'],
      positional: dialect !== 'postgres', // no PostgreSQL, "?" é operador de JSON
      custom: [{ regex: String.raw`[#$]?\{[^{}]+\}` }, { regex: String.raw`%s\b` }],
    },
  })

/* ---------- Erros ---------- */

function readSyntaxError(error: unknown, firstLine: number): Failure {
  const message = error instanceof Error ? error.message : ''
  const position = /at line (\d+) column (\d+)/.exec(message)
  const near = /Unexpected "([\s\S]*?)" at line/.exec(message) ?? /at token: (\S+) at line/.exec(message)
  return {
    reason: 'syntax',
    line: position ? Number(position[1]) + firstLine - 1 : undefined,
    column: position ? Number(position[2]) : undefined,
    near: near?.[1].split('\n')[0],
  }
}

function describeFailure(failures: Failure[], dialect: DialectId): Issue {
  const changed = failures.find((failure) => failure.reason === 'changed')
  const advice =
    dialect === 'generic'
      ? 'Escolha o banco nos parâmetros e tente de novo.'
      : `Confira se o SQL é mesmo de ${DIALECTS[dialect].label}.`
  if (changed) {
    return {
      level: 'error',
      message: `A formatação mudaria o sentido deste SQL, então nada foi gerado. ${advice}`,
    }
  }

  // O banco que leu mais longe antes de parar dá a pista mais útil.
  const [best] = failures.toSorted(
    (a, b) => (b.line ?? 0) - (a.line ?? 0) || (b.column ?? 0) - (a.column ?? 0),
  )
  const lines = best.line ? [best.line] : undefined
  if (best.near?.includes('EOF')) {
    return {
      level: 'error',
      message: 'O SQL termina antes do esperado. Confira se falta fechar algum parêntese ou CASE.',
      lines,
    }
  }
  const where = best.near ? ` perto de ${best.near}` : ''
  return {
    level: 'error',
    message: `Não consegui ler o SQL${where}. Confira aspas e parênteses. ${advice}`,
    lines,
  }
}
