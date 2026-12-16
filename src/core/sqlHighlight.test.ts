import { StringStream } from '@codemirror/language'
import { describe, expect, it } from 'vitest'
import { sqlParser } from './sqlHighlight'

/** Devolve "tipo:texto" de cada trecho colorido. */
function classify(sql: string): string[] {
  const state = sqlParser.startState!(2)
  return sql.split('\n').flatMap((line) => {
    const stream = new StringStream(line, 2, 2)
    const found: string[] = []
    while (!stream.eol()) {
      stream.start = stream.pos
      const kind = sqlParser.token(stream, state)
      if (stream.pos === stream.start) throw new Error(`Parado em "${line.slice(stream.pos)}"`)
      if (kind) found.push(`${kind}:${stream.current()}`)
    }
    return found
  })
}

describe('Realce de sintaxe', () => {
  it('separa comandos, funções, tabelas, colunas e textos', () => {
    expect(classify("select p.c_codigo, sum(n_qtde) from dbo.a_produt p where c_status = 'i' -- from")).toEqual([
      'select:select',
      'table:p',
      'column:c_codigo',
      'function:sum',
      'column:n_qtde',
      'keyword:from',
      'table:dbo',
      'table:a_produt',
      'table:p',
      'keyword:where',
      'column:c_status',
      "string:'i'",
      'comment:-- from',
    ])
  })

  it('dá um tipo próprio a SELECT, INSERT, UPDATE e DELETE', () => {
    expect(classify('insert into t (a) values (1)')).toEqual([
      'insert:insert',
      'keyword:into',
      'table:t',
      'column:a',
      'keyword:values',
      'number:1',
    ])
    expect(classify('update t set a = 1')[0]).toBe('update:update')
    expect(classify('delete from t')[0]).toBe('delete:delete')
  })

  it('continua textos e comentários na linha seguinte', () => {
    expect(classify("'a\nselect' /* x\nfrom */ from")).toEqual([
      "string:'a",
      "string:select'",
      'comment:/* x',
      'comment:from */',
      'keyword:from',
    ])
  })

  it('não se perde com apóstrofo escapado nem com nomes delimitados', () => {
    expect(classify("'Copo d''água' [select]")).toEqual(["string:'Copo d''água'", 'column:[select]'])
  })

  it('distingue tipo de coluna com o mesmo nome', () => {
    expect(classify('select date, cast(a as date)')).toEqual([
      'select:select',
      'column:date',
      'function:cast',
      'column:a',
      'keyword:as',
      'type:date',
    ])
  })
})
