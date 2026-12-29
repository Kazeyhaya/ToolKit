/** Tipos compartilhados por toda a lógica das ferramentas. */

export type ToolMode =
  | 'select'
  | 'in'
  | 'update'
  | 'format'
  | 'sqldiff'
  | 'templates'
  | 'excel'
  | 'compare'
  | 'xml'
  | 'nfe'
  | 'ncm'
  | 'taxes'
  | 'rtc'
  | 'cnpj'
  | 'documents'
  | 'testdata'
  | 'json'
  | 'csv'
  | 'text'
  | 'dates'
  | 'releases'

/** O que pode estar aberto: uma ferramenta, a tela inicial ou a página de ajuda. */
export type Mode = ToolMode | 'help' | 'home'

/** Modos que geram SQL a partir do texto colado. */
export type SqlMode = Extract<Mode, 'in' | 'update' | 'format'>

export const isSqlMode = (mode: Mode): mode is SqlMode => mode === 'in' || mode === 'update' || mode === 'format'

export type IssueLevel = 'error' | 'warning' | 'info' | 'success'

/** Página que explica como resolver um aviso. */
export interface HelpLink {
  label: string
  title: string
  url: string
}

/** Aviso exibido na conferência. `lines` aponta para as linhas coladas (a partir de 1). */
export interface Issue {
  level: IssueLevel
  message: string
  lines?: number[]
  help?: HelpLink
}

/** Totais da entrada, mostrados na faixa abaixo do editor. */
export interface InputSummary {
  items: number
  /** Nome dos itens no singular e no plural. */
  noun: [one: string, many: string]
  /** null quando o modo não remove duplicados. */
  duplicates: number | null
  /** null quando a ferramenta não separa válidos de inválidos. */
  invalid: number | null
  /** Nome dos inválidos, quando não é "inválido". */
  invalidNoun?: [one: string, many: string]
  /** Linhas com algum item inválido, em ordem. */
  invalidLines: number[]
}

export interface GenerationResult {
  sql: string
  /** Números do resultado, ex.: "2 UPDATEs". */
  stats: string[]
  issues: Issue[]
  /** Ausente quando não há o que ler. */
  input?: InputSummary
  /** SELECT que mostra as linhas que o script alteraria. */
  previewSql?: string
  /** Motivo que impede copiar ou baixar um SQL ainda incompleto. */
  blocked?: string
}

/** Valor lido do texto colado, com a linha de origem. */
export interface Token {
  value: string
  line: number
}

/** Par código + valor lido de uma linha. `null` vira NULL no SQL. */
export interface PairRow {
  key: string
  value: string | null
  line: number
}

export interface RejectedLine {
  line: number
  reason: string
}
