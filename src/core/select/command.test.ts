import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '../settings'
import type { DialectId } from '../dialects'
import { buildSql } from './buildCommand'
import { createExample, createSelect, newAssignment, newCondition, type SelectOptions, type SqlCommand } from './options'

const withDialect = (dialect: DialectId): Settings => ({
  ...DEFAULT_SETTINGS,
  database: { ...DEFAULT_SETTINGS.database, dialect },
})

const run = (command: SqlCommand, changes: Partial<SelectOptions>, settings: Settings = DEFAULT_SETTINGS) =>
  buildSql({ ...createSelect(command), table: 'a_produt', ...changes }, settings)

const oneLine = (text: string) => text.replace(/\s+/g, ' ').replaceAll('( ', '(').replaceAll(' )', ')')

const sql = (command: SqlCommand, changes: Partial<SelectOptions>, settings?: Settings) => {
  const result = run(command, changes, settings)
  expect(result.blocked).toBeUndefined()
  return oneLine(result.sql)
}

const byCode = [newCondition({ column: 'c_codigo', kind: 'code', value: '7349' })]

describe('Gerar SQL: UPDATE', () => {
  it('monta o SET com o tipo de cada valor', () => {
    const assignments = [
      newAssignment({ column: 'c_descri', value: "Copo d'água" }),
      newAssignment({ column: 'n_preco', kind: 'number', value: '10,5' }),
      newAssignment({ column: 'c_codfor', kind: 'code', value: '15' }),
      newAssignment({ column: 'd_alt', kind: 'date', value: '31/12/2026' }),
      newAssignment({ column: 'n_estoque', kind: 'expression', value: 'n_estoque + 1' }),
      newAssignment({ column: 'c_obs', kind: 'null' }),
    ]
    expect(sql('update', { assignments, conditions: byCode })).toBe(
      "UPDATE a_produt SET c_descri = 'Copo d''água', n_preco = 10.5, c_codfor = '00015', d_alt = '2026-12-31', " +
        "n_estoque = n_estoque + 1, c_obs = NULL WHERE c_codigo = '07349';",
    )
  })

  it('não deixa alterar a tabela inteira sem confirmar', () => {
    const assignments = [newAssignment({ column: 'c_ativo', value: 'N' })]
    expect(run('update', { assignments }).blocked).toMatch(/altera todas as linhas.*Alterar todas as linhas/)
    expect(sql('update', { assignments, allRows: true })).toBe("UPDATE a_produt SET c_ativo = 'N';")
    expect(run('update', { assignments, allRows: true }).issues[0].level).toBe('warning')
    // Uma condição incompleta já bloqueia: não repete o aviso da tabela inteira.
    const incomplete = run('update', { assignments, conditions: [newCondition({ column: 'c_codigo' })] })
    expect(incomplete.blocked).toMatch(/^Condição 1/)
    expect(incomplete.issues.map(({ message }) => message).join()).not.toMatch(/todas as linhas/)
  })

  it('aponta coluna sem nome, repetida ou sem valor', () => {
    const blocked = (assignments: SelectOptions['assignments']) => run('update', { assignments, conditions: byCode }).blocked
    expect(blocked([newAssignment({ value: 'x' })])).toMatch(/Coluna 1: escreva o nome/)
    expect(blocked([newAssignment({ column: 'a', value: '1' }), newAssignment({ column: 'A', value: '2' })])).toMatch(/duas vezes/)
    expect(blocked([newAssignment({ column: 'n_preco', kind: 'number' })])).toMatch(/falta o valor/)
    expect(blocked([newAssignment({ column: 'n_preco', kind: 'number', value: 'dez' })])).toMatch(/não é um número/)
    // Texto vazio é um valor.
    expect(
      sql('update', {
        assignments: [newAssignment({ column: 'c_obs', kind: 'text', value: '' }), newAssignment({ column: 'c_x', value: 'y' })],
        conditions: byCode,
      }),
    ).toContain("c_x = 'y'")
  })

  it('fica vazio até ter uma coluna para alterar', () => {
    expect(run('update', {}).sql).toBe('')
    expect(run('update', { table: '' }).sql).toBe('')
  })

  it('confere antes com um SELECT e abre uma transação', () => {
    const assignments = [newAssignment({ column: 'c_ativo', value: 'N' })]
    const result = run('update', { assignments, conditions: byCode, preview: true, transaction: true })
    expect(oneLine(result.sql)).toBe(
      "BEGIN; -- Linhas que o UPDATE vai alterar: SELECT * FROM a_produt WHERE c_codigo = '07349'; " +
        "UPDATE a_produt SET c_ativo = 'N' WHERE c_codigo = '07349'; " +
        '-- Confira o resultado e execute só uma destas linhas: -- ROLLBACK; -- COMMIT;',
    )
    expect(oneLine(result.previewSql!)).toBe("SELECT * FROM a_produt WHERE c_codigo = '07349';")
    expect(oneLine(run('update', { assignments, conditions: byCode, transaction: true }, withDialect('sqlserver')).sql)).toMatch(
      /^BEGIN TRAN;/,
    )
  })
})

describe('Gerar SQL: INSERT e DELETE', () => {
  it('monta o INSERT com as colunas na ordem da tela', () => {
    expect(oneLine(run('insert', createExample('insert')).sql)).toBe(
      "INSERT INTO a_produt (c_codigo, c_descri, c_codncm) VALUES ('07349', 'Arroz branco tipo 1 5kg', '10063021');",
    )
    expect(run('insert', {}).sql).toBe('')
    expect(run('insert', {}).previewSql).toBeUndefined()
  })

  it('apaga só com condição ou com a confirmação', () => {
    expect(sql('delete', { conditions: byCode })).toBe("DELETE FROM a_produt WHERE c_codigo = '07349';")
    expect(run('delete', {}).blocked).toMatch(/apaga todas as linhas.*Apagar todas as linhas/)
    expect(sql('delete', { allRows: true })).toBe('DELETE FROM a_produt;')
    expect(sql('delete', { conditions: byCode, preview: true })).toMatch(/^-- Linhas que o DELETE vai apagar: SELECT \*/)
  })

  it('usa o prefixo e os delimitadores das configurações', () => {
    const settings: Settings = { ...withDialect('sqlserver'), database: { dialect: 'sqlserver', quoteIdentifiers: true } }
    expect(sql('delete', { conditions: byCode }, settings)).toBe("DELETE FROM [a_produt] WHERE [c_codigo] = '07349';")
  })

  it('os exemplos já saem prontos', () => {
    for (const command of ['select', 'update', 'insert', 'delete'] as const) {
      const result = buildSql(createExample(command), DEFAULT_SETTINGS)
      expect(result.sql).not.toBe('')
      expect(result.blocked).toBeUndefined()
    }
  })
})
