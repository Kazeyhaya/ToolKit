/** O que é preenchido em "Gerar SELECT". */

export type ColumnFunction = 'none' | 'upper' | 'count' | 'countDistinct' | 'sum' | 'avg' | 'min' | 'max'

export interface SelectColumn {
  id: number
  /** Nome da coluna ou expressão. Aceita vários nomes separados por vírgula. */
  name: string
  trim: boolean
  fn: ColumnFunction
  /** Em branco, TRIM e funções recebem um nome automático. */
  alias: string
}

export type Operator =
  | 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte'
  | 'contains' | 'starts' | 'ends'
  | 'in' | 'notIn' | 'between'
  | 'blank' | 'filled' | 'null' | 'notNull'

/** Como o valor é escrito no SQL. "expression" sai como foi digitado. */
export type ValueKind = 'text' | 'number' | 'date' | 'code' | 'expression'

export type Joiner = 'and' | 'or'

export interface SelectCondition {
  id: number
  /** Ligação com a condição anterior. Não vale na primeira. */
  joiner: Joiner
  column: string
  trim: boolean
  operator: Operator
  kind: ValueKind
  value: string
  /** Segundo valor do "entre". */
  valueTo: string
}

export interface SelectOrder {
  id: number
  column: string
  descending: boolean
}

export interface SelectOptions {
  table: string
  tableAlias: string
  distinct: boolean
  columns: SelectColumn[]
  conditions: SelectCondition[]
  /** Quem é avaliado primeiro quando há E e OU juntos. */
  binding: Joiner
  ignoreCase: boolean
  /** Em branco, é preenchido sozinho quando há uma função de agrupamento. */
  groupBy: string
  having: string
  order: SelectOrder[]
  /** 0 = todas as linhas. */
  limit: number
  offset: number
}

let lastId = 0

export const newColumn = (changes: Partial<SelectColumn> = {}): SelectColumn => ({
  name: '',
  trim: false,
  fn: 'none',
  alias: '',
  ...changes,
  id: ++lastId,
})

export const newCondition = (changes: Partial<SelectCondition> = {}): SelectCondition => ({
  joiner: 'and',
  column: '',
  trim: false,
  operator: 'eq',
  kind: 'text',
  value: '',
  valueTo: '',
  ...changes,
  id: ++lastId,
})

export const newOrder = (changes: Partial<SelectOrder> = {}): SelectOrder => ({
  column: '',
  descending: false,
  ...changes,
  id: ++lastId,
})

export const createSelect = (): SelectOptions => ({
  table: '',
  tableAlias: '',
  distinct: false,
  columns: [newColumn()],
  conditions: [newCondition()],
  binding: 'and',
  ignoreCase: false,
  groupBy: '',
  having: '',
  order: [newOrder()],
  limit: 0,
  offset: 0,
})

export const createExample = (): SelectOptions => ({
  ...createSelect(),
  table: 'a_produt',
  columns: [
    newColumn({ name: 'c_codigo' }),
    newColumn({ name: 'c_descri', trim: true }),
    newColumn({ name: 'c_codncm', trim: true }),
  ],
  conditions: [
    newCondition({ column: 'c_codigo', operator: 'in', kind: 'code', value: '7349, 389, 15' }),
    newCondition({ column: 'c_codncm', trim: true, operator: 'filled' }),
  ],
  order: [newOrder({ column: 'c_descri' })],
  limit: 100,
})

/** Somam ou contam linhas: as outras colunas precisam estar no GROUP BY. */
export const isAggregate = (fn: ColumnFunction) => fn !== 'none' && fn !== 'upper'

/** TRIM não faz sentido em números. */
export const acceptsTrim = (fn: ColumnFunction) => fn !== 'sum' && fn !== 'avg' && fn !== 'count'

export const needsValue = (operator: Operator) => !['blank', 'filled', 'null', 'notNull'].includes(operator)

export const isLike = (operator: Operator) =>
  operator === 'contains' || operator === 'starts' || operator === 'ends'

export const isList = (operator: Operator) => operator === 'in' || operator === 'notIn'

/** LIKE só compara textos, qualquer que seja o tipo escolhido antes. */
export const kindOf = ({ operator, kind }: SelectCondition): ValueKind => (isLike(operator) ? 'text' : kind)

/** A linha ainda não foi usada. */
export const isBlankCondition = ({ column, value, valueTo }: SelectCondition) =>
  !column.trim() && !value.trim() && !valueTo.trim()

/** Há E e OU nas condições preenchidas: a ordem em que são avaliados muda o resultado. */
export function hasMixedJoiners(conditions: SelectCondition[]): boolean {
  const [, ...others] = conditions.filter((condition) => !isBlankCondition(condition))
  return others.some(({ joiner }) => joiner === 'and') && others.some(({ joiner }) => joiner === 'or')
}
