import { detectColumns, type ColumnType } from '../csv/columnTypes'
import type { Grid, GridColumn } from '../grid'
import type { Sheet } from '../xlsx/workbook'
import type { QueryFailure, QuerySuccess } from './types'

/** O resultado do banco como o site mostra: grade, planilha e mensagem de erro. */

/** Tipos do PostgreSQL que viram número ou data. O resto fica como texto, inclusive money e boolean. */
const NUMBER_TYPES = new Set([20, 21, 23, 26, 700, 701, 1700])
const DATE_TYPES = new Set([1082, 1114])

export const kindOfType = (type: number): GridColumn['kind'] =>
  NUMBER_TYPES.has(type) ? 'number' : DATE_TYPES.has(type) ? 'date' : 'text'

/** Como na grade, NULL aparece vazio: é assim que fica no CSV e no Excel. */
export const resultToGrid = ({ columns, rows }: QuerySuccess): Grid => ({
  columns: columns.map(({ name, type }) => ({ name, kind: kindOfType(type) })),
  hasHeader: true,
  rows: rows.map((row) => row.map((cell) => cell ?? '')),
})

const TEXT: ColumnType = { kind: 'text', read: (text) => text }

/**
 * A planilha do resultado. Coluna de texto no banco fica texto, mesmo que só tenha algarismos:
 * c_codigo '07349' não perde o zero. Números e datas viram números e datas do Excel.
 */
export function resultToSheet(result: QuerySuccess, name: string): Sheet {
  const grid = resultToGrid(result)
  const detected = detectColumns(
    grid.columns.map((column) => column.name),
    grid.rows,
    'dot',
  )
  const types = grid.columns.map((column, index) => (column.kind === 'text' ? TEXT : detected[index]))
  return {
    name,
    columns: grid.columns.map((column, index) => ({ name: column.name, format: types[index].format })),
    rows: grid.rows.map((row) => row.map((cell, index) => types[index].read(cell))),
    hasHeader: true,
  }
}

/** Linha e coluna de uma posição no texto, contando do 1. */
export function lineOf(text: string, position: number): { line: number; column: number } {
  const before = text.slice(0, Math.max(0, position - 1)).split('\n')
  return { line: before.length, column: before.at(-1)!.length + 1 }
}

/** O erro do banco em uma frase, com a linha do SQL quando ele aponta onde foi. */
export function describeFailure({ message, detail, hint, position }: QueryFailure, sql: string): string {
  const where = position ? ` (linha ${lineOf(sql, position).line} do SQL)` : ''
  return [`${message}${where}.`, detail, hint].filter(Boolean).join(' ')
}
