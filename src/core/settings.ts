import type { DialectId } from './dialects'
import type { Mode } from './types'

/*
 * Todos os parâmetros editáveis do sistema.
 * Para criar um parâmetro novo: adicione aqui o tipo e o valor padrão, use-o no
 * gerador (core/generators) e mostre o campo em components/settings.
 */

export type KeywordCase = 'upper' | 'lower'
export type ZeroPolicy = 'pad' | 'keep' | 'strip'
export type HeaderPolicy = 'auto' | 'yes' | 'no'

/** Tratamento dos códigos, usado nos dois modos. */
export interface CodeSettings {
  quote: boolean
  zeros: ZeroPolicy
  size: number
  dedupe: boolean
}

/** Banco de destino, usado nos dois modos. */
export interface DatabaseSettings {
  dialect: DialectId
  quoteIdentifiers: boolean
}

export type CodeType = 'numeric' | 'text'
export type ListSeparator = 'auto' | 'line' | 'comma' | 'semicolon' | 'tab'
export type SortOrder = 'original' | 'asc' | 'desc'
export type Wrapper = 'none' | 'where' | 'and' | 'select'

export interface InSettings {
  codeType: CodeType
  separator: ListSeparator
  header: HeaderPolicy
  wrapper: Wrapper
  column: string
  table: string
  columns: string
  negate: boolean
  semicolon: boolean
  perLine: number
  maxPerIn: number
  indent: number
  commaStart: boolean
  order: SortOrder
  keywordCase: KeywordCase
}

export type UpdateSource = 'ncm' | 'columns'
export type ColumnDelimiter = 'auto' | 'tab' | 'semicolon' | 'comma' | 'space'
export type ValueType = 'text' | 'number' | 'date'
export type DecimalMark = 'comma' | 'dot'
export type EmptyPolicy = 'skip' | 'null'
export type ConflictPolicy = 'all' | 'first' | 'last' | 'skip'
export type UpdateStyle = 'single' | 'multi' | 'case'
export type TransactionMode = 'none' | 'commit' | 'rollback'

export interface UpdateSettings {
  source: UpdateSource
  ncmDots: boolean
  delimiter: ColumnDelimiter
  header: HeaderPolicy
  keyColumn: number
  valueColumn: number
  valueType: ValueType
  decimal: DecimalMark
  empty: EmptyPolicy
  table: string
  /** Campo atualizado quando a origem é "ncm". */
  ncmField: string
  /** Campo atualizado quando a origem é "columns". Sem padrão, para não gravar no campo errado. */
  valueField: string
  keyField: string
  extraSet: string
  extraWhere: string
  conflict: ConflictPolicy
  style: UpdateStyle
  transaction: TransactionMode
  previewSelect: boolean
  semicolon: boolean
  keywordCase: KeywordCase
}

export interface Settings {
  mode: Mode
  codes: CodeSettings
  database: DatabaseSettings
  in: InSettings
  update: UpdateSettings
}

/** Seções que agrupam parâmetros (tudo menos o modo). */
export type SettingsSection = Exclude<keyof Settings, 'mode'>

export const DEFAULT_SETTINGS: Settings = {
  mode: 'in',
  codes: { quote: true, zeros: 'pad', size: 5, dedupe: true },
  database: { dialect: 'generic', quoteIdentifiers: false },
  in: {
    codeType: 'numeric',
    separator: 'auto',
    header: 'auto',
    wrapper: 'none',
    column: '',
    table: '',
    columns: '*',
    negate: false,
    semicolon: true,
    perLine: 10,
    maxPerIn: 0,
    indent: 0,
    commaStart: false,
    order: 'original',
    keywordCase: 'upper',
  },
  update: {
    source: 'ncm',
    ncmDots: false,
    delimiter: 'auto',
    header: 'auto',
    keyColumn: 1,
    valueColumn: 2,
    valueType: 'text',
    decimal: 'comma',
    empty: 'skip',
    table: 'a_produt',
    ncmField: 'c_codncm',
    valueField: '',
    keyField: 'c_codigo',
    extraSet: '',
    extraWhere: '',
    conflict: 'all',
    style: 'single',
    transaction: 'none',
    previewSelect: false,
    semicolon: true,
    keywordCase: 'lower',
  },
}

/**
 * Combina o que estava salvo com os padrões, descartando chaves desconhecidas
 * ou com tipo errado. Assim uma versão antiga salva no navegador não quebra a tela.
 */
export function mergeSettings(saved: unknown): Settings {
  const result = structuredClone(DEFAULT_SETTINGS)
  if (!isRecord(saved)) return result

  if (saved.mode === 'in' || saved.mode === 'update') result.mode = saved.mode

  for (const section of ['codes', 'database', 'in', 'update'] as const) {
    const source = saved[section]
    if (!isRecord(source)) continue
    const target = result[section] as unknown as Record<string, unknown>
    for (const key of Object.keys(target)) {
      if (typeof source[key] === typeof target[key]) target[key] = source[key]
    }
  }
  return result
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
