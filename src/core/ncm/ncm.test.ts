import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PRODUCTS } from '../documents/products'
import { checkNcmList, formatNcm, indexNcm, readNcm, searchNcm, type NcmTable } from './ncm'

const table = JSON.parse(readFileSync(new URL('../../../public/ncm.json', import.meta.url), 'utf8')) as NcmTable
const index = indexNcm(table)

describe('tabela de NCM', () => {
  it('é a versão vigente, com os códigos de 8 números', () => {
    expect(table.date).toMatch(/^\d{2}\/\d{2}\/\d{4}$/)
    expect(index.entries.length).toBeGreaterThan(10_000)
    expect(index.entries.every(({ code }) => /^\d{8}$/.test(code))).toBe(true)
    // Os produtos dos dados de teste usam só NCMs da tabela.
    expect(PRODUCTS.filter(({ ncm }) => !index.byCode.has(ncm)).map(({ ncm }) => ncm)).toEqual([])
  })

  it('explica um "Outros" com o caminho desde a posição', () => {
    const entry = index.byCode.get('22029900')!
    expect(entry.description).toMatch(/Outras/)
    expect(entry.path.split(' > ').length).toBeGreaterThan(2)
    expect(entry.path).not.toMatch(/<i>/)
    expect(formatNcm('02013000')).toBe('0201.30.00')
  })

  it('procura pelo código ou pelas palavras, sem acento e em qualquer ordem', () => {
    expect(searchNcm(index, '0201.30').entries.map(({ code }) => code)).toEqual(['02013000'])
    expect(searchNcm(index, '1006').entries.every(({ code }) => code.startsWith('1006'))).toBe(true)
    expect(searchNcm(index, 'parboilizado arroz').entries.map(({ code }) => code)).toContain('10063011')
    expect(searchNcm(index, 'acucar').total).toBeGreaterThan(0)
    expect(searchNcm(index, '  ').total).toBe(0)
  })

  it('confere cada NCM da lista', () => {
    expect(readNcm(index, '0201.30.00')).toMatchObject({ ok: true, code: '02013000' })
    expect(readNcm(index, '2013000')).toMatchObject({ ok: true, code: '02013000', note: 'completei o zero que o Excel apagou' })
    expect(readNcm(index, '00')).toMatchObject({ ok: true })
    expect(readNcm(index, '0201')).toMatchObject({ ok: false, reason: '4 números: é um agrupamento; na nota o NCM tem 8' })
    expect(readNcm(index, '02013099')).toMatchObject({ ok: false, reason: 'não existe na tabela vigente; procure os que começam com 0201' })
    expect(readNcm(index, '99999999')).toMatchObject({ ok: false, reason: 'não existe na tabela vigente' })
  })

  it('lê a planilha com o código do produto ao lado', () => {
    const result = checkNcmList(index, 'Produto\tNCM\n07349\t0201.30.00\n00389\t02013099\nsem nada', false)
    expect(result.text.split('\n').map((line) => line.split('\t').slice(0, 2))).toEqual([
      ['0201.30.00', 'Válido'],
      ['02013099', 'Inválido'],
    ])
    expect(result.issues.map(({ message, lines }) => [message, lines])).toEqual([
      ['1 inválido: não existe na tabela vigente', [3]],
      ['Não achei NCM', [4]],
    ])
    expect(checkNcmList(index, '0201.30.00\n02013099', true).text).toMatch(/^02013099\tInválido/)
  })
})
