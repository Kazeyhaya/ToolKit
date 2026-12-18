/** O que o serviço do banco responde, e como o site mostra. Usado pelos dois lados. */

export interface QueryColumn {
  name: string
  /** Código do tipo no PostgreSQL (OID). */
  type: number
}

export interface QuerySuccess {
  ok: true
  columns: QueryColumn[]
  /** null é NULL no banco. */
  rows: (string | null)[][]
  /** Havia mais linhas que o limite do serviço. */
  truncated: boolean
  /** O que o banco disse ao terminar, ex.: "SELECT 12". */
  command: string
  ms: number
}

export interface QueryFailure {
  ok: false
  message: string
  detail?: string
  hint?: string
  /** Posição do erro no SQL, contando do 1, como o PostgreSQL informa. */
  position?: number
}

export type QueryResponse = QuerySuccess | QueryFailure

/** O que o serviço informa ao site, para ele saber se mostra o botão Executar. */
export interface DatabaseStatus {
  database: string
  maxRows: number
  timeoutSeconds: number
}
