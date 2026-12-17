import { describe, expect, it } from 'vitest'
import { evaluate } from '../excel/evaluate'
import { parseFormula } from '../excel/parseFormula'
import { DEFAULT_SETTINGS, type ExcelSettings } from '../settings'
import { compareColumns, DEFAULT_COLUMNS_OPTIONS, type ColumnsOptions } from './compareColumns'

const run = (text: string, options: Partial<ColumnsOptions> = {}, excel: Partial<ExcelSettings> = {}) =>
  compareColumns(text, { ...DEFAULT_COLUMNS_OPTIONS, ...options }, { ...DEFAULT_SETTINGS.excel, ...excel })
const table = (text: string) => text.split('\n').map((line) => line.split('\t'))
const messages = (result: { issues: { message: string }[] }) => result.issues.map(({ message }) => message).join('\n')

const SHEET = [
  ['NCM', 'Descrição', 'cClassTrib'],
  ['02013000', 'Picanha', '200032'],
  ['02013000', 'Alcatra', '200032'],
  ['30049099', 'Dipirona', '200032'],
  ['02013000', 'Maminha', '000001'],
  ['30049099', 'Soro', '200032'],
  ['96081000', 'Caneta', '000001'],
]
  .map((row) => row.join('\t'))
  .join('\n')

describe('Conferir colunas', () => {
  it('acha o NCM com mais de um cClassTrib e diz as linhas', () => {
    const result = run(SHEET)
    expect(table(result.text)).toEqual([
      ['NCM', 'cClassTrib', 'Quantidade', 'Linhas'],
      ['02013000', '200032', '2', '2, 3'],
      ['02013000', '000001', '1', '5'],
    ])
    expect(result).toMatchObject({ base: 0, checked: 2, divergent: 1, columns: ['A: NCM', 'B: Descrição', 'C: cClassTrib'] })
    expect(result.summary).toMatchObject({ items: 6, invalid: 3, invalidLines: [2, 3, 5] })
    expect(messages(result)).toContain('1 NCM aparece uma vez só')
  })

  it('mostra a situação de cada linha, com a linha da planilha', () => {
    const { text } = run(SHEET, { output: 'rows', firstRow: 3 })
    expect(table(text).map((row) => row.at(-1))).toEqual([
      'Situação',
      'DIVERGENTE - LINHAS: 7',
      'DIVERGENTE - LINHAS: 7',
      'OK',
      'DIVERGENTE - LINHAS: 4, 5',
      'OK',
      'OK',
    ])
    expect(table(text)[1][0]).toBe('4')
  })

  it('troca as colunas comparadas', () => {
    expect(run(SHEET, { base: 2, checked: 0 }).text).toContain('200032\t30049099\t2\t4, 6')
    expect(run(SHEET, { base: 1, checked: 2 })).toMatchObject({ text: '', divergent: 0 })
    expect(messages(run(SHEET, { base: 1, checked: 1 }))).toContain('colunas diferentes')
    // Uma coluna que não existe mais no texto novo volta para a escolha automática.
    expect(run('a\tb\n1\t2', { base: 7, checked: 9 })).toMatchObject({ base: 0, checked: 1 })
    expect(run('1;2\n1;3', { hasHeader: false, firstColumn: 'D' }).columns).toEqual(['Coluna D', 'Coluna E'])
  })

  it('ignora zeros e pontos só quando pedido, sem confundir decimais', () => {
    const codes = 'ncm;class\n0201.30.00;000001\n2013000;1\n02013000;000001'
    expect(run(codes).divergent).toBe(0)
    expect(messages(run(codes))).toContain('zeros à esquerda ou nos pontos')
    expect(run(codes, { loose: false })).toMatchObject({ divergent: 0, stats: ['3 ncm diferentes', '0 divergentes'] })
    expect(run('cod;taxa\n1;1.5\n1;15').divergent).toBe(1)
    expect(run("cod\tclass\n'1\tabc \n1 \tABC").divergent).toBe(0)
  })

  it('avisa sobre o que não dá para conferir', () => {
    expect(messages(run('NCM\n123'))).toContain('duas colunas')
    expect(messages(run('NCM\tclass'))).toContain('cabeçalho')
    const gaps = run('NCM\tclass\n1\t\n\t5\n\n1\t7\n1\t8', { output: 'rows' })
    expect(gaps.issues.find(({ message }) => message.startsWith('Falta'))?.lines).toEqual([2, 3])
    expect(table(gaps.text).map(([row, , , situation]) => [row, situation])).toEqual([
      ['Linha', 'Situação'],
      ['2', ''],
      ['3', ''],
      ['5', 'DIVERGENTE - LINHAS: 6'],
      ['6', 'DIVERGENTE - LINHAS: 5'],
    ])
    // A célula com quebra de linha ocupa uma linha só da planilha.
    expect(run('a\tb\n1\t"x\ny"\n1\tz').text).toContain('1\tz\t1\t3')
  })

  it('gera a fórmula para o Excel 2019, com o mesmo resultado', () => {
    const lines = SHEET.split('\n').slice(1).map((line) => line.split('\t'))
    // O Excel guardou 02013000 como número em uma das linhas.
    lines[3] = ['2013000', 'Maminha', '1']
    const sheet = ['NCM\tDescrição\tcClassTrib', ...lines.map((line) => line.join('\t')), '\tvazia\t000001'].join('\n')
    const expected = table(run(sheet, { output: 'rows', firstRow: 3 }).text).slice(1)
    for (const language of ['en', 'pt'] as const) {
      const { text, issues } = run(sheet, { output: 'formula', firstRow: 3, firstColumn: 'B' }, { language })
      expect(text).not.toMatch(/LET|FILTER|FILTRO/)
      expect(text).toContain('$B$4:$B$10')
      expect(text.length).toBeLessThan(8192)
      expect(issues.at(-1)?.message).toContain('Cole na linha 4, em uma coluna livre, e arraste até a linha 10')
      for (const [index, [base, , checked]] of [...lines, ['', '', '000001']].entries()) {
        const formula = parseFormula(text)
        const result = evaluate(formula.root, formula, {
          B4: base,
          D4: checked,
          'B4:B10': [...lines.map((line) => line[0]), ''].join(';'),
          'D4:D10': [...lines.map((line) => line[2]), '000001'].join(';'),
        })
        expect(result).toBe(expected[index][3])
      }
    }
  })

  it('avisa quando a fórmula não pode ignorar os zeros', () => {
    const { issues, text } = run('cod;taxa\n1;1.5\n1;15', { output: 'formula' })
    expect(issues.some(({ message }) => message.includes('decimais'))).toBe(true)
    expect(text.match(/"0{15}"/g)?.length).toBeGreaterThan(0)
  })
})
