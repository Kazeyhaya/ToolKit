import type { IncomingMessage, ServerResponse } from 'node:http'
import { isIP } from 'node:net'
import type { DatabaseSchema, DatabaseStatus, QueryResponse } from '../src/core/database/types'
import { ServiceError } from './postgres'

/** As rotas do serviço: /api/status diz que ele existe, /api/schema lista tabelas e colunas, /api/query roda um comando. */

export interface ApiOptions {
  status: DatabaseStatus
  /** Nomes pelos quais o servidor é acessado, além do IP. Ex.: toolkit.empresa.local */
  hosts: string[]
  run: (sql: string) => Promise<QueryResponse>
  /** null quando o banco não respondeu. */
  schema: () => Promise<DatabaseSchema | null>
  log: (line: string) => void
}

const MAX_BODY = 200 * 1024
const MAX_SQL = 100_000
/** Consultas ao mesmo tempo. As outras esperam a vez do lado de quem usa. */
const MAX_RUNNING = 4

function send(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(JSON.stringify(body))
}

const fail = (response: ServerResponse, status: number, message: string) =>
  send(response, status, { ok: false, message } satisfies QueryResponse)

/**
 * Só aceita o endereço pelo IP ou por um nome conhecido. Sem isso, uma página de fora
 * poderia apontar um nome dela para o servidor e ler as respostas (DNS rebinding).
 */
function isKnownHost(header: string | undefined, hosts: string[]): boolean {
  if (!header) return false
  const name = header.replace(/:\d+$/, '').replace(/^\[(.*)\]$/, '$1').toLowerCase()
  return isIP(name) !== 0 || name === 'localhost' || hosts.includes(name)
}

/** Quem pediu. Atrás do nginx, o endereço real vem no cabeçalho que ele mesmo põe. */
function clientOf(request: IncomingMessage): string {
  const direct = request.socket.remoteAddress ?? ''
  const isProxy = direct === '127.0.0.1' || direct === '::1' || direct === '::ffff:127.0.0.1'
  const forwarded = request.headers['x-real-ip']
  return isProxy && typeof forwarded === 'string' ? forwarded : direct
}

async function readBody(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY) return null
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** Uma linha só, para o registro: quem, quando, quanto tempo e o começo do SQL. */
const summarize = (sql: string) => sql.replace(/\s+/g, ' ').trim().slice(0, 300)

export function createApi({ status, hosts, run, schema, log }: ApiOptions) {
  let running = 0

  return async (request: IncomingMessage, response: ServerResponse) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname
    if (!isKnownHost(request.headers.host, hosts)) return fail(response, 403, 'Endereço não reconhecido pelo serviço')

    if (path.endsWith('/api/status')) {
      if (request.method !== 'GET') return fail(response, 405, 'Use GET')
      return send(response, 200, status)
    }
    if (path.endsWith('/api/schema')) {
      if (request.method !== 'GET') return fail(response, 405, 'Use GET')
      const tables = await schema()
      return tables ? send(response, 200, tables) : fail(response, 502, 'O banco não informou as tabelas')
    }
    if (!path.endsWith('/api/query')) return fail(response, 404, 'Rota desconhecida')
    // Exigir JSON obriga o navegador a pedir licença antes de um envio vindo de outro site, e o serviço não dá.
    if (request.method !== 'POST') return fail(response, 405, 'Use POST')
    if (!request.headers['content-type']?.startsWith('application/json')) return fail(response, 415, 'Envie JSON')

    const body = await readBody(request)
    if (body === null) return fail(response, 413, 'O SQL é grande demais')
    let sql: unknown
    try {
      sql = (JSON.parse(body) as { sql?: unknown }).sql
    } catch {
      return fail(response, 400, 'O pedido não é um JSON válido')
    }
    if (typeof sql !== 'string' || !sql.trim()) return fail(response, 400, 'Não há SQL para executar')
    if (sql.length > MAX_SQL || sql.includes('\0')) return fail(response, 400, 'O SQL é grande demais ou tem caracteres inválidos')
    if (running >= MAX_RUNNING) return fail(response, 503, 'Há muitas consultas rodando agora. Tente de novo em instantes')

    running++
    const client = clientOf(request)
    try {
      const result = await run(sql)
      const outcome = result.ok ? `ok ${result.rows.length} linhas ${result.ms}ms` : `erro ${result.message}`
      log(`${client} ${outcome} | ${summarize(sql)}`)
      send(response, 200, result)
    } catch (error) {
      const message = error instanceof ServiceError ? error.message : 'O serviço do banco falhou'
      log(`${client} falha ${(error as Error).message} | ${summarize(sql)}`)
      fail(response, 502, message)
    } finally {
      running--
    }
  }
}
