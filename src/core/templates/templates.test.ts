import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '../settings'
import type { DialectId } from '../dialects'
import {
  buildTemplate,
  DEFAULT_TEMPLATE_OPTIONS,
  findTemplate,
  initialValues,
  type TemplateId,
  type TemplateValues,
} from './templates'

const settingsFor = (dialect: DialectId = 'postgres'): Settings => ({
  ...DEFAULT_SETTINGS,
  database: { ...DEFAULT_SETTINGS.database, dialect },
})

/** O SQL formatado em uma linha só, para conferir os pedaços. */
const run = (template: TemplateId, values: TemplateValues, extra = {}, dialect?: DialectId) => {
  const result = buildTemplate(
    {
      ...DEFAULT_TEMPLATE_OPTIONS,
      preview: false,
      transaction: false,
      template,
      values: { ...initialValues(findTemplate(template)), ...values },
      ...extra,
    },
    settingsFor(dialect),
    new Date(2026, 11, 21),
  )
  return { ...result, sql: result.sql.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')') }
}

describe('modelos de script', () => {
  it('troca um NCM por outro, sem os pontos', () => {
    const result = run('ncmSwap', { from: '2202.10.00', to: '22029900' })
    expect(result.sql).toContain("SET c_codncm = '22029900'")
    expect(result.sql).toContain("WHERE c_codncm = '22021000'")
  })

  it('avisa o campo que falta e o NCM inválido', () => {
    expect(run('ncmSwap', { from: '22021000' }).missing).toBe('NCM novo')
    const invalid = run('ncmSwap', { from: '2202', to: '22029900' })
    expect(invalid.sql).toBe('')
    expect(invalid.blocked).toContain('não tem 8 números')
    expect(run('ncmSwap', { from: '22021000', to: '2202.10.00' }).blocked).toContain('iguais')
  })

  it('grava um NCM em uma lista, com os zeros dos códigos', () => {
    const result = run('ncmList', { to: '22029900', codes: '7349\n389\n7349' })
    expect(result.sql).toContain("c_codigo IN ('07349', '00389')")
    expect(result.stats).toEqual(['2 códigos'])
  })

  it('copia as colunas do modelo do jeito de cada banco', () => {
    const values = { model: '7349', columns: 'c_cst, c_aliqicms', codes: '1\n2' }
    expect(run('copyModel', values).sql).toContain('FROM a_produt AS modelo')
    expect(run('copyModel', values, {}, 'mysql').sql).toContain('JOIN a_produt AS modelo')
    expect(run('copyModel', values, {}, 'sqlserver').sql).toContain('UPDATE p SET p.c_cst = modelo.c_cst')
    expect(run('copyModel', values, {}, 'oracle').sql).toContain('(c_cst, c_aliqicms) = (')
    const byNcm = run('copyModel', { ...values, target: 'ncm', ncm: '2202.10.00' })
    expect(byNcm.sql).toContain("a_produt.c_codncm = '22021000'")
    expect(byNcm.sql).toContain("a_produt.c_codigo <> '07349'")
    expect(run('copyModel', { ...values, columns: 'c_codigo' }).blocked).toContain('não pode ser copiada')
  })

  it('completa zeros e tira espaços conforme o banco', () => {
    expect(run('padZeros', { key: 'c_codigo', size: '5' }).sql).toContain("LPAD(c_codigo, 5, '0')")
    expect(run('padZeros', { key: 'c_codigo', size: '5' }, {}, 'sqlserver').sql).toContain("RIGHT(REPLICATE('0', 5) + c_codigo, 5)")
    expect(run('padZeros', { size: '1' }).blocked).toContain('de 2 a 50')
    expect(run('trim', {}, {}, 'sqlserver').sql).toContain('LTRIM(RTRIM(c_codigo))')
  })

  it('monta as consultas que só leem', () => {
    expect(run('duplicates', {}).sql).toContain('HAVING COUNT(*) > 1')
    const orphans = run('orphans', { table: 'a_itens', column: 'c_codpro' })
    expect(orphans.sql).toContain('NOT EXISTS')
    expect(orphans.sql).not.toContain('BEGIN')
  })

  it('acrescenta a cópia, a conferência e a transação', () => {
    const result = run('ncmSwap', { from: '22021000', to: '22029900' }, { preview: true, transaction: true, backup: true })
    const order = ['CREATE TABLE a_produt_copia_20261221 AS', 'BEGIN;', '-- Confira antes', 'UPDATE a_produt', '-- COMMIT;'].map(
      (part) => result.sql.indexOf(part),
    )
    expect(order.every((position, index) => position >= 0 && (index === 0 || position > order[index - 1]))).toBe(true)
    expect(run('ncmSwap', { from: '22021000', to: '22029900' }, { backup: true }, 'sqlserver').sql).toContain(
      'INTO a_produt_copia_20261221',
    )
  })
})
