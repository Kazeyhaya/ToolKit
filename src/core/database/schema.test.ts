import { describe, expect, it } from 'vitest'
import { createSelect, newAssignment, newColumn, newCondition, type SelectOptions } from '../select/options'
import { DEFAULT_SETTINGS, type Settings } from '../settings'
import { checkSchema, closest, columnsOf } from './schemaCheck'
import type { DatabaseSchema } from './types'

const schema: DatabaseSchema = {
  tables: [
    {
      name: 'a_produt',
      columns: [
        { name: 'c_codigo', type: 'varchar(5)' },
        { name: 'c_descri', type: 'varchar(120)' },
        { name: 'c_codncm', type: 'varchar(8)' },
        { name: 'n_preco', type: 'numeric(15,2)' },
      ],
    },
    { name: 'a_client', columns: [{ name: 'c_codigo', type: 'varchar(8)' }, { name: 'c_nome', type: 'varchar(60)' }] },
    { name: 'fiscal.a_tabncm', columns: [{ name: 'c_codigo', type: 'bpchar(8)' }] },
  ],
}

const check = (changes: Partial<SelectOptions>, settings: Settings = DEFAULT_SETTINGS) =>
  checkSchema({ ...createSelect(), table: 'a_produt', ...changes }, schema, settings).map(({ message }) => message)

describe('nomes conferidos com o banco', () => {
  it('aponta a tabela que não existe e sugere a parecida', () => {
    expect(check({ table: 'a_prodt' })).toEqual(['A tabela a_prodt não existe no banco de teste. Você quis dizer a_produt?'])
    expect(check({ table: 'xyz' })).toEqual(['A tabela xyz não existe no banco de teste.'])
    expect(check({ table: 'public.a_produt' })).toEqual([])
    expect(check({ table: 'fiscal.a_tabncm' })).toEqual([])
    // Com o prefixo dos parâmetros, "produt" é a_produt.
    const naming = { ...DEFAULT_SETTINGS.naming, tablePrefix: 'a_', columnPrefix: 'c_' }
    expect(check({ table: 'produt', columns: [newColumn({ name: 'descri' })] }, { ...DEFAULT_SETTINGS, naming })).toEqual([])
  })

  it('aponta a coluna que não existe, sem repetir o aviso', () => {
    const columns = [newColumn({ name: 'c_codigo, c_descr' }), newColumn({ name: 'TRIM(c_xyz)' })]
    const conditions = [newCondition({ column: 'p.c_descr', value: 'x' })]
    expect(check({ columns, conditions })).toEqual(['A coluna c_descr não existe em a_produt. Você quis dizer c_descri?'])
  })

  it('junta as colunas das tabelas do JOIN', () => {
    const table = 'a_produt p JOIN a_client c ON c.c_codigo = p.c_codigo'
    expect(check({ table, columns: [newColumn({ name: 'c.c_nome' }), newColumn({ name: 'p.n_preco' })] })).toEqual([])
    expect(columnsOf(schema, { table }, DEFAULT_SETTINGS).map(({ name }) => name)).toContain('c_nome')
    // Subconsulta: não dá para saber as colunas.
    expect(columnsOf(schema, { table: '(SELECT 1) t' }, DEFAULT_SETTINGS)).toEqual([])
  })

  it('compara o tipo do valor com o tipo da coluna', () => {
    expect(check({ conditions: [newCondition({ column: 'c_descri', kind: 'number', value: '1' })] })[0]).toMatch(
      /^c_descri é varchar\(120\): escolha Texto ou Código/,
    )
    expect(check({ conditions: [newCondition({ column: 'n_preco', value: '1' })] })[0]).toMatch(/^n_preco é numeric\(15,2\): escolha Número/)
    // LIKE sempre compara texto: não é engano escolher Número antes.
    expect(check({ conditions: [newCondition({ column: 'c_descri', operator: 'contains', kind: 'number', value: '1' })] })).toEqual([])
    const update = { command: 'update' as const, assignments: [newAssignment({ column: 'n_preco', kind: 'text', value: '1' })] }
    expect(check(update)[0]).toMatch(/^n_preco é numeric/)
  })

  it('avisa quando o tamanho do código não bate com a coluna', () => {
    const conditions = [newCondition({ column: 'c_codncm', kind: 'code', value: '1' })]
    expect(check({ conditions })).toEqual([
      'c_codncm é varchar(8), mas os códigos estão sendo completados até 5 dígitos. Ajuste Dígitos do código nos parâmetros.',
    ])
    expect(check({ conditions: [newCondition({ column: 'c_codigo', kind: 'code', value: '1' })] })).toEqual([])
  })

  it('sugere só quando o nome é parecido', () => {
    expect(closest('c_descr', ['c_descri', 'c_codigo'])).toBe('c_descri')
    expect(closest('preco', ['c_codigo'])).toBeUndefined()
  })
})
