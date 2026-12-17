import { describe, expect, it } from 'vitest'
import { DEFAULT_CSV_OPTIONS, processCsv, type CsvOptions } from './csv/processCsv'
import { indexRows, measureGrid, readTabs, searchRows } from './grid'
import { writeForExcel } from './table'

const shown = (text: string, options: Partial<CsvOptions> = {}) => {
  const { grid } = processCsv(text, { ...DEFAULT_CSV_OPTIONS, output: 'excel', ...options })
  return grid!.rows.map((row) => row.map((cell, index) => grid!.columns[index].show?.(cell) ?? cell))
}

describe('grade da planilha', () => {
  it('mostra números e datas como o Excel vai mostrar', () => {
    const source =
      'cod,preco,id,dia,hora\n00389,1234.5,1500,2026-01-15,2026-12-31 23:59:59.999\n00378,-2.00,2,0001-01-01,2026-01-01 00:00:00'
    expect(shown(source)).toEqual([
      ['00389', '1.234,50', '1500', '15/01/2026', '31/12/2026 23:59:59,999'],
      ['00378', '-2,00', '2', '0001-01-01', '01/01/2026 00:00:00,000'],
    ])
    expect(shown('a;b\n1.234;5,125\n;')).toEqual([['1.234', '5,125']])
    expect(shown('a;b\n10.5;x', { numberStyle: 'text' })).toEqual([['10.5', 'x']])
  })

  it('só existe quando o resultado é uma planilha', () => {
    expect(processCsv('a;b\n1;2', DEFAULT_CSV_OPTIONS).grid).toBeUndefined()
    expect(processCsv('1;2', { ...DEFAULT_CSV_OPTIONS, output: 'excel', hasHeader: false }).grid).toMatchObject({
      hasHeader: false,
      rows: [['1', '2']],
    })
  })

  it('lê de volta o texto que vai para o Excel', () => {
    const table = { header: ['cod', 'obs'], rows: [['00389', '"a" b'], ['', 'x\ty']] }
    const grid = readTabs(writeForExcel(table).text, true)!
    expect(grid.columns.map(({ name }) => name)).toEqual(['cod', 'obs'])
    expect(grid.rows).toEqual([['00389', '"a" b'], ['', 'x y']])
    expect(readTabs('1\t2\n3\t4\t5', false)).toMatchObject({ hasHeader: false, columns: [{}, {}, {}] })
    expect(readTabs('', true)).toBeUndefined()
  })

  it('procura sem diferenciar acentos, e também no valor formatado', () => {
    const { grid } = processCsv('nome;preco\nAçúcar;1234,5\nCafé;2,0', { ...DEFAULT_CSV_OPTIONS, output: 'excel' })
    const index = indexRows(grid!)
    expect(searchRows(index, 'acucar')).toEqual([0])
    expect(searchRows(index, '1.234,50')).toEqual([0])
    expect(searchRows(index, 'CAFÉ ')).toEqual([1])
    expect(searchRows(index, 'r1')).toEqual([])
    expect(searchRows(index, 'nada')).toEqual([])
  })

  it('limita a largura das colunas', () => {
    expect(measureGrid(readTabs(`a\tdescricao\n1\t${'x'.repeat(90)}`, true)!)).toEqual([5, 40])
    expect(measureGrid(readTabs('c_codigo\tx\n1\t123456', true)!)).toEqual([10, 6])
    expect(measureGrid(readTabs('a\nPARAFUSO 5', true)!)).toEqual([12])
  })
})
