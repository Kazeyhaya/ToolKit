import { DIALECTS } from '../dialects'
import { generateFormatted } from '../generators/formatSql'
import type { Settings } from '../settings'
import { plural } from '../text'
import type { GenerationResult, Issue } from '../types'
import { buildSelect, buildWhere, checkNames, createWriter, unique, type Writer } from './buildSelect'
import { cleanValue, readValues } from './conditions'
import { isBlankAssignment, type Assignment, type SelectOptions, type SqlCommand } from './options'

/** "Gerar SQL": o SELECT tem o próprio montador; UPDATE, INSERT e DELETE são montados aqui. */
export function buildSql(options: SelectOptions, settings: Settings): GenerationResult {
  if (options.command === 'select') return buildSelect(options, settings)
  if (!options.table.trim()) return { sql: '', stats: [], issues: [] }
  return buildChange(options, settings)
}

export const COMMAND_NAMES: Record<SqlCommand, string> = {
  select: 'SELECT',
  update: 'UPDATE',
  insert: 'INSERT',
  delete: 'DELETE',
}

function buildChange(options: SelectOptions, settings: Settings): GenerationResult {
  const { command } = options
  const writer = createWriter(settings)
  const table = writer.table(options.table)
  const columns = command === 'delete' ? [] : options.assignments.map(({ column }) => column)
  const issues: Issue[] = [...checkNames(options.table, columns, settings)]

  const values = command === 'delete' ? null : readAssignments(options.assignments, writer, settings)
  if (values) {
    issues.push(...values.issues)
    // Sem nenhuma coluna ainda não há comando: o painel mostra o que falta.
    if (!values.items.length && !values.issues.length) return { sql: '', stats: [], issues: [] }
  }

  const where = command === 'insert' ? null : buildWhere(options, writer, settings)
  if (where) {
    issues.push(...where.issues)
    const isIncomplete = where.issues.some(({ level }) => level === 'error')
    if (!where.count && !isIncomplete) {
      const verb = command === 'update' ? 'altera' : 'apaga'
      issues.push(
        options.allRows
          ? { level: 'warning', message: `Sem condições, o ${COMMAND_NAMES[command]} ${verb} todas as linhas da tabela.` }
          : {
              level: 'error',
              message: `Sem condições, o ${COMMAND_NAMES[command]} ${verb} todas as linhas da tabela. Preencha o WHERE ou marque "${ALL_ROWS_LABEL[command]}".`,
            },
      )
    }
  }

  const whereSql = where?.sql ? `\nWHERE ${where.sql}` : ''
  const items = values?.items ?? []
  const statement =
    command === 'update'
      ? `UPDATE ${table}\nSET ${items.map(({ column, literal }) => `${column} = ${literal}`).join(', ')}${whereSql};`
      : command === 'insert'
        ? `INSERT INTO ${table} (${items.map(({ column }) => column).join(', ')})\nVALUES (${items.map(({ literal }) => literal).join(', ')});`
        : `DELETE FROM ${table}${whereSql};`

  const previewSql = where ? `SELECT *\nFROM ${table}${whereSql};` : undefined
  const isPreviewed = options.preview && previewSql !== undefined
  const begin = DIALECTS[settings.database.dialect].beginTransaction
  const statements = [
    options.transaction && begin && `${begin};`,
    isPreviewed && `-- Linhas que o ${COMMAND_NAMES[command]} vai ${command === 'update' ? 'alterar' : 'apagar'}:\n${previewSql}`,
    statement,
  ].filter(Boolean)

  const formatted = generateFormatted(statements.join('\n\n'), settings)
  issues.push(...formatted.issues.map((issue) => ({ ...issue, lines: undefined })))
  let sql = formatted.sql
  if (options.transaction) {
    sql += '\n\n-- Confira o resultado e execute só uma destas linhas:\n-- ROLLBACK;\n-- COMMIT;'
    issues.push({
      level: 'info',
      message: 'A transação fica aberta, e a tabela pode ficar bloqueada, até você executar ROLLBACK ou COMMIT.',
    })
  }

  const all = unique(issues)
  return {
    sql,
    stats: [
      ...(command === 'delete' ? [] : [plural(items.length, 'coluna', 'colunas')]),
      ...(where ? [plural(where.count, 'condição', 'condições')] : []),
    ],
    issues: all,
    previewSql: previewSql && generateFormatted(previewSql, settings).sql,
    blocked: all.find(({ level }) => level === 'error')?.message,
  }
}

export const ALL_ROWS_LABEL: Record<SqlCommand, string> = {
  select: '',
  update: 'Alterar todas as linhas',
  insert: '',
  delete: 'Apagar todas as linhas',
}

/* ---------- Valores ---------- */

interface Item {
  column: string
  literal: string
}

function readAssignments(assignments: Assignment[], writer: Writer, settings: Settings) {
  const issues: Issue[] = []
  const items: Item[] = []
  const seen = new Map<string, number>()
  assignments.forEach((assignment, index) => {
    if (isBlankAssignment(assignment) && assignment.kind !== 'null') return
    const position = `Coluna ${index + 1}`
    const name = assignment.column.trim()
    if (!name) {
      issues.push({ level: 'error', message: `${position}: escreva o nome da coluna.` })
      return
    }
    const key = name.toLowerCase()
    if (seen.has(key)) {
      issues.push({ level: 'error', message: `${name} aparece duas vezes. O banco recusa a mesma coluna repetida.` })
      return
    }
    seen.set(key, index)
    const literal = readLiteral(assignment, writer, settings)
    if ('error' in literal) {
      issues.push({ level: 'error', message: `${position}: ${literal.error}` })
      return
    }
    issues.push(...literal.issues)
    items.push({ column: writer.column(name), literal: literal.sql })
  })
  return { items, issues }
}

type Literal = { sql: string; issues: Issue[] } | { error: string }

function readLiteral({ column, kind, value }: Assignment, writer: Writer, settings: Settings): Literal {
  if (kind === 'null') return { sql: 'NULL', issues: [] }
  const text = cleanValue(value, kind)
  // Texto vazio é um valor: grava ''.
  if (text === '' && kind !== 'text') return { error: 'falta o valor. Para deixar sem nada, escolha Nulo.' }
  const read = readValues([text], kind, { settings, writer })
  if ('error' in read) return read
  const issues = [...read.issues]
  if (kind === 'number' && /(^|\.)["[`]?c_cod/i.test(column.trim())) {
    issues.push({
      level: 'warning',
      message: `${column.trim()} parece guardar texto. Se for, troque Número por Código ou Texto, ou o PostgreSQL recusa o valor.`,
    })
  }
  if (kind === 'text' && text === '' && settings.database.dialect === 'oracle') {
    issues.push({ level: 'info', message: 'No Oracle, texto vazio é gravado como NULL.' })
  }
  return { sql: read.literals[0], issues }
}
