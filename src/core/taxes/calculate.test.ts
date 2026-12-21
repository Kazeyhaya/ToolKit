import { describe, expect, it } from 'vitest'
import {
  calculateTaxes,
  compareYears,
  DEFAULT_TAX_INPUT,
  EXAMPLE_TAX_INPUT,
  IBS_CBS_RATES,
  readNumber,
  round2,
  type TaxInput,
} from './calculate'

/** Valor de um campo de um grupo do resultado. */
const value = (input: Partial<TaxInput>, title: string, field: string) => {
  const result = calculateTaxes({ ...EXAMPLE_TAX_INPUT, ...input })
  return result.groups.find((group) => group.title === title)?.lines.find((line) => line.field === field)?.value
}

describe('calculadora de impostos', () => {
  it('lê números do jeito brasileiro e arredonda meio para cima', () => {
    expect(readNumber('1.234,56')).toBe(1234.56)
    expect(readNumber('1234.56')).toBe(1234.56)
    expect(readNumber('R$ 10')).toBe(10)
    expect(readNumber('')).toBe(0)
    expect(readNumber('abc')).toBeNull()
    expect(round2(408.345)).toBe(408.35)
    expect(round2(14.2065)).toBe(14.21)
  })

  it('calcula IPI, ICMS, PIS e COFINS de um item para revenda', () => {
    expect(value({}, 'IPI', 'vIPI')).toBe(105)
    expect(value({}, 'ICMS', 'vBC')).toBe(1050)
    expect(value({}, 'ICMS', 'vICMS')).toBe(189)
    expect(value({}, 'PIS e COFINS', 'vBC')).toBe(861)
    expect(value({}, 'PIS e COFINS', 'vPIS')).toBe(14.21)
    expect(value({}, 'PIS e COFINS', 'vCOFINS')).toBe(65.44)
    expect(value({ pisRegime: 'cumulative', pPIS: '0,65', pCOFINS: '3' }, 'PIS e COFINS', 'vPIS')).toBe(5.6)
  })

  it('soma o IPI na base do ICMS para consumidor final e aplica a redução', () => {
    expect(value({ ipiInIcms: true }, 'ICMS', 'vICMS')).toBe(207.9)
    expect(value({ ipiInIcms: true }, 'PIS e COFINS', 'vBC')).toBe(842.1)
    expect(value({ pIPI: '', pRedBC: '61,11' }, 'ICMS', 'vBC')).toBe(408.35)
    expect(value({ pIPI: '', pRedBC: '61,11' }, 'ICMS', 'vICMS')).toBe(73.5)
  })

  it('calcula a ST interna e a interestadual com MVA ajustada', () => {
    const internal = { hasSt: true, pMVAST: '40', pICMSST: '18', pFCP: '2', pFCPST: '2' }
    expect(value(internal, 'ICMS-ST', 'vBCST')).toBe(1617)
    expect(value(internal, 'ICMS-ST', 'vICMSST')).toBe(102.06)
    expect(value(internal, 'ICMS-ST', 'vFCPST')).toBe(11.34)

    const interstate = {
      hasSt: true,
      adjustMva: true,
      pICMS: '12',
      pMVAST: '40',
      pICMSST: '18',
      pFCPST: '2',
      vSeg: '',
      vOutro: '',
      vDesc: '',
    }
    expect(value(interstate, 'ICMS-ST', 'pMVAST')).toBe(50.2439)
    expect(value(interstate, 'ICMS', 'vICMS')).toBe(126)
    expect(value(interstate, 'ICMS-ST', 'vBCST')).toBe(1735.32)
    expect(value(interstate, 'ICMS-ST', 'vICMSST')).toBe(186.36)
    expect(value(interstate, 'ICMS-ST', 'vFCPST')).toBe(34.71)
    expect(value({ ...interstate, pRedBCST: '30' }, 'ICMS-ST', 'vICMSST')).toBe(92.65)
  })

  it('calcula IBS e CBS de 2026 sem somar no total', () => {
    expect(value({}, 'IBS e CBS', 'vBC')).toBe(781.35)
    expect(value({}, 'IBS e CBS', 'vCBS')).toBe(7.03)
    expect(value({}, 'IBS e CBS', 'vIBSUF')).toBe(0.78)
    expect(value({}, 'IBS e CBS', 'vIBS')).toBe(0.78)
    expect(value({}, 'Total do item', 'vNF')).toBe(1155)
  })

  it('em 2027 acaba com PIS e COFINS, zera o IPI e soma IBS e CBS no vItem', () => {
    const year2027 = { year: '2027' as const, ...IBS_CBS_RATES['2027'] }
    expect(value(year2027, 'IPI', 'vIPI')).toBeUndefined()
    expect(value(year2027, 'PIS e COFINS', 'vPIS')).toBeUndefined()
    expect(value(year2027, 'IBS e CBS', 'vBC')).toBe(861)
    expect(value(year2027, 'IBS e CBS', 'vIBS')).toBe(0.86)
    expect(value(year2027, 'IBS e CBS', 'vCBS')).toBe(89.54)
    expect(value(year2027, 'Total do item', 'vNF')).toBe(1050)
    expect(value(year2027, 'Total do item', 'vItem')).toBe(1140.4)
    expect(value({ ...year2027, ipiKept: true }, 'IPI', 'vIPI')).toBe(105)
  })

  it('compara o mesmo item nos dois anos', () => {
    const rows = Object.fromEntries(compareYears(EXAMPLE_TAX_INPUT).map(({ label, values }) => [label, values]))
    expect(rows['PIS e COFINS']).toEqual({ '2026': 79.65, '2027': 0 })
    expect(rows['CBS']).toEqual({ '2026': 7.03, '2027': 89.54 })
    expect(rows['IPI']).toEqual({ '2026': 105, '2027': 0 })
    expect(rows['Total da nota (vNF)']).toEqual({ '2026': 1155, '2027': 1050 })
  })

  it('aponta número inválido e não calcula sem o valor do produto', () => {
    expect(calculateTaxes(DEFAULT_TAX_INPUT).isEmpty).toBe(true)
    const result = calculateTaxes({ ...EXAMPLE_TAX_INPUT, pICMS: '18%%' })
    expect(result.issues.some(({ level, message }) => level === 'error' && message.includes('Alíquota do ICMS'))).toBe(true)
  })
})
