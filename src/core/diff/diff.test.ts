import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../settings'
import { compareSql, DEFAULT_SQL_DIFF_OPTIONS, type SqlDiffOptions } from './compareSql'
import { diffLines } from './diffLines'

const kinds = (a: string, b: string) =>
  diffLines(a.split(''), b.split('')).map(({ kind, text }) => `${kind === 'same' ? ' ' : kind === 'added' ? '+' : '-'}${text}`).join('')

const compare = (a: string, b: string, options: Partial<SqlDiffOptions> = {}) =>
  compareSql(a, b, { ...DEFAULT_SQL_DIFF_OPTIONS, ...options }, DEFAULT_SETTINGS)

describe('diferença linha a linha', () => {
  it('acha o menor número de mudanças', () => {
    expect(kinds('abc', 'abc')).toBe(' a b c')
    expect(kinds('abc', 'axc')).toBe(' a-b+x c')
    expect(kinds('', 'ab')).toBe('+a+b')
    expect(kinds('ab', '')).toBe('-a-b')
    expect(kinds('abcabba', 'cbabac')).toMatch(/^[-+ a-c]+$/)
    // Exemplo clássico do artigo de Myers: 5 mudanças.
    expect(diffLines('abcabba'.split(''), 'cbabac'.split('')).filter(({ kind }) => kind !== 'same')).toHaveLength(5)
  })

  it('reconstrói os dois textos', () => {
    const a = 'SELECT\nc_codigo\nFROM a_produt\nWHERE x = 1'.split('\n')
    const b = 'SELECT\nc_codigo,\nc_descri\nFROM a_produt'.split('\n')
    const ops = diffLines(a, b)
    expect(ops.filter(({ kind }) => kind !== 'added').map(({ text }) => text)).toEqual(a)
    expect(ops.filter(({ kind }) => kind !== 'removed').map(({ text }) => text)).toEqual(b)
  })
})

describe('Comparar SQL', () => {
  it('ignora espaços e maiúsculas depois de organizar', () => {
    const result = compare('select c_codigo from a_produt where c_codigo = 1', 'SELECT c_codigo\nFROM   a_produt\nWHERE c_codigo = 1')
    expect(result.removedLines).toEqual([])
    expect(result.addedLines).toEqual([])
    expect(result.issues[0].message).toMatch(/^Iguais no conteúdo/)
  })

  it('marca o que só está em cada um', () => {
    const result = compare('SELECT a FROM t WHERE x = 1', 'SELECT a FROM t WHERE x = 2')
    expect(result.text.split('\n').filter((line) => /^[-+]/.test(line))).toEqual(['-   x = 1', '+   x = 2'])
    expect(result.stats).toEqual(['1 linha só no A', '1 linha só no B'])
  })

  it('mostra só as mudanças, com as linhas em volta', () => {
    const many = (last: string) => [...Array.from({ length: 20 }, (_, i) => `linha ${i}`), last].join('\n')
    const result = compare(many('fim A'), many('fim B'), { organize: false, onlyChanges: true })
    expect(result.text.split('\n')).toEqual(['…', '  linha 18', '  linha 19', '- fim A', '+ fim B'])
    expect(result.removedLines).toEqual([4])
    expect(result.addedLines).toEqual([5])
  })
})
