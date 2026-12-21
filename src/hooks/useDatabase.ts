import { useEffect, useRef, useState } from 'react'
import type { DatabaseSchema, DatabaseStatus, QueryFailure, QueryResponse, QuerySuccess } from '../core/database/types'

/**
 * O banco só existe quando o ToolKit está no servidor da empresa, com o serviço em /api.
 * Na Vercel e no computador de quem programa, a pergunta falha e o botão Executar não aparece.
 */

const apiUrl = (path: string) => new URL(`api/${path}`, document.baseURI)

const isStatus = (value: unknown): value is DatabaseStatus => {
  const { database, maxRows, timeoutSeconds } = (value ?? {}) as Partial<DatabaseStatus>
  return typeof database === 'string' && typeof maxRows === 'number' && typeof timeoutSeconds === 'number'
}

/** Pergunta uma vez só: a resposta não muda enquanto a página está aberta. */
let asked: Promise<DatabaseStatus | null> | null = null

function askStatus(): Promise<DatabaseStatus | null> {
  asked ??= fetch(apiUrl('status'), { cache: 'no-store' })
    .then(async (response) => {
      // Sem o serviço, o servidor pode devolver a própria página: só vale um JSON.
      if (!response.ok || !response.headers.get('content-type')?.includes('json')) return null
      const status: unknown = await response.json()
      return isStatus(status) ? status : null
    })
    .catch(() => null)
  return asked
}

export function useDatabaseStatus(): DatabaseStatus | null {
  const [status, setStatus] = useState<DatabaseStatus | null>(null)
  useEffect(() => {
    let isCurrent = true
    void askStatus().then((answer) => isCurrent && setStatus(answer))
    return () => {
      isCurrent = false
    }
  }, [])
  return status
}

const isSchema = (value: unknown): value is DatabaseSchema =>
  Array.isArray((value as Partial<DatabaseSchema> | null)?.tables) &&
  (value as DatabaseSchema).tables.every((table) => typeof table?.name === 'string' && Array.isArray(table.columns))

let schemaAsked: Promise<DatabaseSchema | null> | null = null

/** Tabelas e colunas do banco de teste, para sugerir nomes. Só pergunta quando o serviço existe. */
export function useDatabaseSchema(database: DatabaseStatus | null): DatabaseSchema | null {
  const [schema, setSchema] = useState<DatabaseSchema | null>(null)
  useEffect(() => {
    if (!database) return
    let isCurrent = true
    schemaAsked ??= fetch(apiUrl('schema'), { cache: 'no-store' })
      .then(async (response) => {
        const answer: unknown = response.ok ? await response.json() : null
        return isSchema(answer) ? answer : null
      })
      .catch(() => null)
    void schemaAsked.then((answer) => {
      // Uma falha não fica guardada: ao voltar para a ferramenta, pergunta de novo.
      if (!answer) schemaAsked = null
      if (isCurrent) setSchema(answer)
    })
    return () => {
      isCurrent = false
    }
  }, [database])
  return schema
}

export type QueryState =
  | { name: 'idle' }
  | { name: 'running'; sql: string }
  | { name: 'done'; sql: string; result: QuerySuccess }
  | { name: 'failed'; sql: string; failure: QueryFailure }

const unreachable = (message: string): QueryFailure => ({ ok: false, message })

async function sendQuery(sql: string, signal: AbortSignal): Promise<QueryResponse> {
  let response: Response
  try {
    response = await fetch(apiUrl('query'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql }),
      signal,
    })
  } catch (error) {
    if (signal.aborted) throw error
    return unreachable('O serviço do banco não respondeu. Confira se ele está rodando no servidor')
  }
  const answer = (await response.json().catch(() => null)) as QueryResponse | null
  if (!answer || typeof answer.ok !== 'boolean') return unreachable(`O serviço do banco falhou (erro ${response.status})`)
  return answer
}

/** Executa um SQL de cada vez. Executar de novo, ou cancelar, abandona a consulta anterior. */
export function useQuery() {
  const [state, setState] = useState<QueryState>({ name: 'idle' })
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => controller.current?.abort(), [])

  const run = async (sql: string) => {
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    setState({ name: 'running', sql })
    try {
      const result = await sendQuery(sql, current.signal)
      setState(result.ok ? { name: 'done', sql, result } : { name: 'failed', sql, failure: result })
    } catch {
      // Cancelada: quem cancelou já mudou o estado.
    }
  }

  const cancel = () => {
    controller.current?.abort()
    setState({ name: 'idle' })
  }

  return { state, run, cancel }
}
