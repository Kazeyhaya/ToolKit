import { describe, expect, it } from 'vitest'
import { EXAMPLE_XML } from './example'
import { indentXml } from './formatXml'
import { parseXml } from './parseXml'
import { elementAt, searchXml, sourceLines, xmlPath } from './searchXml'

const text = ['<NFe>', '  <det nItem="2">', '    <prod>', '    <vOutro>2.22</vOutro>', '    </prod>', '  </det>', '</NFe>'].join('\n')

describe('busca no XML', () => {
  it('em tudo, sem diferenciar maiúsculas, com linha e posição', () => {
    const matches = searchXml(text, 'voutro', 'all')
    expect(matches.map(({ line }) => line)).toEqual([4, 4])
    const [first] = matches
    expect(text.slice(first.from, first.to)).toBe('vOutro')
  })

  it('só nos nomes dos campos ou só nos valores', () => {
    expect(searchXml(text, '2', 'names')).toEqual([])
    expect(searchXml(text, '2', 'values').map(({ line }) => line)).toEqual([2, 4, 4, 4])
    expect(searchXml(text, 'prod', 'names').map(({ line }) => line)).toEqual([3, 5])
    expect(searchXml(text, 'nItem', 'values')).toEqual([])
  })

  it('busca vazia não acha nada', () => {
    expect(searchXml(text, '  ', 'all')).toEqual([])
  })

  it('mostra onde o campo fica na nota, com o número do item', () => {
    const tree = parseXml(EXAMPLE_XML)
    const formatted = indentXml(EXAMPLE_XML, tree, '  ')
    const lines = formatted.text.split('\n')
    const line = lines.findIndex((row) => row.includes('<vProd>')) + 1
    expect(xmlPath(elementAt(formatted.elements, line, lines[line - 1])!)).toMatch(/infNFe › det 1 › prod › vProd$/)
    const closing = lines.findIndex((row) => row.trim() === '</prod>') + 1
    expect(xmlPath(elementAt(formatted.elements, closing, lines[closing - 1])!)).toMatch(/det 1 › prod$/)
  })

  it('acha a linha de cada campo no texto como foi escrito', () => {
    const source = '<NFe>\n  <a>1</a><b>2</b>\n\n  <c/>\n</NFe>'
    const { root } = parseXml(source)
    const { byLine, lineOf } = sourceLines(source, root)
    expect([...byLine.entries()].map(([line, element]) => [line, element.name])).toEqual([
      [1, 'NFe'],
      [2, 'a'],
      [4, 'c'],
    ])
    expect([...lineOf.values()]).toEqual([1, 2, 2, 4])
  })
})
