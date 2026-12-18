import { describe, expect, it } from 'vitest'
import { describeFailure, kindOfType, lineOf, resultToGrid, resultToSheet, } from './query'
import type { QuerySuccess } from './types'

const result: QuerySuccess = {
  ok: true,
  columns: [
    { name: 'c_codigo', type: 1043 },
    { name: 'n_preco', type: 1700 },
    { name: 'd_cadast', type: 1082 },
    { name: 'n_estoq', type: 23 },
    { name: 'l_ativo', type: 16 },
  ],
  rows: [
    ['07349', '1234.50', '2026-12-17', '3', 't'],
    ['10000', null, null, null, 'f'],
  ],
  truncated: false,
  command: 'SELECT 2',
  ms: 12,
}

describe('resultado do banco', () => {
  it('números e datas pelo tipo da coluna, e não pelo conteúdo', () => {
    expect([1043, 1700, 23, 20, 1082, 1114, 1184, 16, 790].map(kindOfType)).toEqual([
      'text', 'number', 'number', 'number', 'date', 'date', 'text', 'text', 'text',
    ])
  })

  it('NULL fica vazio na grade', () => {
    const grid = resultToGrid(result)
    expect(grid.rows[1]).toEqual(['10000', '', '', '', 'f'])
    expect(grid.columns.map(({ kind }) => kind)).toEqual(['text', 'number', 'date', 'number', 'text'])
  })

  it('na planilha, código de texto não vira número, e preço e data viram', () => {
    const sheet = resultToSheet(result, 'Resultado')
    expect(sheet.rows[0][0]).toBe('07349')
    expect(sheet.rows[1][0]).toBe('10000')
    expect(sheet.rows[0][1]).toBe(1234.5)
    expect(typeof sheet.rows[0][2]).toBe('number')
    expect(sheet.columns[0].format).toBeUndefined()
    expect(sheet.columns[2].format).toBe('dd/mm/yyyy')
  })

  it('aponta a linha do erro no SQL', () => {
    const sql = 'SELECT c_codigo\nFROM a_produt\nWHER c_codigo = 1'
    expect(lineOf(sql, 36)).toEqual({ line: 3, column: 6 })
    expect(describeFailure({ ok: false, message: 'O SQL tem um erro de sintaxe', position: 36 }, sql)).toBe(
      'O SQL tem um erro de sintaxe (linha 3 do SQL).',
    )
  })
})
