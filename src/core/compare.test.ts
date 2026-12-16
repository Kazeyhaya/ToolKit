import { describe, expect, it } from 'vitest'
import { compareLists, formatComparison } from './compare'
import { DEFAULT_SETTINGS, type CompareSettings } from './settings'

const settings = (compare: Partial<CompareSettings> = {}) => ({
  ...DEFAULT_SETTINGS,
  compare: { ...DEFAULT_SETTINGS.compare, ...compare },
})

describe('Comparar listas', () => {
  it('separa só em A, só em B e em ambas, tratando 807 e 00807 como iguais', () => {
    const result = compareLists('CodProd\n389\n807\n157\n389', '00807\n13941', settings())
    expect(result).toMatchObject({ onlyA: ['00389', '00157'], onlyB: ['13941'], both: ['00807'] })
    expect(result.a.input).toMatchObject({ items: 3, duplicates: 1 })
  })

  it('deixa os inválidos fora e aponta a linha', () => {
    const result = compareLists('1\n12A', '1', settings())
    expect(result.onlyA).toEqual([])
    expect(result.a.input).toMatchObject({ invalid: 1, invalidLines: [2] })
  })

  it('aceita uma das listas vazia', () => {
    expect(compareLists('', '5', settings())).toMatchObject({ onlyA: [], onlyB: ['00005'], both: [] })
  })

  it('copia um por linha ou pronto para o IN', () => {
    expect(formatComparison(['00001', '00002'], settings())).toBe('00001\n00002')
    expect(formatComparison(['00001', '00002'], settings({ format: 'quoted' }))).toBe("'00001',\n'00002'")
  })
})
