import { DIALECTS, type DialectId } from '../../core/dialects'
import type {
  CodeType,
  ColumnDelimiter,
  ConflictPolicy,
  DecimalMark,
  EmptyPolicy,
  HeaderPolicy,
  KeywordCase,
  ListSeparator,
  SortOrder,
  TransactionMode,
  UpdateSource,
  UpdateStyle,
  ValueType,
  Wrapper,
  ZeroPolicy,
} from '../../core/settings'
import type { SelectOption } from '../ui/SelectField'

/** Textos das listas de opções. Os valores são os tipos de core/settings.ts. */

type Options<T extends string> = SelectOption<T>[]

export const DIALECT_OPTIONS = Object.entries(DIALECTS).map(([value, { label }]) => ({
  value: value as DialectId,
  label,
}))

export const ZERO_OPTIONS: Options<ZeroPolicy> = [
  { value: 'pad', label: 'Completar' },
  { value: 'keep', label: 'Manter' },
  { value: 'strip', label: 'Remover' },
]

export const KEYWORD_OPTIONS: Options<KeywordCase> = [
  { value: 'upper', label: 'MAIÚSCULAS' },
  { value: 'lower', label: 'minúsculas' },
]

export const HEADER_OPTIONS: Options<HeaderPolicy> = [
  { value: 'auto', label: 'Detectar' },
  { value: 'yes', label: 'Tem cabeçalho' },
  { value: 'no', label: 'Não tem' },
]

export const CODE_TYPE_OPTIONS: Options<CodeType> = [
  { value: 'numeric', label: 'Só números' },
  { value: 'text', label: 'Letras e números' },
]

export const SEPARATOR_OPTIONS: Options<ListSeparator> = [
  { value: 'auto', label: 'Espaço, vírgula ou ponto e vírgula' },
  { value: 'line', label: 'Só quebra de linha' },
  { value: 'comma', label: 'Vírgula' },
  { value: 'semicolon', label: 'Ponto e vírgula' },
  { value: 'tab', label: 'Tab' },
]

export const WRAPPER_OPTIONS: Options<Wrapper> = [
  { value: 'none', label: 'Só o IN' },
  { value: 'where', label: 'WHERE coluna IN' },
  { value: 'and', label: 'AND coluna IN' },
  { value: 'select', label: 'SELECT completo' },
]

export const ORDER_OPTIONS: Options<SortOrder> = [
  { value: 'original', label: 'Como colado' },
  { value: 'asc', label: 'Crescente' },
  { value: 'desc', label: 'Decrescente' },
]

export const SOURCE_OPTIONS: Options<UpdateSource> = [
  { value: 'ncm', label: 'Código e NCM, em qualquer ordem' },
  { value: 'columns', label: 'Código e outro valor, por coluna' },
]

export const DELIMITER_OPTIONS: Options<ColumnDelimiter> = [
  { value: 'auto', label: 'Detectar' },
  { value: 'tab', label: 'Tab (Excel)' },
  { value: 'semicolon', label: 'Ponto e vírgula' },
  { value: 'comma', label: 'Vírgula' },
  { value: 'space', label: 'Espaço' },
]

export const VALUE_TYPE_OPTIONS: Options<ValueType> = [
  { value: 'text', label: 'Texto' },
  { value: 'number', label: 'Número' },
  { value: 'date', label: 'Data' },
]

export const DECIMAL_OPTIONS: Options<DecimalMark> = [
  { value: 'comma', label: 'Vírgula: 1.234,56' },
  { value: 'dot', label: 'Ponto: 1,234.56' },
]

export const EMPTY_OPTIONS: Options<EmptyPolicy> = [
  { value: 'skip', label: 'Deixar fora' },
  { value: 'null', label: 'Gravar NULL' },
]

export const CONFLICT_OPTIONS: Options<ConflictPolicy> = [
  { value: 'all', label: 'Gerar todos e avisar' },
  { value: 'first', label: 'Usar o primeiro valor' },
  { value: 'last', label: 'Usar o último valor' },
  { value: 'skip', label: 'Deixar o código fora' },
]

export const STYLE_OPTIONS: Options<UpdateStyle> = [
  { value: 'single', label: 'Um UPDATE por linha' },
  { value: 'multi', label: 'Um UPDATE em várias linhas' },
  { value: 'case', label: 'UPDATE único com CASE' },
]

export const TRANSACTION_OPTIONS: Options<TransactionMode> = [
  { value: 'none', label: 'Sem transação' },
  { value: 'commit', label: 'Terminar com COMMIT' },
  { value: 'rollback', label: 'Terminar com ROLLBACK (teste)' },
]
