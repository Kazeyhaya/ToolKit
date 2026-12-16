import { describe, expect, it } from 'vitest'
import { generateSql } from './generate'
import {
  DEFAULT_SETTINGS,
  mergeSettings,
  type CodeSettings,
  type DatabaseSettings,
  type InSettings,
  type NamingSettings,
  type UpdateSettings,
} from './settings'
import type { GenerationResult } from './types'

interface Overrides {
  codes?: Partial<CodeSettings>
  database?: Partial<DatabaseSettings>
  naming?: Partial<NamingSettings>
}

const runIn = (input: string, options: Partial<InSettings> = {}, shared: Overrides = {}) =>
  generateSql(input, {
    ...DEFAULT_SETTINGS,
    mode: 'in',
    codes: { ...DEFAULT_SETTINGS.codes, ...shared.codes },
    database: { ...DEFAULT_SETTINGS.database, ...shared.database },
    naming: { ...DEFAULT_SETTINGS.naming, ...shared.naming },
    in: { ...DEFAULT_SETTINGS.in, ...options },
  })

const runUpdate = (input: string, options: Partial<UpdateSettings> = {}, shared: Overrides = {}) =>
  generateSql(input, {
    ...DEFAULT_SETTINGS,
    mode: 'update',
    codes: { ...DEFAULT_SETTINGS.codes, ...shared.codes },
    database: { ...DEFAULT_SETTINGS.database, ...shared.database },
    naming: { ...DEFAULT_SETTINGS.naming, ...shared.naming },
    update: { ...DEFAULT_SETTINGS.update, ...options },
  })

/** Atalho para o UPDATE com NCM em qualquer ordem. */
const runNcm = (input: string, options: Partial<UpdateSettings> = {}) =>
  runUpdate(input, { source: 'ncm', ...options })

/** Atalho para o UPDATE por posição das colunas. */
const runColumns = (input: string, options: Partial<UpdateSettings> = {}, shared: Overrides = {}) =>
  runUpdate(input, { source: 'columns', table: 't', valueField: 'f', keyField: 'k', ...options }, shared)

const messages = (result: GenerationResult) => result.issues.map((issue) => issue.message).join('\n')

describe('Lista para IN', () => {
  it('mantém a saída do formatador original', () => {
    const result = runIn('CodProd\n389\n378\n157\n389')
    expect(result.sql).toBe("CodProd IN (\n'00389', '00378', '00157'\n)")
    expect(result.stats).toEqual(['3 códigos', '1 duplicado removido', 'Nome da coluna: CodProd'])
    expect(result.issues).toEqual([])
  })

  it('não gera nada com a entrada vazia', () => {
    expect(runIn('  \n ')).toEqual({ sql: '', stats: [], issues: [] })
  })

  it('aceita códigos com aspas e separadores misturados', () => {
    expect(runIn(`'1', "2";3 4`).sql).toBe("IN (\n'00001', '00002', '00003', '00004'\n)")
  })

  it('informa a linha dos itens ignorados', () => {
    const result = runIn('10\nabc\n20')
    expect(result.sql).toContain("'00010', '00020'")
    expect(result.issues[0]).toMatchObject({ level: 'warning', lines: [2] })
  })

  it('recusa números abreviados pelo Excel em vez de quebrá-los', () => {
    const result = runIn('7,89E+12\n15')
    expect(result.sql).toBe("IN (\n'00015'\n)")
    expect(result.issues[0]).toMatchObject({ level: 'error', lines: [1] })
  })

  it('quebra linhas, recua e põe a vírgula no início', () => {
    const result = runIn('1 2 3', { perLine: 2, indent: 2, commaStart: true }, { codes: { zeros: 'keep' } })
    expect(result.sql).toBe("IN (\n  '1', '2'\n  , '3'\n)")
  })

  it('remove zeros sem apagar o próprio zero', () => {
    expect(runIn('007 000', {}, { codes: { zeros: 'strip' } }).sql).toBe("IN (\n'7', '0'\n)")
  })

  it('ordena pelo valor numérico', () => {
    const shared = { codes: { zeros: 'keep' as const } }
    expect(runIn('10 9 100', { order: 'asc' }, shared).sql).toContain("'9', '10', '100'")
    expect(runIn('10 9 100', { order: 'desc' }, shared).sql).toContain("'100', '10', '9'")
  })

  it('divide listas longas com OR, e com AND no NOT IN', () => {
    const options = { column: 'c', wrapper: 'where' as const, maxPerIn: 2 }
    const shared = { codes: { zeros: 'keep' as const } }
    expect(runIn('1 2 3', options, shared).sql).toBe("WHERE (\nc IN (\n'1', '2'\n)\nOR c IN (\n'3'\n)\n)")
    expect(runIn('1 2 3', { ...options, negate: true }, shared).sql).toBe(
      "WHERE (\nc NOT IN (\n'1', '2'\n)\nAND c NOT IN (\n'3'\n)\n)",
    )
  })

  it('respeita o limite de 1000 itens do Oracle', () => {
    const input = Array.from({ length: 1001 }, (_, i) => i + 1).join('\n')
    const { sql } = runIn(input, { column: 'c', maxPerIn: 5000 }, { database: { dialect: 'oracle' } })
    expect(sql.match(/ IN \(/g)).toHaveLength(2)
  })

  it('monta o SELECT completo e avisa quando faltam nomes', () => {
    expect(runIn('1', { wrapper: 'select', table: 'a_produt', column: 'c_codigo' }).sql).toBe(
      "SELECT *\nFROM a_produt\nWHERE c_codigo IN (\n'00001'\n);",
    )
    expect(runIn('1', { wrapper: 'select' }).issues).toHaveLength(2)
  })

  it('delimita nomes conforme o banco', () => {
    const shared = { database: { dialect: 'sqlserver' as const, quoteIdentifiers: true } }
    expect(runIn('1', { column: 'p.Cod Prod' }, shared).sql).toContain('[p].[Cod Prod] IN')
  })

  it('escapa aspas e barras em códigos alfanuméricos', () => {
    const options = { codeType: 'text' as const, separator: 'line' as const }
    expect(runIn("D'Ávila\nAB 1", options).sql).toBe("IN (\n'D''Ávila', 'AB 1'\n)")
    expect(runIn('A\\B', options, { database: { dialect: 'mysql' } }).sql).toContain("'A\\\\B'")
  })

  it('não confunde código alfanumérico com cabeçalho', () => {
    expect(runIn('ABC\nDEF', { codeType: 'text' }).sql).toBe("IN (\n'ABC', 'DEF'\n)")
    expect(runIn('Codigo\nA1\nB2', { codeType: 'text' }).sql).toBe("Codigo IN (\n'A1', 'B2'\n)")
  })

  it('alerta sobre perda de zeros e SQL inválido sem aspas', () => {
    const shared = { codes: { quote: false } }
    expect(messages(runIn('1', {}, shared))).toContain('zeros à esquerda')
    expect(runIn('AB1', { codeType: 'text' }, shared).issues[0].level).toBe('error')
  })
})

describe('UPDATE com NCM', () => {
  it('mantém a saída do formatador original, em qualquer ordem', () => {
    expect(runNcm('807 2106.90.90\n8536.50.90\t13941').sql).toBe(
      "update a_produt set c_codncm = '21069090' where c_codigo = '00807';\n" +
        "update a_produt set c_codncm = '85365090' where c_codigo = '13941';",
    )
  })

  it('padroniza o NCM com pontos', () => {
    expect(runNcm('807 21069090', { ncmDots: true }).sql).toContain("'2106.90.90'")
  })

  it('separa linhas sem par completo e linhas ambíguas', () => {
    const result = runNcm('Codigo NCM\n807 2106.90.90\n900\n2106.90.90\n10 20 2106.90.90')
    expect(result.stats[0]).toBe('2 UPDATEs')
    expect(result.issues.map((issue) => issue.lines)).toEqual([[3], [4], [5]])
  })
})

describe('UPDATE por colunas', () => {
  it('converte números brasileiros e recusa os inválidos', () => {
    const result = runColumns('1\t1.250,00\n2\t1.5\n3\tabc', { valueType: 'number' })
    expect(result.sql).toBe("update t set f = 1250.00 where k = '00001';")
    expect(result.issues[0]).toMatchObject({ level: 'error', lines: [2, 3] })
  })

  it('não usa a vírgula decimal como separador de colunas', () => {
    expect(runColumns('807 19,90', { valueType: 'number' }).sql).toContain('f = 19.90 where')
  })

  it('valida datas e usa o literal de cada banco', () => {
    const input = '1\t28/02/2026\n2\t31/02/2026'
    const oracle = runColumns(input, { valueType: 'date' }, { database: { dialect: 'oracle' } })
    expect(oracle.sql).toContain("f = DATE '2026-02-28'")
    expect(oracle.issues[0].lines).toEqual([2])
    expect(runColumns(input, { valueType: 'date' }, { database: { dialect: 'sqlserver' } }).sql).toContain(
      "'20260228'",
    )
  })

  it('preserva textos com espaço, apóstrofo e aspas', () => {
    expect(runColumns("807 Copo d'água 5").sql).toContain("f = 'Copo d''água 5'")
    expect(runColumns('807;"Copo; azul"').sql).toContain("f = 'Copo; azul'")
    expect(runColumns('807\tCano 5"').sql).toContain(`f = 'Cano 5"'`)
  })

  it('trata vazios e NULL conforme a escolha', () => {
    expect(runColumns('1\t\n2\tNULL').sql).toBe('')
    expect(runColumns('1\t\n2\tNULL', { empty: 'null' }).sql.match(/= null where/g)).toHaveLength(2)
  })

  it('usa as colunas escolhidas e reconhece o cabeçalho', () => {
    const result = runColumns('Preco\tx\tCod\n5\tx\t9', { keyColumn: 3, valueColumn: 1 })
    expect(result.sql).toBe("update t set f = '5' where k = '00009';")
    expect(result.stats).toContain('Linha 1 lida como cabeçalho')
  })

  it('avisa quando uma linha tem colunas a mais', () => {
    expect(runColumns('1,azul\n2,azul, claro').issues[0]).toMatchObject({ level: 'warning', lines: [2] })
  })

  it('não reaproveita o campo do NCM para outro valor', () => {
    const result = runColumns('1\tA', { valueField: '' })
    expect(result.sql).toContain('set campo =')
    expect(result.issues[0]).toMatchObject({ level: 'error' })
  })

  it('não aceita a mesma coluna para código e valor', () => {
    expect(runColumns('1\t2', { valueColumn: 1 })).toMatchObject({ sql: '', issues: [{ level: 'error' }] })
  })
})

describe('Códigos repetidos no UPDATE', () => {
  const input = '1\tA\n1\tB\n1\tA'
  const valuesOf = (sql: string) => [...sql.matchAll(/f = '(\w)'/g)].map((match) => match[1])

  it('aplica cada política', () => {
    expect(valuesOf(runColumns(input, { conflict: 'first' }).sql)).toEqual(['A'])
    expect(valuesOf(runColumns('1\tA\n1\tB', { conflict: 'last' }).sql)).toEqual(['B'])
    expect(runColumns(input, { conflict: 'skip' }).sql).toBe('')
  })

  it('ao remover duplicados, o último valor colado continua prevalecendo', () => {
    expect(valuesOf(runColumns(input).sql)).toEqual(['B', 'A'])
  })

  it('gera um único WHEN por código no CASE', () => {
    const { sql } = runColumns('1\tA\n1\tB\n2\tC', { style: 'case' })
    expect(sql).toBe(
      "update t\nset f = case k\n  when '00001' then 'B'\n  when '00002' then 'C'\nend\nwhere k in (\n'00001', '00002'\n);",
    )
  })
})

describe('Script de UPDATE', () => {
  it('acrescenta transação, conferência e condições extras', () => {
    const { sql } = runColumns(
      '1\tA',
      {
        transaction: 'rollback',
        previewSelect: true,
        extraSet: 'set d_alter = getdate(),',
        extraWhere: "and filial = '01' or filial = '02'",
      },
      { database: { dialect: 'sqlserver' } },
    )
    expect(sql).toBe(
      [
        'begin transaction;',
        "select k, f\nfrom t\nwhere k in (\n'00001'\n) and (filial = '01' or filial = '02');",
        "update t set f = 'A', d_alter = getdate() where k = '00001' and (filial = '01' or filial = '02');",
        'rollback;',
      ].join('\n'),
    )
  })

  it('não abre transação no Oracle, que já começa em uma', () => {
    const { sql } = runColumns('1\tA', { transaction: 'commit' }, { database: { dialect: 'oracle' } })
    expect(sql).toBe("update t set f = 'A' where k = '00001';\ncommit;")
  })

  it('acusa falta de ponto e vírgula quando o banco exige', () => {
    const shared = { database: { dialect: 'postgres' as const } }
    expect(messages(runColumns('1\tA\n2\tB', { semicolon: false }, shared))).toContain('ponto e vírgula')
  })
})

describe('Prefixos e sufixos', () => {
  const naming = { tablePrefix: 'a_', columnPrefix: 'c_', columnSuffix: '_x' }

  it('completa tabela e colunas, inclusive a do texto colado', () => {
    const { sql } = runIn('codigo\n1', { wrapper: 'select', table: 'dbo.produt', columns: 'codigo, descr' }, { naming })
    expect(sql).toBe("SELECT c_codigo_x, c_descr_x\nFROM dbo.a_produt\nWHERE c_codigo_x IN (\n'00001'\n);")
  })

  it('não repete o prefixo nem altera expressões', () => {
    const shared = { naming: { tablePrefix: 'a_', columnPrefix: 'c_' } }
    expect(runColumns('1\tA', { table: 'A_produt', keyField: 'c_codigo', valueField: 'descr' }, shared).sql).toBe(
      "update A_produt set c_descr = 'A' where c_codigo = '00001';",
    )
    expect(runIn('1', { wrapper: 'select', table: 't', column: 'x', columns: 'count(*)' }, shared).sql).toContain(
      'SELECT count(*)\nFROM a_t',
    )
  })

  it('aplica o prefixo sem separador mesmo quando o nome começa igual', () => {
    expect(runIn('1', { column: 'codigo' }, { naming: { columnPrefix: 'c' } }).sql).toContain('ccodigo IN')
  })

  it('entra no nome delimitado', () => {
    const shared = { naming, database: { dialect: 'sqlserver' as const, quoteIdentifiers: true } }
    expect(runIn('1', { column: 'codigo' }, shared).sql).toContain('[c_codigo_x] IN')
  })
})

describe('mergeSettings', () => {
  it('mantém o que é válido e descarta o resto', () => {
    const merged = mergeSettings({ mode: 'update', codes: { size: 8, quote: 'sim', outro: 1 }, in: null })
    expect(merged).toEqual({
      ...DEFAULT_SETTINGS,
      mode: 'update',
      codes: { ...DEFAULT_SETTINGS.codes, size: 8 },
    })
    expect(mergeSettings('lixo')).toEqual(DEFAULT_SETTINGS)
  })
})
