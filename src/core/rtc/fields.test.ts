import { describe, expect, it } from 'vitest'
import { autoRecognize, normalizeHeader, suggestScale } from './fields'

describe('autoRecognize', () => {
  it('liga os campos pelas colunas, preferindo o apelido mais específico', () => {
    const mapping = autoRecognize(['NCM', 'CST IBS/CBS', 'cClassTrib', 'CBS Alíquota', 'IBS UF Alíquota', 'IBS Mun Alíquota'])
    expect(mapping.ncm).toEqual({ kind: 'column', index: 0 })
    expect(mapping.cstIbsCbs).toEqual({ kind: 'column', index: 1 })
    expect(mapping.cClassTrib).toEqual({ kind: 'column', index: 2 })
    expect(mapping.cbsAliq).toEqual({ kind: 'column', index: 3 })
    expect(mapping.ibsUfAliq).toEqual({ kind: 'column', index: 4 })
    expect(mapping.ibsMunAliq).toEqual({ kind: 'column', index: 5 })
  })

  it('não usa a mesma coluna para dois campos', () => {
    const mapping = autoRecognize(['NCM', 'Alíquota CBS'])
    expect(mapping.cbsAliq).toEqual({ kind: 'column', index: 1 })
    // "CBS" sozinho também apontaria para a coluna 1, mas ela já foi usada por cbsAliq.
    expect(mapping.ncm).toEqual({ kind: 'column', index: 0 })
  })

  it('deixa como "nenhum" o campo sem coluna parecida', () => {
    const mapping = autoRecognize(['NCM'])
    expect(mapping.cClassTrib).toEqual({ kind: 'none' })
  })

  it('separa IBS UF de IBS Mun sem trocar', () => {
    const mapping = autoRecognize(['IBS Mun Alíquota', 'IBS UF Alíquota'])
    expect(mapping.ibsMunAliq).toEqual({ kind: 'column', index: 0 })
    expect(mapping.ibsUfAliq).toEqual({ kind: 'column', index: 1 })
  })
})

describe('normalizeHeader', () => {
  it('tira acento, maiúscula e pontuação', () => {
    expect(normalizeHeader('CST IBS/CBS')).toBe('cst ibs cbs')
    expect(normalizeHeader('Alíquota  CBS')).toBe('aliquota cbs')
  })
})

describe('suggestScale', () => {
  it('sugere ×100 quando há fração e nada acima de 1', () => {
    expect(suggestScale(['0,009', '0', '0,001'])).toBe(true)
  })

  it('não sugere quando algum valor passa de 1', () => {
    expect(suggestScale(['0,9', '22,5'])).toBe(false)
  })

  it('não sugere quando o valor já traz "%"', () => {
    expect(suggestScale(['0,9%'])).toBe(false)
  })

  it('não sugere para uma coluna só de zeros', () => {
    expect(suggestScale(['0', '0'])).toBe(false)
  })
})
