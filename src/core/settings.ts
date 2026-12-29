import type { DialectId } from './dialects'
import type { ExcelLanguage } from './excel/functions'
import type { Mode } from './types'

/*
 * Todos os parâmetros editáveis do sistema.
 * Para criar um parâmetro novo: adicione aqui o tipo e o valor padrão, use-o no
 * gerador (core/generators) e mostre o campo em components/settings.
 */

export type KeywordCase = 'upper' | 'lower'
/** pad completa até o tamanho; add põe sempre a mesma quantidade na frente. */
export type ZeroPolicy = 'pad' | 'add' | 'keep' | 'strip'
export type HeaderPolicy = 'auto' | 'yes' | 'no'

/** Tratamento dos códigos, usado nos modos que geram SQL. */
export interface CodeSettings {
  quote: boolean
  zeros: ZeroPolicy
  /** Quantos zeros "add" põe na frente. */
  addedZeros: number
  size: number
  dedupe: boolean
}

/** Banco de destino, usado em todos os modos. */
export interface DatabaseSettings {
  dialect: DialectId
  quoteIdentifiers: boolean
}

/** Prefixos e sufixos dos nomes, usados nos modos que geram SQL. */
export interface NamingSettings {
  tablePrefix: string
  tableSuffix: string
  columnPrefix: string
  columnSuffix: string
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
  /** Divide listas longas em blocos de `maxPerIn` códigos. */
  splitBlocks: boolean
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
export type UpdateStyle = 'single' | 'multi' | 'case' | 'join'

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
  /** Abre a transação e deixa ROLLBACK e COMMIT comentados no fim. */
  transaction: boolean
  previewSelect: boolean
  semicolon: boolean
  keywordCase: KeywordCase
}

export type TextCase = KeywordCase | 'preserve'
export type IndentStyle = 'standard' | 'tabularLeft'
export type LogicalOperator = 'before' | 'after'

export interface FormatSettings {
  keywordCase: TextCase
  functionCase: TextCase
  indentStyle: IndentStyle
  indent: number
  useTabs: boolean
  logicalOperator: LogicalOperator
  linesBetween: number
  /** Parênteses com até este número de caracteres ficam em uma linha. */
  expressionWidth: number
}

export type CompareFormat = 'lines' | 'quoted'

export interface CompareSettings {
  codeType: CodeType
  order: SortOrder
  /** Como cada resultado é mostrado e copiado. */
  format: CompareFormat
}

/** Ferramenta "Validar XML". */
export interface XmlSettings {
  indent: number
  useTabs: boolean
  /** Confere também as regras da SEFAZ, além do esquema. */
  checkRules: boolean
}

/** Ferramenta "SQL e Excel". */
export interface ExcelSettings {
  language: ExcelLanguage
  /** Separador dos argumentos das funções. */
  separator: 'semicolon' | 'comma'
  /** Linha da planilha que recebe a fórmula. */
  row: number
  /** Tamanho mínimo do código do produto, completado com zeros à esquerda. 0 = não completar. */
  productDigits: number
  /** Apóstrofo dentro de um texto. "keep" dobra no SQL, como em D''Ávila. */
  apostrophe: 'keep' | 'remove'
}

export interface Settings {
  mode: Mode
  codes: CodeSettings
  database: DatabaseSettings
  naming: NamingSettings
  in: InSettings
  update: UpdateSettings
  format: FormatSettings
  compare: CompareSettings
  xml: XmlSettings
  excel: ExcelSettings
}

/** Seções que agrupam parâmetros (tudo menos o modo). */
export type SettingsSection = Exclude<keyof Settings, 'mode'>

export const DEFAULT_SETTINGS: Settings = {
  mode: 'home',
  codes: { quote: true, zeros: 'pad', addedZeros: 5, size: 5, dedupe: true },
  database: { dialect: 'postgres', quoteIdentifiers: false },
  naming: { tablePrefix: '', tableSuffix: '', columnPrefix: '', columnSuffix: '' },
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
    splitBlocks: true,
    maxPerIn: 1000,
    indent: 0,
    commaStart: false,
    order: 'original',
    keywordCase: 'upper',
  },
  update: {
    source: 'columns',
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
    transaction: false,
    previewSelect: false,
    semicolon: true,
    keywordCase: 'lower',
  },
  format: {
    keywordCase: 'upper',
    functionCase: 'preserve',
    indentStyle: 'standard',
    indent: 2,
    useTabs: false,
    logicalOperator: 'before',
    linesBetween: 1,
    expressionWidth: 50,
  },
  compare: { codeType: 'numeric', order: 'original', format: 'lines' },
  xml: { indent: 2, useTabs: false, checkRules: true },
  excel: { language: 'en', separator: 'semicolon', row: 2, productDigits: 5, apostrophe: 'keep' },
}

/**
 * Combina o que estava salvo com os padrões, descartando chaves desconhecidas
 * ou com tipo errado. Assim uma versão antiga salva no navegador não quebra a tela.
 */
export function mergeSettings(saved: unknown): Settings {
  const result = structuredClone(DEFAULT_SETTINGS)
  if (!isRecord(saved)) return result

  if (isMode(saved.mode)) result.mode = saved.mode

  for (const section of SECTIONS) {
    const source = saved[section]
    if (!isRecord(source)) continue
    const target = result[section] as unknown as Record<string, unknown>
    for (const key of Object.keys(target)) {
      if (typeof source[key] === typeof target[key]) target[key] = source[key]
    }
  }
  return result
}

const SECTIONS = (Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]).filter(
  (key): key is SettingsSection => key !== 'mode',
)

const MODES: readonly Mode[] = [
  'home', 'select', 'in', 'update', 'templates', 'format', 'sqldiff', 'excel', 'compare', 'xml', 'nfe', 'ncm', 'taxes', 'rtc', 'cnpj', 'documents', 'testdata', 'json', 'csv', 'text',
  'dates', 'releases', 'help',
]

const isMode = (value: unknown): value is Mode =>
  typeof value === 'string' && (MODES as readonly string[]).includes(value)

/* ---------- Parâmetros por ferramenta ---------- */

/** Cada ferramenta guarda os próprios parâmetros; mudar uma não afeta as outras. */
export interface Workspace {
  /** Muda quando um padrão já salvo no navegador precisa ser trocado uma vez. */
  revision: number
  mode: Mode
  tools: Record<Mode, Settings>
}

const REVISION = 1

export function mergeWorkspace(saved: unknown): Workspace {
  const source = isRecord(saved) ? saved : {}
  const tools = isRecord(source.tools) ? source.tools : {}
  // Até a revisão 1, o padrão era SQL Server, salvo mesmo sem ninguém escolher.
  const hasOldDefault = isRecord(saved) && source.revision !== REVISION
  const read = (mode: Mode): Settings => {
    const settings = { ...mergeSettings(tools[mode]), mode }
    // JOIN + VALUES só existe no SQL Server: ali o banco foi uma escolha.
    const isChosen = mode === 'update' && settings.update.style === 'join'
    if (hasOldDefault && !isChosen && settings.database.dialect === 'sqlserver') {
      settings.database.dialect = DEFAULT_SETTINGS.database.dialect
    }
    return settings
  }
  return {
    revision: REVISION,
    mode: isMode(source.mode) ? source.mode : DEFAULT_SETTINGS.mode,
    tools: Object.fromEntries(MODES.map((mode) => [mode, read(mode)])) as Record<Mode, Settings>,
  }
}

/**
 * Até a versão 2, todas as ferramentas dividiam os mesmos parâmetros. O que foi
 * escolhido é mantido, menos os padrões antigos que mudaram: banco e limite do IN.
 */
export function migrateV2(saved: unknown): Workspace {
  const old = mergeSettings(saved)
  if (old.database.dialect === 'generic') old.database.dialect = DEFAULT_SETTINGS.database.dialect
  if (old.in.maxPerIn === 0) old.in.maxPerIn = DEFAULT_SETTINGS.in.maxPerIn
  return mergeWorkspace({
    mode: old.mode,
    tools: { in: old, update: old, format: old, compare: old },
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
