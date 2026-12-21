import { describe, expect, it } from 'vitest'
import table from './cstat.json'
import { indexRejections, searchRejections, type RejectionTable } from './rejections'

const index = indexRejections(table as RejectionTable)

describe('consulta de cStat', () => {
  it('tem os códigos mais comuns', () => {
    const codes = new Set(index.items.map(({ code }) => code))
    for (const code of [100, 204, 225, 539, 778, 1000]) expect(codes.has(code)).toBe(true)
    expect(index.items.length).toBeGreaterThan(1000)
    expect(index.items.every(({ text }) => text && !/^rejei/i.test(text))).toBe(true)
  })

  it('acha pelo número, mesmo dentro da mensagem da SEFAZ', () => {
    expect(searchRejections(index, '539').items[0].text).toContain('Duplicidade')
    expect(searchRejections(index, 'cStat: 539 - Rejeição: Duplicidade de NF-e').items.map(({ code }) => code)).toEqual([539])
    expect(searchRejections(index, '53').items.every(({ code }) => String(code).startsWith('53'))).toBe(true)
  })

  it('acha pelas palavras, sem acento e sem o que varia', () => {
    const found = searchRejections(index, 'duplicidade chave de acesso').items.map(({ code }) => code)
    expect(found).toContain(539)
    expect(
      searchRejections(index, 'Rejeicao: Duplicidade de NF-e com diferenca na Chave de Acesso [chNFe: 123]').items.map(
        ({ code }) => code,
      ),
    ).toContain(539)
    expect(searchRejections(index, '').items).toEqual([])
  })

  it('mostra os outros significados do mesmo código', () => {
    const rejection = searchRejections(index, '961').items[0]
    expect(rejection.alternatives.length).toBeGreaterThan(0)
    expect(searchRejections(index, '301').items[0].excluded).toBeTruthy()
  })
})
