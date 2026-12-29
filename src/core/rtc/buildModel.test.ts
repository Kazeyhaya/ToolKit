import { describe, expect, it } from 'vitest'
import { buildProducts, normalize } from './engine'
import type { FieldKey, Mapping } from './fields'
import { buildModel } from './buildModel'
import { writeModelData } from './writeModel'
import { readWorkbook } from '../spreadsheet/readWorkbook'

function mappingOf(columns: Partial<Record<FieldKey, number>>): Mapping {
  const keys: FieldKey[] = [
    'codigoProduto',
    'descricaoProduto',
    'ncm',
    'cstIbsCbs',
    'cClassTrib',
    'descricaoRegra',
    'cbsAliq',
    'cbsReduc',
    'cbsDif',
    'ibsUfAliq',
    'ibsMunAliq',
    'ibsUfReduc',
    'ibsMunReduc',
    'ibsDif',
    'isCst',
    'isClassTrib',
    'isAliq',
  ]
  return Object.fromEntries(
    keys.map((key) => [key, key in columns ? { kind: 'column', index: columns[key]! } : { kind: 'none' }]),
  ) as Mapping
}

const MAP = mappingOf({
  codigoProduto: 0,
  descricaoProduto: 1,
  ncm: 2,
  cstIbsCbs: 3,
  cClassTrib: 4,
  cbsAliq: 5,
  ibsUfAliq: 6,
  cbsReduc: 7,
  ibsUfReduc: 8,
})

const ROWS = [
  ['1', 'Med A', '30049069', '200', '200032', '0,9', '0,1', '60', '60'], // regra geral do NCM
  ['2', 'Med B', '30049069', '200', '200032', '0,9', '0,1', '60', '60'],
  ['3', 'Med C', '30049069', '400', '400001', '0', '0', '0', '0'], // diverge → exceção
  ['4', 'Outro', '84242000', '000', '000000', '0,9', '0,1', '0', '0'],
]

const result = () => normalize(buildProducts(ROWS, MAP, {}))

describe('buildModel', () => {
  it('monta a aba IBS_CBS com uma linha por NCM e alíquotas em fração', () => {
    const { ibsCbs } = buildModel(result())
    expect(ibsCbs).toHaveLength(2)
    expect(ibsCbs[0]).toEqual(['30049069', 'Med A', '200', '200032', 0.001, 0.009, 0.6, 0.6, '', '', '', '', '', ''])
    expect(ibsCbs[1]).toEqual(['84242000', 'Outro', '000', '000000', 0.001, 0.009, 0, 0, '', '', '', '', '', ''])
  })

  it('monta a aba Produtos marcando o que diverge do NCM', () => {
    const { produtos } = buildModel(result())
    expect(produtos).toHaveLength(4)
    expect(produtos[0]).toEqual(['00001', 'Med A', '30049069', '', ''])
    expect(produtos[2]).toEqual(['00003', 'Med C', '30049069', '', 'Diverge da regra do NCM — usa R002'])
  })
})

describe('writeModelData (ida e volta pelo leitor)', () => {
  it('gera um .xlsx com as abas IBS_CBS e Produtos e os valores certos', async () => {
    const blob = await writeModelData(buildModel(result()))
    const workbook = await readWorkbook(new Uint8Array(await blob.arrayBuffer()))

    expect(workbook.sheets.map((s) => s.name)).toEqual(['IBS_CBS', 'Produtos'])

    const ibs = workbook.sheets[0]
    // Linha 1: grupos; linha 2: cabeçalhos.
    expect(ibs.rows[0][2]).toBe('Regra geral')
    expect(ibs.rows[1].slice(0, 6)).toEqual([
      'NCM',
      'Descrição (opcional)',
      'CST IBS/CBS',
      'cClassTrib',
      'Alíquota IBS',
      'Alíquota CBS',
    ])
    // Primeira linha de dados: NCM como texto, alíquotas como fração.
    expect(ibs.rows[2][0]).toBe('30049069')
    expect(ibs.rows[2][2]).toBe('200')
    expect(ibs.rows[2][4]).toBe('0.001')
    expect(ibs.rows[2][5]).toBe('0.009')

    const prod = workbook.sheets[1]
    expect(prod.rows[1]).toEqual(['Código', 'Descrição', 'NCM', 'Tabela de ICMS', 'Conferência (não importar)'])
    expect(prod.rows[2][0]).toBe('00001')
    expect(prod.rows[4][4]).toBe('Diverge da regra do NCM — usa R002')
  })
})
