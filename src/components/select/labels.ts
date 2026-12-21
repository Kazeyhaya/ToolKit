import type { AssignKind, ColumnFunction, Joiner, Operator, SqlCommand, ValueKind } from '../../core/select/options'
import type { SelectOption } from '../ui/SelectField'

/** Textos das listas de "Gerar SQL". */

export const FUNCTION_OPTIONS: SelectOption<ColumnFunction>[] = [
  { value: 'none', label: 'Sem função' },
  { value: 'upper', label: 'Maiúsculas' },
  { value: 'count', label: 'Contar' },
  { value: 'countDistinct', label: 'Contar diferentes' },
  { value: 'sum', label: 'Somar' },
  { value: 'avg', label: 'Média' },
  { value: 'min', label: 'Menor valor' },
  { value: 'max', label: 'Maior valor' },
]

export const OPERATOR_OPTIONS: SelectOption<Operator>[] = [
  { value: 'eq', label: 'igual a (=)' },
  { value: 'ne', label: 'diferente de (<>)' },
  { value: 'gt', label: 'maior que (>)' },
  { value: 'gte', label: 'maior ou igual (>=)' },
  { value: 'lt', label: 'menor que (<)' },
  { value: 'lte', label: 'menor ou igual (<=)' },
  { value: 'between', label: 'entre (BETWEEN)' },
  { value: 'in', label: 'está na lista (IN)' },
  { value: 'notIn', label: 'fora da lista (NOT IN)' },
  { value: 'contains', label: 'contém (LIKE)' },
  { value: 'starts', label: 'começa com (LIKE)' },
  { value: 'ends', label: 'termina com (LIKE)' },
  { value: 'blank', label: 'está vazio' },
  { value: 'filled', label: 'não está vazio' },
  { value: 'null', label: 'é nulo (IS NULL)' },
  { value: 'notNull', label: 'não é nulo' },
]

export const KIND_OPTIONS: SelectOption<ValueKind>[] = [
  { value: 'text', label: 'Texto' },
  { value: 'number', label: 'Número' },
  { value: 'code', label: 'Código' },
  { value: 'date', label: 'Data' },
  { value: 'expression', label: 'Coluna' },
]

export const KIND_PLACEHOLDERS: Record<ValueKind, string> = {
  text: 'texto, sem aspas',
  number: 'ex.: 10,5',
  code: 'ex.: 7349',
  date: '31/12/2026',
  expression: 'coluna ou expressão',
}

export const JOINER_OPTIONS: SelectOption<Joiner>[] = [
  { value: 'and', label: 'E' },
  { value: 'or', label: 'OU' },
]

export const BINDING_OPTIONS: SelectOption<Joiner>[] = [
  { value: 'and', label: 'As ligadas por E' },
  { value: 'or', label: 'As ligadas por OU' },
]

export const COMMAND_OPTIONS: { value: SqlCommand; label: string }[] = [
  { value: 'select', label: 'SELECT' },
  { value: 'update', label: 'UPDATE' },
  { value: 'insert', label: 'INSERT' },
  { value: 'delete', label: 'DELETE' },
]

/** No SET e no INSERT, "Expressão" deixa escrever contas como n_preco * 1.1. */
export const ASSIGN_KIND_OPTIONS: SelectOption<AssignKind>[] = [
  ...KIND_OPTIONS.map((option) => (option.value === 'expression' ? { ...option, label: 'Expressão' } : option)),
  { value: 'null', label: 'Nulo' },
]

export const ASSIGN_PLACEHOLDERS: Record<AssignKind, string> = {
  ...KIND_PLACEHOLDERS,
  text: 'texto, sem aspas',
  expression: 'ex.: n_preco * 1.1',
  null: 'NULL',
}
