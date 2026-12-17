import { describe, expect, it } from 'vitest'
import { DIALECTS } from '../dialects'
import { DEFAULT_SETTINGS, type ExcelSettings } from '../settings'
import { evaluate, type CellValues } from './evaluate'
import { parseFormula } from './parseFormula'
import { readSqlValues } from './sqlValues'
import { columnName } from './references'
import { sqlToFormula, type ValueChoices } from './toFormula'
import { formulaToSql, isFormula } from './toSql'

const toFormula = (sql: string, choices: ValueChoices = {}, options: Partial<ExcelSettings> = {}) =>
  sqlToFormula(sql, { ...DEFAULT_SETTINGS.excel, ...options }, choices)

const calculate = (source: string, cells: CellValues = {}) => {
  const formula = parseFormula(source)
  return evaluate(formula.root, formula, cells)
}
const toSql = (formula: string, cells: CellValues = {}) =>
  formulaToSql(formula, { ...DEFAULT_SETTINGS, mode: 'excel' }, cells)
const flat = (sql: string) => sql.replace(/\s+/g, ' ').replaceAll('( ', '(').replaceAll(' )', ')')

/** Fórmula enviada por quem pediu a ferramenta. */
const REAL_FORMULA = `="UPDATE a_tabncm SET c_seqtrib = (SELECT c_seq FROM a_trib_rt WHERE c_ibs_cst = '"&SUBSTITUTE(E4;"'";"")&"' AND c_ibs_classtrib = '"&SUBSTITUTE(F4;"'";"")&"') WHERE c_codigo = '"&TEXT(VALUE(SUBSTITUTE(A4;"'";""));"00000")&"';"`
const REAL_SQL =
  "UPDATE a_tabncm SET c_seqtrib = (SELECT c_seq FROM a_trib_rt WHERE c_ibs_cst = '200' AND c_ibs_classtrib = '200032') WHERE c_codigo = '30049099';"

describe('SQL para fórmula', () => {
  it('monta a fórmula pedida', () => {
    const { text, issues } = toFormula(
      REAL_SQL,
      {
        'c_ibs_cst#1': { column: 'e', treatment: 'text' },
        'c_ibs_classtrib#1': { column: 'F', treatment: 'text' },
        'c_codigo#1': { column: 'A', digits: 5 },
      },
      { row: 4, apostrophe: 'remove' },
    )
    expect(text).toBe(REAL_FORMULA)
    const multiline = toFormula(REAL_SQL.replace('(SELECT', '(\n  SELECT').replace("') WHERE", "'\n) WHERE"))
    expect(multiline.text).toBe(toFormula(REAL_SQL).text)
    expect(issues).toMatchObject([{ level: 'success' }])
  })

  it('sugere colunas em ordem e o tratamento pelo valor', () => {
    const { values } = toFormula("update t set a = 'x', b = 1.5, d = '2026-12-31', e = -3 where cod = '00389'")
    expect(values.map(({ value, column, treatment }) => [value.field, value.raw, column, treatment])).toEqual([
      ['a', "'x'", 'A', 'text'],
      ['b', '1.5', 'B', 'number'],
      ['d', "'2026-12-31'", 'C', 'date'],
      ['e', '-3', 'D', 'number'],
      ['cod', "'00389'", 'E', 'code'],
    ])
    expect(values[4].digits).toBe(5)
  })

  it('devolve o SQL original quando as células têm os mesmos valores', () => {
    const cases: [sql: string, cells: CellValues][] = [
      [REAL_SQL, { A2: '200', B2: '200032', C2: '30049099' }],
      ["update t set a = 'Copo d''água', b = 12.5 where c = '00007'", { A2: "Copo d'água", B2: '12,5', C2: '7' }],
      ["insert into t (a, b) values ('x', '20261231')", { A2: 'x', B2: '31/12/2026' }],
      ["update t set a = '2026-01-05' where b = N'y'", { A2: '05/01/2026', B2: 'y' }],
      [`update [t] set "col" = '5"' where a = 1`, { A2: '5"', B2: '1' }],
      [`update t set a = 'x', ${'b = b + 0, '.repeat(60)}c = 2 where d = -3`, { A2: 'x', B2: '2', C2: '-3' }],
    ]
    for (const language of ['en', 'pt'] as const) {
      for (const [sql, cells] of cases) {
        expect(calculate(toFormula(sql, {}, { language }).text, cells)).toBe(sql)
      }
    }
  })

  it('reconhece os campos de INSERT, IN, LIKE e BETWEEN', () => {
    const fields = (sql: string) =>
      readSqlValues(sql).values.map(({ field, raw, isCandidate }) => `${field} ${raw} ${isCandidate}`)
    expect(fields("insert into t (a, [b c]) values ('1', isnull(2, 3)), ('4', 5)")).toEqual([
      "a '1' true",
      'isnull 2 false',
      'isnull 3 false',
      "a '4' true",
      'b c 5 true',
    ])
    expect(
      fields("select top 10 * from t where a in ('1','2') and b like '%x%' and c between 1 and 2 and d = 'y'"),
    ).toEqual(['top 10 false', "a '1' false", "a '2' false", "b '%x%' true", 'c 1 true', 'c 2 true', "d 'y' true"])
    expect(fields('update t set n = n + 5 where 1 = 1')).toEqual(['n 5 false', 'n 1 false', 'n 1 false'])
  })

  it('aceita células escritas no SQL', () => {
    const { text } = toFormula("update t set a = '{E4}', b = {$C$4} where c like '%{D4}%'")
    expect(text).toBe(
      `="update t set a = '"&SUBSTITUTE(E4;"'";"''")&"', b = "&SUBSTITUTE(C4;",";".")&" where c like '%"&SUBSTITUTE(D4;"'";"''")&"%'"`,
    )
    expect(toFormula("update t set a = '{E}' where b = 'x'", {}, { row: 9 }).text).toContain('SUBSTITUTE(E9;')
  })

  it('usa funções em português e vírgula', () => {
    const { text } = toFormula("delete from t where c = '007'", {}, { language: 'pt', separator: 'comma' })
    expect(text).toBe(`="delete from t where c = '"&TEXTO(VALOR(SUBSTITUIR(A2,"'","")),"000")&"'"`)
  })

  it('fica em uma linha e divide textos longos', () => {
    const { text, issues } = toFormula(
      `update t -- nota\nset a = 'x',\n  ${'"nome" = null, '.repeat(40)}\n  b = 'l1\nl2'\nwhere c = 1`,
      { 'b#1': { column: '' } },
    )
    expect(text).not.toMatch(/[\r\n]/)
    expect(text).not.toContain('nota')
    expect(text).toContain(`'l1"&CHAR(10)&"l2'`)
    for (const piece of text.match(/"(?:[^"]|"")*"/g) ?? []) expect(piece.length - 2).toBeLessThanOrEqual(255)
    expect(issues.some(({ message }) => message.includes('comentários'))).toBe(true)
  })

  it('bloqueia o que o Excel não aceita e avisa sobre riscos', () => {
    const sql = 'update t set a = 1 where b = 2'
    for (const column of ['A0', '4C', 'C$', 'A1048577', 'XFE4']) {
      expect(toFormula(sql, { 'a#1': { column } }).blocked).toContain('coluna')
    }
    expect(toFormula(sql, { 'a#1': { column: 'XFE' } }).blocked).toContain('coluna')
    const long = `update t set a = '${'x'.repeat(9000)}' where b = 1`
    expect(toFormula(long, { 'a#1': { column: '' } }).blocked).toContain('longa')
    expect(toFormula("update t\nset a = 'x").issues[0]).toMatchObject({ level: 'error', lines: [2] })
    expect(toFormula("update t set a = 'sem where'").issues[0].message).toContain('não tem WHERE')
    expect(toFormula('select a from t').issues[0].message).toContain('Nenhum valor')
  })

  it('avisa quando campos diferentes usam a mesma coluna', () => {
    const sql = "update t set a = 'x' where cod = '00389'"
    expect(toFormula(sql).issues).toHaveLength(1)
    expect(toFormula(sql, { 'cod#1': { column: 'a' } }).issues[0]).toMatchObject({
      level: 'warning',
      message: 'A coluna A está em mais de um campo: a, cod. Confira se é isso mesmo.',
    })
  })

  it('usa a célula exata e, só com a coluna, a linha dos parâmetros', () => {
    const sql = "update t set a = 'x' where b = 'y'"
    const exact = toFormula(sql, { 'a#1': { column: 'c4' }, 'b#1': { column: 'A4' } })
    expect(exact.text).toBe(`="update t set a = '"&SUBSTITUTE(C4;"'";"''")&"' where b = '"&SUBSTITUTE(A4;"'";"''")&"'"`)
    expect(exact.issues).toMatchObject([{ level: 'success', message: expect.stringContaining('linha 4') }])

    const mixed = toFormula(sql, { 'a#1': { column: 'C4' } })
    expect(mixed.text).toContain('SUBSTITUTE(B2;')
    expect(mixed.issues[0]).toMatchObject({ level: 'warning', message: expect.stringContaining('C4, B2') })

    const fixed = toFormula(sql, { 'a#1': { column: '$C$4' } })
    expect(fixed.text).toContain('SUBSTITUTE($C$4;')
    expect(fixed.issues).toMatchObject([{ level: 'success', message: expect.stringContaining('linha 2') }])
    expect(toFormula(sql, { 'a#1': { column: 'A4' }, 'b#1': { column: '$A$4' } }).issues[0].message).toContain(
      'A célula A4 está em mais de um campo',
    )
  })

  it('completa o código do produto com zeros, sem mexer nos outros códigos', () => {
    const digits = (sql: string, options?: Partial<ExcelSettings>) =>
      toFormula(sql, {}, options).values.map(({ treatment, digits }) => `${treatment} ${digits}`)
    expect(digits("update a_produt set c_icms = '200' where c_codigo = '389'")).toEqual(['code 3', 'code 5'])
    expect(digits("update dbo.a_produt set x = 1 where c_codigo = '{A4}'")).toEqual(['number 1', 'code 5'])
    expect(digits("update p set x = 'a' from [dbo].[a_produt] p where p.c_codigo = '1'")[1]).toBe('code 5')
    expect(digits("insert into a_precos (c_codprod, c_tabela) values ('7', '01')")).toEqual(['code 5', 'code 2'])
    expect(digits("update a_tbicms set x = 'a' where c_codigo = '10'")[1]).toBe('code 2')
    expect(digits("delete from a_produt where c_codigo = '1234567'")).toEqual(['code 7'])
    expect(digits("delete from a_produt where c_codigo = '389'", { productDigits: 0 })).toEqual(['code 3'])
    // A subconsulta tem a própria tabela; depois dela vale de novo a de fora.
    expect(
      digits("update a_tbicms set x = (select y from a_produt where c_codigo = '1') where c_codigo = '10'"),
    ).toEqual(['code 5', 'code 2'])
  })

  it('completa com zeros também quando o SQL vem com o código vazio', () => {
    const sql = "update a_produt set c_codncm = '' where c_codigo = ''"
    const { text, values } = toFormula(sql, { 'c_codncm#1': { column: 'B3' }, 'c_codigo#1': { column: 'A3' } })
    expect(values.map(({ treatment }) => treatment)).toEqual(['code', 'code'])
    for (const [typed, code] of [['7349', '07349'], ['453', '00453'], ['12448', '12448'], ['07349', '07349']]) {
      expect(calculate(text, { A3: typed, B3: '15159090' })).toBe(
        `update a_produt set c_codncm = '15159090' where c_codigo = '${code}'`,
      )
    }
    const treatment = (code: string) =>
      toFormula(`delete from a_produt where c_codigo = '${code}'`).values[0].treatment
    expect(treatment('codigo')).toBe('code')
    expect(treatment('A12')).toBe('text')
  })

  it('completa o NCM até 8 dígitos, mesmo com pontos ou com o SQL vazio', () => {
    for (const sample of ['', 'ncm', '15159090', '2013000']) {
      const { text, values } = toFormula(`update a_produt set c_codncm = '${sample}'`)
      expect(values[0]).toMatchObject({ treatment: 'code', digits: 8 })
      for (const typed of ['2013000', '02013000', '0201.30.00']) {
        expect(calculate(text, { A2: typed })).toBe("update a_produt set c_codncm = '02013000'")
      }
    }
    const treatment = (sql: string) => toFormula(sql).values.map(({ treatment, digits }) => `${treatment} ${digits}`)
    expect(treatment("delete from a_tabncm where c_codigo = ''")).toEqual(['code 8'])
    expect(treatment("delete from t where c_codncm = '0201'")).toEqual(['code 4'])
    expect(treatment("delete from t where c_codncm = '0201.30.00'")[0]).toContain('text')
    expect(treatment("delete from t where c_ncm_desc = ''")[0]).toContain('text')
  })

  it('adiciona sempre a mesma quantidade de zeros quando pedido', () => {
    const sql = "delete from a_produt where c_codigo = ''"
    const { text } = toFormula(sql, { 'c_codigo#1': { treatment: 'zeros' } })
    expect(text).toBe(`="delete from a_produt where c_codigo = '00000"&SUBSTITUTE(A2;"'";"")&"'"`)
    for (const [typed, code] of [['987', '00000987'], ['12448', '0000012448'], ['00987', '0000000987']]) {
      expect(calculate(text, { A2: typed })).toBe(`delete from a_produt where c_codigo = '${code}'`)
    }
    const unquoted = toFormula('delete from t where c_codigo = 3', { 'c_codigo#1': { treatment: 'zeros', zeros: 2 } })
    expect(calculate(unquoted.text, { A2: '7' })).toBe("delete from t where c_codigo = '007'")
  })

  it('coloca aspas no código que estava como número', () => {
    const { text, issues } = toFormula('delete from a_produt where c_codigo = 389')
    expect(calculate(text, { A2: '389' })).toBe("delete from a_produt where c_codigo = '00389'")
    expect(calculate(text, { A2: '00389' })).toBe("delete from a_produt where c_codigo = '00389'")
    expect(issues[0].message).toContain('aspas em c_codigo')
  })

  it('nomeia as colunas como o Excel', () => {
    expect([0, 25, 26, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA'])
  })
})

describe('Intervalo para IN', () => {
  const IN = "select * from a_produt where c_codigo in ('')"
  const A = { 'c_codigo#1': { column: 'A1:A100' } }
  const messages = (result: { issues: { message: string }[] }) => result.issues.map(({ message }) => message).join('\n')

  it('junta os códigos do intervalo, com aspas, vírgula e zeros', () => {
    const { text, values, blocked } = toFormula(IN, A)
    expect(text).toBe(
      `="select * from a_produt where c_codigo in ("&TEXTJOIN(",";TRUE;INDEX(REPT("'"&TEXT(TRIM(SUBSTITUTE($A$1:$A$100;"'";""));"00000")&"'";TRIM($A$1:$A$100)<>"");0;0))&")"`,
    )
    expect(blocked).toBeUndefined()
    expect(values[0]).toMatchObject({ treatment: 'code', digits: 5, quotes: true })
    // Cabeçalho, código com letra e célula vazia não estragam a lista.
    expect(calculate(text, { 'A1:A100': "Código;987; '12448;;A12" })).toBe(
      "select * from a_produt where c_codigo in ('Código','00987','12448','A12')",
    )
  })

  it('calcula o mesmo nos dois idiomas e em cada tratamento', () => {
    const run = (sql: string, choice: ValueChoices[string], items: string, dialect?: keyof typeof DIALECTS) => {
      const results = (['en', 'pt'] as const).map((language) => {
        const settings = { ...DEFAULT_SETTINGS.excel, language }
        const choices = { 'c#1': { column: 'B2:B9', ...choice } }
        return calculate(sqlToFormula(sql, settings, choices, dialect && DIALECTS[dialect]).text, { 'B2:B9': items })
      })
      expect(results[0]).toBe(results[1])
      return results[0]
    }
    expect(run("c in ('x')", {}, "Copo d'água;Pá")).toBe("c in ('Copo d''água','Pá')")
    expect(run('c in (1)', {}, '10;2,5')).toBe('c in (10,2.5)')
    expect(run('c in (1)', { quotes: true, spaced: true }, '10;20')).toBe("c in ('10', '20')")
    expect(run("c in ('1')", { treatment: 'zeros', zeros: 5 }, '987')).toBe("c in ('00000987')")
    expect(run("c in ('2026-01-01')", {}, '31/12/2026')).toBe("c in ('2026-12-31')")
    expect(run("c in ('2026-01-01')", {}, '31/12/2026', 'oracle')).toBe("c in (DATE '2026-12-31')")
    expect(run("c in ('x')", {}, 'a\\b', 'mysql')).toBe("c in ('a\\\\b')")
  })

  it('troca a lista inteira, e a igualdade do WHERE por IN', () => {
    const cells = { 'A1:A100': '1 2' }
    const run = (sql: string, choices: ValueChoices = A) => calculate(toFormula(sql, choices).text, cells)
    expect(run("select 1 from a_produt where c_codigo in ('1', '2', n'3') and x = 1")).toContain("in ('00001','00002') and x = 1")
    expect(run("select 1 from a_produt where c_codigo not in ()")).toContain("not in ('00001','00002')")
    expect(run("update a_produt set c_codncm = '15159090' where c_codigo = '7349';")).toBe(
      "update a_produt set c_codncm = '15159090' where c_codigo IN ('00001','00002');",
    )
    expect(run("select 1 from a_produt where (c_codigo <> N'7349') order by 1")).toContain("(c_codigo NOT IN ('00001','00002')) order")
    expect(run("select 1 from a_produt where c_codigo in ('{A1:A100}')", {})).toContain("in ('00001','00002')")
    expect(messages(toFormula("select 1 from a_produt where c_codigo = ''", A))).toContain('Troquei = por IN')
    const { values } = toFormula("select * from a_produt where c_codigo in ('1', '2')", A)
    expect(values.map(({ isReplaced }) => isReplaced)).toEqual([false, true])
  })

  it('aceita outras formas de escrever o intervalo', () => {
    const written = (column: string) => toFormula(IN, { 'c_codigo#1': { column } }).values[0].range?.name
    for (const text of ['a1:a100', '$A$1:$A$100', 'A1-A100', 'a1 até a100', 'A1ATEA100', 'A100:A1']) {
      expect(written(text), text).toBe('A1:A100')
    }
    expect(toFormula(IN, { 'c_codigo#1': { column: 'AA3:B1' } }).values[0].range).toEqual({
      name: 'B1:AA3',
      reference: '$B$1:$AA$3',
      size: 78,
    })
    expect(toFormula(IN, { 'c_codigo#1': { column: 'ATE' } }).values[0].cell).toBe('ATE2')
  })

  it('bloqueia o intervalo onde só cabe um valor, e o incompleto', () => {
    const range = { column: 'A1:A9' }
    const blocked = [
      toFormula("update t set a = 'x' where b = 1", { 'a#1': range }),
      toFormula("insert into t (a) values ('x')", { 'a#1': range }),
      toFormula("select 1 from t where a like 'x'", { 'a#1': range }),
      toFormula('select 1 from t where a = 5 + 1', { 'a#1': range }),
      toFormula("select 1 from t where b = c and a >= 'x'", { 'a#1': range }),
      toFormula("select 1 from t where a in (select b from u where c >= 'x')", { 'c#1': range }),
    ]
    for (const result of blocked) {
      expect(result.blocked).toContain('Corrija')
      expect(messages(result)).toContain('só aceita um')
    }
    for (const column of ['A:A', 'A1:', 'A1:100', 'A1:A1048577']) {
      expect(messages(toFormula(IN, { 'c_codigo#1': { column } })), column).toContain('intervalo completo')
    }
  })

  it('mostra como colar e avisa sobre os limites', () => {
    const run = (column: string, extra = {}, dialect = DIALECTS.postgres) =>
      messages(sqlToFormula(IN, DEFAULT_SETTINGS.excel, { 'c_codigo#1': { column, ...extra } }, dialect))
    expect(run('A1:A100')).toContain('fora de A1:A100. Não precisa arrastar')
    expect(run('A1:A100')).toContain('Excel 2019')
    expect(run('A1:A4000')).not.toContain('#VALOR!. Divida')
    expect(run('A1:A5000')).toContain('intervalos de até 4.000 células')
    expect(run('A1:A1001', {}, DIALECTS.oracle)).toContain('até 1.000 itens')
    expect(run('A1:A100', { quotes: false })).toContain('descarta os zeros')
    expect(messages(toFormula(IN))).toContain('escreva um intervalo, como A1:A100, em c_codigo')
  })

  it('volta da fórmula para o SQL', () => {
    const { text } = toFormula(IN, A)
    const { text: marked, cells } = toSql(text)
    expect(flat(marked)).toContain('c_codigo IN ({A1:A100})')
    expect(cells).toHaveLength(1)
    expect(cells[0].name).toBe('A1:A100')
    expect(flat(toSql(text, { 'A1:A100': '7349, 12448' }).text)).toContain("c_codigo IN ('07349', '12448')")
    expect(calculate(`=TEXTJOIN(",",TRUE,IF(A1:A3="","","'"&A1:A3&"'"))`, { 'A1:A3': 'a;;b' })).toBe("'a','b'")
  })
})

describe('Fórmula para SQL', () => {
  it('calcula a fórmula pedida', () => {
    const { text, issues, cells } = toSql(REAL_FORMULA, { E4: '200', F4: '200032', A4: "'30049099" })
    expect(flat(text)).toBe(REAL_SQL)
    expect(text.split('\n').length).toBeGreaterThan(5)
    expect(issues).toMatchObject([{ level: 'info', message: expect.stringContaining('Não achei nada para adaptar') }])
    expect(cells).toEqual([
      { name: 'E4', usage: `SUBSTITUTE(E4;"'";"")` },
      { name: 'F4', usage: `SUBSTITUTE(F4;"'";"")` },
      { name: 'A4', usage: `TEXT(VALUE(SUBSTITUTE(A4;"'";""));"00000")` },
    ])
  })

  it('mostra as células que ainda não têm valor', () => {
    const { text, issues } = toSql(REAL_FORMULA, { E4: '200', F4: '' })
    expect(text).toContain("c_ibs_cst = '200'")
    expect(text).toContain("c_ibs_classtrib = '{F4}'")
    expect(text).toContain("c_codigo = '{A4}'")
    expect(issues[0].message).toContain('{F4}, {A4} marcam')
  })

  it('lê português, CONCATENAR, outra aba e cifrões', () => {
    const formula = `=CONCATENAR("delete from t where a = '";TEXTO($A$1;"00000");"' and b = ";'Minha aba'!b2)`
    expect(toSql(formula, { A1: '7', "'Minha aba'!B2": '3' }).text).toBe(
      "DELETE FROM t\nWHERE\n  a = '00007'\n  AND b = 3",
    )
  })

  it('escolhe o comando completo quando há condição sem valor', () => {
    const formula = `=IF(A1="";"";"update t set a = "&IF(B1="";"NULL";"'"&B1&"'")&" where c = "&A1)`
    const { text, issues } = toSql(formula)
    expect(flat(text)).toBe("UPDATE t SET a = '{B1}' WHERE c = {A1}")
    expect(issues[0].message).toContain('condição')
    expect(flat(toSql(formula, { A1: '5', B1: 'x' }).text)).toBe("UPDATE t SET a = 'x' WHERE c = 5")
  })

  it('explica fórmulas com problema', () => {
    expect(toSql('="update t set a = 1').issues[0].message).toContain('aspas')
    expect(toSql('=“update”').issues[0].message).toContain('aspas curvas')
    expect(toSql('="a"&TEXT(A1;"0"').issues[0].message).toContain('parêntese')
    expect(toSql('="a"&').issues[0].message).toContain('termina antes')
    expect(toSql('="a = "&VALUE(A1)', { A1: 'abc' }).issues[0].message).toContain('#VALOR!')
    const lookup = toSql('="update t set a = "&VLOOKUP(A1;Plan2!B:C;2)&" where b = 1"', { A1: '1' })
    expect(lookup.issues[0].message).toContain('VLOOKUP')
    expect(lookup.text).toContain('a = {A1}')
  })

  it('calcula como o Excel', () => {
    expect(calculate('=TEXT(1234,5;"#.##0,00")')).toBe('1.234,50')
    expect(calculate('=TEXT(A1;"aaaa-mm-dd")', { A1: '05/01/2026' })).toBe('2026-01-05')
    expect(calculate('=TEXT(A1,"yyyymmdd")', { A1: '2026-12-31' })).toBe('20261231')
    expect(calculate('=LEFT("abcd",2)&RIGHT("abcd",1)&MID("abcd",2,2)&LEN("abc")')).toBe('abdbc3')
    expect(calculate('=1+2*3&"-"&-2^2')).toBe('7-4')
    expect(calculate('=SUBSTITUTE("a-b-c","-","",2)&UPPER(TRIM(" x  y "))')).toBe('a-bcX Y')
    expect(calculate('=IFERROR(VALUE("x"),"erro")')).toBe('erro')
    expect(calculate('=A1*2', { A1: '1,5' })).toBe('3')
    expect(calculate('=VALUE(A1)&"x"', { A1: '1.250' })).toBe('1.25x')
    expect(calculate('=TEXT(VALUE(A1);"0000")', { A1: '1.250' })).toBe('1250')
  })

  it('separa fórmula de SQL', () => {
    expect(isFormula(REAL_FORMULA)).toBe(true)
    expect(isFormula('"=""update""&A1"')).toBe(true)
    expect(isFormula(REAL_SQL)).toBe(false)
    expect(toSql('"=""delete from t where a = ""&A1"', { A1: '1' }).text).toContain('a = 1')
  })
})
