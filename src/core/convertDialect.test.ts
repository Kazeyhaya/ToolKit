import { describe, expect, it } from 'vitest'
import { convertDialect } from './convertDialect'
import type { DialectId } from './dialects'
import { evaluate, type CellValues } from './excel/evaluate'
import { parseFormula } from './excel/parseFormula'
import { generateFormula, type ValueChoices } from './excel/toFormula'
import { formulaToSql } from './excel/toSql'
import { DEFAULT_SETTINGS, type FormatSettings, type Settings } from './settings'

const convert = (sql: string, dialect: DialectId) => convertDialect(sql, dialect).sql
const messages = (sql: string, dialect: DialectId) =>
  convertDialect(sql, dialect).issues.map(({ level, message }) => `${level}: ${message}`).join('\n')

const settingsFor = (dialect: DialectId, format: Partial<FormatSettings> = {}): Settings => ({
  ...DEFAULT_SETTINGS,
  mode: 'excel',
  database: { ...DEFAULT_SETTINGS.database, dialect },
  format: { ...DEFAULT_SETTINGS.format, keywordCase: 'preserve', ...format },
})

describe('Adaptar o comando ao banco', () => {
  it('termina com ; só um comando inteiro, e não um trecho', () => {
    const end = (sql: string) => convertDialect(sql, 'postgres', true).sql
    expect(end('select a from t where b = 1')).toBe('select a from t where b = 1;')
    expect(end('(select 1) union (select 2)')).toBe('(select 1) union (select 2);')
    expect(end("b in ('1')")).toBe("b in ('1')")
    expect(end("('1')")).toBe("('1')")
  })

  it('troca o limite de linhas', () => {
    const top = 'select top 10 a from t where b = 1 order by a;'
    expect(convert(top, 'sqlserver')).toBe(top)
    expect(convert(top, 'postgres')).toBe('select a from t where b = 1 order by a LIMIT 10;')
    expect(convert(top, 'oracle')).toBe('select a from t where b = 1 order by a FETCH FIRST 10 ROWS ONLY;')
    expect(convert('select distinct a from t limit 5', 'sqlserver')).toBe('select distinct TOP 5 a from t')
    expect(convert('select distinct a from t\nlimit 5', 'oracle')).toBe('select distinct a from t FETCH FIRST 5 ROWS ONLY')
    expect(convert('select a from t fetch first 3 rows only', 'mysql')).toBe('select a from t LIMIT 3')
    expect(convert('select a from t fetch first 3 rows only', 'sqlserver')).toBe('select TOP 3 a from t')
    expect(convert('select distinct top (5) a from t -- fim', 'mysql')).toBe('select distinct a from t LIMIT 5 -- fim')
  })

  it('troca o limite dentro da subconsulta certa', () => {
    expect(convert('update t set a = (select top 1 b from c where d = (1)) where e = 2', 'postgres')).toBe(
      'update t set a = (select b from c where d = (1) LIMIT 1) where e = 2',
    )
    expect(convert('update t set a = (select b from c limit 1) where e = 2', 'sqlserver')).toBe(
      'update t set a = (select TOP 1 b from c) where e = 2',
    )
    expect(convert('select top 1 getdate()', 'mysql')).toBe('select CURRENT_TIMESTAMP LIMIT 1')
  })

  it('não mexe no limite quando o sentido poderia mudar', () => {
    const cases: [string, DialectId][] = [
      ['select top 10 percent a from t', 'postgres'],
      ['select top 1 with ties a from t order by a', 'postgres'],
      ['select top 1 a from t union select b from c', 'postgres'],
      ['select a from t limit 5 offset 10', 'sqlserver'],
      ['select a from t limit 5, 10', 'sqlserver'],
      ['delete from t where a = 1 limit 5', 'sqlserver'],
      ['select a from t union select b from c limit 5', 'sqlserver'],
      ['select a from t union select top 1 b from c', 'postgres'],
      ['select top 1 a from t\nselect b from c', 'postgres'],
      ['delete top 5 from t', 'postgres'],
    ]
    for (const [sql, dialect] of cases) {
      expect(convert(sql, dialect)).toBe(sql)
      expect(messages(sql, dialect)).toContain('warning: Confira')
    }
    expect(messages('select top from t', 'postgres')).toContain('Não achei nada')
  })

  it('troca funções só quando o resultado é o mesmo', () => {
    expect(convert('select isnull(a, f(1, 2)), getdate() from t', 'postgres')).toBe(
      'select COALESCE(a, f(1, 2)), CURRENT_TIMESTAMP from t',
    )
    expect(convert('select nvl(a, 0), sysdate from t', 'sqlserver')).toBe('select COALESCE(a, 0), GETDATE() from t')
    expect(convert('select ifnull(a, 0), now() from t', 'oracle')).toBe('select COALESCE(a, 0), SYSDATE from t')
    expect(convert('select isnull(a, 0) from t', 'sqlserver')).toBe('select isnull(a, 0) from t')
    for (const sql of ['select isnull(a) from t', 'select getdate() - 1 from t']) {
      expect(convert(sql, 'postgres')).toBe(sql)
      expect(messages(sql, 'postgres')).toContain('warning')
    }
  })

  it('troca os delimitadores de nomes', () => {
    const sql = "update [t] set [c_marca] = '[x]' where [order] = 1 and [a b] = 2"
    expect(convert(sql, 'postgres')).toBe(`update t set c_marca = '[x]' where "order" = 1 and "a b" = 2`)
    expect(convert(sql, 'mysql')).toBe("update `t` set `c_marca` = '[x]' where `order` = 1 and `a b` = 2")
    expect(convert('update `t` set `a` = 1', 'sqlserver')).toBe('update [t] set [a] = 1')
    expect(convert('select v[1], v[i] from t', 'postgres')).toBe('select v[1], v[i] from t')
    expect(messages('select "a" from t', 'mysql')).toContain('aspas duplas')
  })

  it('ajusta datas só em campos de data', () => {
    const sql = "update t set d_venda = '2026-01-31', c_texto = '2026-01-31' where a = 1"
    expect(convert(sql, 'sqlserver')).toContain("d_venda = '20260131', c_texto = '2026-01-31'")
    expect(convert(sql, 'oracle')).toContain("d_venda = DATE '2026-01-31', c_texto = '2026-01-31'")
    expect(convert(sql, 'postgres')).toBe(sql)
    expect(convert("select a from t where x = DATE '2026-01-31'", 'sqlserver')).toBe("select a from t where x = '20260131'")
    expect(convert("select a from t where d_x = DATE '2026-01-31'", 'oracle')).toContain("= DATE '2026-01-31'")
  })

  it('avisa o que precisa de troca manual', () => {
    const cases: [string, DialectId, string][] = [
      ["select a + 'x' from t", 'postgres', 'textos unidos com +'],
      ["select a || 'x' from t", 'mysql', '||'],
      ['select dateadd(day, 1, a) from t', 'postgres', 'DATEADD'],
      ['select datediff(day, a, b) from t', 'mysql', 'DATEDIFF'],
      ['select convert(varchar(10), a) from t', 'mysql', 'CONVERT'],
      ['select a::numeric from t', 'sqlserver', '::numeric'],
      ['select a from [dbo].[t]', 'postgres', 'dbo'],
      ['update t set a = 1 from t x join c on c.a = x.a', 'postgres', 'UPDATE com FROM'],
      ['update t set a = c.a from c where c.b = t.b', 'mysql', 'UPDATE com FROM'],
    ]
    for (const [sql, dialect, text] of cases) expect(messages(sql, dialect)).toContain(text)
    expect(messages('update t set a = c.a from c where c.b = t.b', 'postgres')).not.toContain('warning')
    expect(messages('select datediff(a, b) from t', 'mysql')).not.toContain('warning')
  })

  it('deixa como está com "Padrão SQL" ou com apóstrofo aberto', () => {
    const sql = "select top 1 [a] from t where d_x = '2026-01-31'"
    expect(convertDialect(sql, 'generic')).toEqual({ sql, issues: [] })
    expect(convertDialect("select top 1 [a] from t where b = 'x", 'postgres').issues).toEqual([])
  })
})

describe('Banco escolhido em "SQL e Excel"', () => {
  const run = (sql: string, cells: CellValues, dialect: DialectId, choices: ValueChoices = {}) => {
    const source = generateFormula(sql, settingsFor(dialect), choices).text
    const formula = parseFormula(source)
    return evaluate(formula.root, formula, cells)
  }

  it('muda a fórmula conforme o banco', () => {
    const sql = "update [a_produt] set c_descr = 'x', d_alt = '2026-01-01' where c_codigo = '389'"
    const cells = { A2: String.raw`C:\a d'água`, B2: '05/01/2026', C2: '987' }
    expect(run(sql, cells, 'generic')).toBe(
      String.raw`update [a_produt] set c_descr = 'C:\a d''água', d_alt = '2026-01-05' where c_codigo = '00987'`,
    )
    expect(run(sql, cells, 'sqlserver')).toContain("d_alt = '20260105' where c_codigo = '00987'")
    expect(run(sql, cells, 'postgres')).toBe(
      String.raw`update a_produt set c_descr = 'C:\a d''água', d_alt = '2026-01-05' where c_codigo = '00987';`,
    )
    expect(run(sql, cells, 'mysql')).toContain(String.raw`'C:\\a d''água'`)
    expect(run(sql, cells, 'oracle')).toContain("d_alt = DATE '2026-01-05'")
  })

  it('põe DATE no Oracle também em data escolhida à mão', () => {
    const choices: ValueChoices = { 'x#1': { treatment: 'date' } }
    const cells = { B4: '05/01/2026' }
    expect(run("delete from t where x = '{B4}'", cells, 'oracle', choices)).toBe("delete from t where x = DATE '2026-01-05';")
    expect(run("delete from t where x = DATE '{B4}'", cells, 'oracle', choices)).toBe(
      "delete from t where x = DATE '2026-01-05';",
    )
    expect(run("delete from t where x = DATE '{B4}'", cells, 'sqlserver', choices)).toBe("delete from t where x = '20260105'")
  })

  it('completa o código até 5 dígitos, sem somar 5 zeros', () => {
    const sql = "delete from a_produt where c_codigo = '1'"
    for (const [typed, expected] of [['7', '00007'], ['987', '00987'], ['1987', '01987'], ['12345', '12345'], ['00987', '00987']]) {
      expect(run(sql, { A2: typed }, 'sqlserver')).toBe(`delete from a_produt where c_codigo = '${expected}'`)
    }
  })

  it('aplica as maiúsculas escolhidas na fórmula', () => {
    const sql = "update t set a = isnull(b, 'x') where c = 'y'"
    const text = (format: Partial<FormatSettings>) => generateFormula(sql, settingsFor('sqlserver', format), {}).text
    expect(text({ keywordCase: 'upper' })).toContain('="UPDATE t SET a = isnull(b, ')
    expect(text({ functionCase: 'upper' })).toContain('="update t set a = ISNULL(b, ')
    expect(text({})).toContain('="update t set a = isnull(b, ')
  })

  it('muda o SQL que sai da fórmula', () => {
    const formula = `="select top 1 [a] from t where d_x = '"&TEXT(A1;"yyyy-mm-dd")&"'"`
    const sql = (dialect: DialectId) => formulaToSql(formula, settingsFor(dialect), { A1: '2026-01-31' }).text.replace(/\s+/g, ' ')
    expect(sql('sqlserver')).toBe("select top 1 [a] from t where d_x = '20260131'")
    expect(sql('postgres')).toBe("select a from t where d_x = '2026-01-31' LIMIT 1")
    expect(sql('oracle')).toBe("select a from t where d_x = DATE '2026-01-31' FETCH FIRST 1 ROWS ONLY")
  })
})
