/** Tipos compartilhados por toda a lógica de geração de SQL. */

export type Mode = 'in' | 'update' | 'format'

export type IssueLevel = 'error' | 'warning' | 'info'

/** Aviso exibido na conferência. `lines` aponta para as linhas coladas (a partir de 1). */
export interface Issue {
  level: IssueLevel
  message: string
  lines?: number[]
}

export interface GenerationResult {
  sql: string
  /** Números do resultado, ex.: "12 códigos". */
  stats: string[]
  issues: Issue[]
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
