import { describe, expect, it } from 'vitest'
import { buildProduct, buildProducts, normalize } from './engine'
import type { FieldKey, Mapping } from './fields'

/** Mapeamento simples: cada campo numa coluna fixa, os demais sem origem. */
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

const MAP = mappingOf({ codigoProduto: 0, descricaoProduto: 1, ncm: 2, cstIbsCbs: 3, cClassTrib: 4, cbsAliq: 5, ibsUfAliq: 6 })

describe('buildProduct', () => {
  it('limpa códigos, NCM e alíquotas', () => {
    const product = buildProduct(['389', 'Café', '8708.30.90', '0', '000', '0,9', '0,1'], MAP, {})
    expect(product.codigo).toBe('00389')
    expect(product.ncm).toBe('87083090')
    expect(product.tax.cstIbsCbs).toBe('000')
    expect(product.tax.cClassTrib).toBe('000000')
    expect(product.tax.cbsAliq).toBe('0.9000')
    expect(product.tax.ibsUfAliq).toBe('0.1000')
  })

  it('aplica o ×100 só nos campos marcados', () => {
    const product = buildProduct(['1', 'X', '87083090', '0', '000000', '0,009', '0,001'], MAP, { cbsAliq: true })
    expect(product.tax.cbsAliq).toBe('0.9000')
    expect(product.tax.ibsUfAliq).toBe('0.0010')
  })
})

describe('normalize', () => {
  it('cria uma regra por combinação e aponta a maioria de cada NCM', () => {
    const rows = [
      ['1', 'A', '87083090', '000', '000000', '0,9', '0,1'],
      ['2', 'B', '87083090', '000', '000000', '0,9', '0,1'],
      ['3', 'C', '87083090', '200', '200001', '0', '0'], // diverge → exceção
      ['4', 'D', '84242000', '000', '000000', '0,9', '0,1'],
    ]
    const result = normalize(buildProducts(rows, MAP, {}))

    expect(result.rules.map((rule) => rule.code)).toEqual(['R001', 'R002'])
    expect(result.rules[0].productCount).toBe(3)
    expect(result.rules[1].productCount).toBe(1)

    const first = result.ncms.find((ncm) => ncm.ncm === '87083090')!
    expect(first.ruleCode).toBe('R001')
    expect(first.exceptions).toEqual([{ codigo: '00003', descricao: 'C', ruleCode: 'R002' }])

    const second = result.ncms.find((ncm) => ncm.ncm === '84242000')!
    expect(second.ruleCode).toBe('R001')
    expect(second.exceptions).toEqual([])
  })

  it('escolhe a regra da maioria mesmo quando a exceção vem primeiro', () => {
    const rows = [
      ['1', 'A', '87083090', '200', '200001', '0', '0'], // minoria, aparece primeiro
      ['2', 'B', '87083090', '000', '000000', '0,9', '0,1'],
      ['3', 'C', '87083090', '000', '000000', '0,9', '0,1'],
    ]
    const result = normalize(buildProducts(rows, MAP, {}))
    const ncm = result.ncms[0]
    expect(ncm.ruleCode).toBe('R002') // a maioria é a segunda combinação
    expect(ncm.exceptions).toEqual([{ codigo: '00001', descricao: 'A', ruleCode: 'R001' }])
  })
})
