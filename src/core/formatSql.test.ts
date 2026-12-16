import { describe, expect, it } from 'vitest'
import type { DialectId } from './dialects'
import { generateSql } from './generate'
import { isSameSql } from './generators/sqlIntegrity'
import { DEFAULT_SETTINGS, type FormatSettings } from './settings'

const run = (sql: string, dialect: DialectId = 'generic', options: Partial<FormatSettings> = {}) =>
  generateSql(sql, {
    ...DEFAULT_SETTINGS,
    mode: 'format',
    database: { ...DEFAULT_SETTINGS.database, dialect },
    format: { ...DEFAULT_SETTINGS.format, ...options },
  })

describe('Formatar SQL', () => {
  it('organiza comandos sem mudar textos nem nomes', () => {
    expect(run("select a,B from t where x='d''a  B' and y in (1,2);delete from t where a=1").sql).toBe(
      [
        'SELECT',
        '  a,',
        '  B',
        'FROM',
        '  t',
        'WHERE',
        "  x = 'd''a  B'",
        '  AND y IN (1, 2);',
        '',
        'DELETE FROM t',
        'WHERE',
        '  a = 1',
      ].join('\n'),
    )
  })

  it('lê a sintaxe de qualquer banco quando nenhum foi escolhido', () => {
    expect(run('select [Cod Prod] from t with (nolock)').sql).toContain('[Cod Prod]')
    expect(run('select a::int from t').sql).toContain('a::INT')
    expect(run("select `a` from t where b = 'it\\'s'").sql).toContain("'it\\'s'")
  })

  it('mantém inteiros os parâmetros de aplicações', () => {
    for (const parameter of [':cod', '@cod', '$1', '#{cod}', '${cod}', '{0}', '%s', '?']) {
      expect(run(`select a from t where b = ${parameter} and c = 1`).sql).toContain(`b = ${parameter}\n`)
    }
  })

  it('mantém GO sozinho na linha e cada lote separado', () => {
    const { sql } = run('select 1\nGO\nselect 2\ngo 5\n', 'sqlserver')
    expect(sql).toBe('SELECT\n  1\nGO\nSELECT\n  2\ngo 5')
  })

  it('preserva comentários sem engolir a linha seguinte', () => {
    const { sql } = run("select a -- d'água\n, b /* x */ from t")
    expect(sql).toMatch(/-- d'água\n/)
    expect(sql).toContain('/* x */')
  })

  it('aponta a linha do erro, contando os lotes anteriores', () => {
    const result = run("select 1\nGO\nselect 2\nfrom t where a = 'x", 'sqlserver')
    expect(result.sql).toBe('')
    expect(result.issues[0]).toMatchObject({ level: 'error', lines: [4] })
    expect(run('select (a from t').issues[0].message).toContain('termina antes')
  })

  it('avisa sobre blocos de código, mas não sobre transações', () => {
    expect(run('declare @x int = 1; if @x > 1 begin select 1 end', 'sqlserver').issues[0].level).toBe('info')
    expect(run('begin; update t set a = 1; commit;').issues).toEqual([])
    expect(run('begin transaction; update t set a = 1; commit;').issues).toEqual([])
  })

  it.each(['upper', 'lower'] as const)('muda só as palavras-chave (%s)', (keywordCase) => {
    const { sql } = run(
      "Select Date, t.Type, c_status From T Where c_status = 'i' And Year = 1 -- Select From\nOrder By Date /* Where */",
      'sqlserver',
      { keywordCase },
    )
    for (const text of ['Date,', 't.Type', "c_status = 'i'", 'Year = 1', '-- Select From', '/* Where */']) {
      expect(sql).toContain(text)
    }
    expect(sql).toContain(keywordCase === 'upper' ? 'ORDER BY\n  Date' : 'order by\n  Date')
  })

  it('continua mudando tipos de dados', () => {
    const { sql } = run('select cast(a as date), convert(date, b), convert(varchar(10), c) from t', 'sqlserver')
    expect(sql).toContain('cast(a AS DATE)')
    expect(sql).toContain('convert(DATE, b)')
    expect(sql).toContain('convert(VARCHAR(10), c)')
  })

  it('aplica os parâmetros de estilo', () => {
    const { sql } = run('SELECT a FROM t WHERE b=1 AND c=2', 'generic', {
      keywordCase: 'lower',
      indent: 4,
      logicalOperator: 'after',
    })
    expect(sql).toBe('select\n    a\nfrom\n    t\nwhere\n    b = 1 and\n    c = 2')
  })
})

describe('isSameSql', () => {
  const same = (before: string, after: string) => isSameSql(before, after, false)

  it('aceita mudanças de espaço e de maiúsculas', () => {
    expect(same('select a,b from t where x=-1', 'SELECT\n  a,\n  b\nFROM t WHERE x = -1')).toBe(true)
    expect(same('a=@p and b=:q and c%2=0', 'a = @p AND b = :q AND c % 2 = 0')).toBe(true)
  })

  it.each([
    ['a = @p', 'a = @ p'],
    ['a = :p', 'a =: p'],
    ['a <= 1', 'a < = 1'],
    ['a - -1', 'a --1'],
    ["a = 'x  y'", "a = 'x y'"],
    ["a = 'X'", "a = 'x'"],
    ["a = N'x'", "a = N 'x'"],
    ['a -- x\n, b', 'a -- x , b'],
    ['a || b', 'a | | b'],
    ['select ab', 'select a b'],
    ['a, b', 'a'],
  ])('recusa %j virando %j', (before, after) => {
    expect(same(before, after)).toBe(false)
  })
})
