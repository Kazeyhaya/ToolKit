import type { TestDataKind } from './testData'

/** Para onde vão os INSERTs de "Dados de teste". Cada tipo de dado tem a sua tabela. */
export interface InsertTarget {
  table: string
  /** Nome padrão da coluna → nome na tabela. Vazio deixa a coluna fora do comando. */
  columns: Record<string, string>
}

export type InsertTargets = Partial<Record<TestDataKind, InsertTarget>>

export const DEFAULT_TABLE = 'tabela_teste'

/**
 * Colunas que começam fora do INSERT, para não quebrar o comando de quem já escolheu os nomes:
 * o grupo costuma ser um código no sistema, e o EAN e a inscrição chegaram depois.
 */
const OFF_BY_DEFAULT = new Set(['grupo', 'ean', 'inscricao_estadual'])

/** Nome da coluna no comando. Vazio: fica fora. */
export const columnName = (names: InsertTarget['columns'], column: string) =>
  names[column] ?? (OFF_BY_DEFAULT.has(column) ? '' : column)

export const targetOf = (targets: InsertTargets, kind: TestDataKind): InsertTarget =>
  targets[kind] ?? { table: DEFAULT_TABLE, columns: {} }

const KINDS: TestDataKind[] = ['cpf', 'cnpj', 'person', 'company', 'product', 'ncm']

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Lê o que estava salvo no navegador e descarta o que não serve. */
export function parseInsertTargets(saved: unknown): InsertTargets {
  if (!isObject(saved)) return {}
  const targets: InsertTargets = {}
  for (const kind of KINDS) {
    const target = saved[kind]
    if (!isObject(target)) continue
    const columns = Object.entries(isObject(target.columns) ? target.columns : {})
    targets[kind] = {
      table: typeof target.table === 'string' ? target.table : DEFAULT_TABLE,
      columns: Object.fromEntries(columns.filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
    }
  }
  return targets
}
