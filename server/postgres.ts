import { createHash } from 'node:crypto'
import { connect, type Socket } from 'node:net'
import type { QueryFailure, QueryResponse } from '../src/core/database/types'
import * as protocol from './protocol'
import { ScramClient } from './scram'

/** Conexão com o PostgreSQL só para uma consulta, sempre em transação somente leitura. */

export interface DatabaseConfig {
  host: string
  port: number
  database: string
  user: string
  password: string
  /** Linhas devolvidas, no máximo. O resto nem sai do banco. */
  maxRows: number
  timeoutSeconds: number
}

/** Mais que isso não cabe com folga na memória do navegador. */
const MAX_BYTES = 50 * 1024 * 1024
const CONNECT_TIMEOUT_MS = 5000

/** Falha de conexão ou de senha: um problema do serviço, e não do SQL de quem usa. */
export class ServiceError extends Error {}

/** As mensagens do banco, uma de cada vez, na ordem em que chegam. */
class Messages {
  private readonly reader = new protocol.MessageReader()
  private readonly queue: protocol.BackendMessage[] = []
  private waiting: { resolve: (message: protocol.BackendMessage) => void; reject: (error: Error) => void } | null =
    null
  private failure: Error | null = null

  constructor(socket: Socket) {
    socket.on('data', (chunk: Buffer) => {
      try {
        this.queue.push(...this.reader.push(chunk))
      } catch (error) {
        this.fail(error as Error)
      }
      this.deliver()
    })
    socket.on('error', (error) => this.fail(new ServiceError(`A conexão com o banco caiu: ${error.message}`)))
    socket.on('close', () => this.fail(new ServiceError('O banco fechou a conexão')))
  }

  fail(error: Error) {
    this.failure ??= error
    this.deliver()
  }

  private deliver() {
    if (!this.waiting) return
    const next = this.queue.shift()
    if (next) {
      this.waiting.resolve(next)
      this.waiting = null
    } else if (this.failure) {
      this.waiting.reject(this.failure)
      this.waiting = null
    }
  }

  next(): Promise<protocol.BackendMessage> {
    return new Promise((resolve, reject) => {
      this.waiting = { resolve, reject }
      this.deliver()
    })
  }
}

const md5 = (data: string | Buffer) => createHash('md5').update(data).digest('hex')

/** Abre a conexão e entra com a senha, em qualquer um dos métodos que o PostgreSQL usa. */
interface Connection {
  socket: Socket
  messages: Messages
  /** Como o banco guarda o texto, ex.: UTF8, LATIN1 ou SQL_ASCII. */
  encoding: string
}

async function open(config: DatabaseConfig): Promise<Connection> {
  const socket = connect({ host: config.host, port: config.port })
  const messages = new Messages(socket)
  try {
    return await signIn(config, socket, messages)
  } catch (error) {
    socket.destroy()
    throw error
  }
}

async function signIn(config: DatabaseConfig, socket: Socket, messages: Messages): Promise<Connection> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new ServiceError('O banco não respondeu')), CONNECT_TIMEOUT_MS)
    socket.once('connect', () => {
      clearTimeout(timer)
      resolve()
    })
    socket.once('error', (error) => {
      clearTimeout(timer)
      reject(new ServiceError(`Não deu para conectar ao banco: ${error.message}`))
    })
  })
  socket.write(protocol.startup(config.user, config.database))

  let scram: ScramClient | null = null
  let encoding = ''
  for (;;) {
    const { type, body } = await messages.next()
    if (type === 'Z') return { socket, messages, encoding }
    if (type === 'S') {
      const [name, value] = protocol.readStrings(body)
      if (name === 'server_encoding') encoding = value ?? ''
    }
    if (type === 'E') throw new ServiceError(`O banco recusou a conexão: ${protocol.readFields(body).M}`)
    if (type !== 'R') continue
    const code = body.readInt32BE(0)
    if (code === 3) socket.write(protocol.password(config.password))
    else if (code === 5) {
      const salt = body.subarray(4, 8)
      socket.write(protocol.password(`md5${md5(Buffer.concat([Buffer.from(md5(config.password + config.user)), salt]))}`))
    } else if (code === 10) {
      if (!protocol.readStrings(body.subarray(4)).includes('SCRAM-SHA-256')) {
        throw new ServiceError('O banco pede um tipo de senha que o serviço não conhece')
      }
      scram = new ScramClient(config.password)
      socket.write(protocol.saslInitial('SCRAM-SHA-256', scram.first()))
    } else if (code === 11 && scram) socket.write(protocol.saslResponse(scram.final(body.toString('utf8', 4))))
    else if (code === 12 && scram) scram.verify(body.toString('utf8', 4))
    else if (code !== 0) throw new ServiceError(`O banco pede um tipo de senha que o serviço não conhece (${code})`)
  }
}

/** Espera o banco ficar pronto de novo. Devolve o erro, se houve. */
async function untilReady(messages: Messages): Promise<Record<string, string> | null> {
  let error: Record<string, string> | null = null
  for (;;) {
    const { type, body } = await messages.next()
    if (type === 'E') error ??= protocol.readFields(body)
    if (type === 'Z') return error
  }
}

const utf8 = new TextDecoder('utf-8', { fatal: true })
const latin = new TextDecoder('windows-1252')

/** Bancos em SQL_ASCII devolvem o texto como foi gravado, muitas vezes em Latin-1. */
function decode(bytes: Buffer): string {
  try {
    return utf8.decode(bytes)
  } catch {
    return latin.decode(bytes)
  }
}

/** Os códigos de erro mais comuns, em português. A mensagem do banco vai junto, como detalhe. */
const ERRORS: Record<string, string> = {
  '42601': 'O SQL tem um erro de sintaxe',
  '42P01': 'A tabela não existe',
  '42703': 'A coluna não existe',
  '42883': 'A função não existe para esses tipos',
  '42702': 'A coluna existe em mais de uma tabela: escreva a tabela antes, como t.coluna',
  '42803': 'Uma coluna precisa estar no GROUP BY ou dentro de uma função como SUM ou COUNT',
  '42501': 'O usuário do ToolKit não tem permissão para ler isso',
  '25006': 'O ToolKit só consulta: alterar dados não é permitido',
  '57014': 'A consulta demorou demais e foi cancelada. Filtre mais no WHERE ou use LIMIT',
  '22P02': 'Um valor não combina com o tipo da coluna, como texto onde se espera número',
  '22007': 'Uma data está escrita de um jeito que o banco não entende',
  '22008': 'Uma data não existe',
  '22012': 'Há uma divisão por zero',
  '42P18': 'O tipo de um valor não pôde ser descoberto',
  '0A000': 'O banco não aceita isso',
}

function toFailure(fields: Record<string, string>): QueryFailure {
  const message = fields.M ?? 'O banco recusou a consulta'
  if (/multiple commands/i.test(message) || /m(ú|u)ltiplos comandos/i.test(message)) {
    return { ok: false, message: 'Execute um comando por vez: tire o que vem depois do primeiro ponto e vírgula' }
  }
  const translated = ERRORS[fields.C]
  const position = Number(fields.P) || undefined
  return {
    ok: false,
    message: translated ?? message,
    detail: [translated && message, fields.D].filter(Boolean).join('. ') || undefined,
    hint: fields.H,
    position,
  }
}

/**
 * Roda um comando e devolve as linhas. A transação somente leitura e o limite de tempo
 * valem mesmo que o usuário do banco tenha mais permissões do que deveria.
 */
export async function runQuery(config: DatabaseConfig, sql: string): Promise<QueryResponse> {
  const started = performance.now()
  const { socket, messages, encoding } = await open(config)
  // O banco cancela a consulta pelo statement_timeout; isto é para quando nem ele responde.
  const timer = setTimeout(
    () => messages.fail(new ServiceError(`O banco não respondeu em ${config.timeoutSeconds} segundos`)),
    (config.timeoutSeconds + 5) * 1000,
  )
  try {
    const timeout = Math.round(config.timeoutSeconds * 1000)
    // Em SQL_ASCII o banco não sabe converter: o texto vem como foi gravado, e decode() resolve.
    const charset = encoding === 'SQL_ASCII' ? '' : "; SET LOCAL client_encoding = 'UTF8'"
    socket.write(protocol.simpleQuery(`BEGIN TRANSACTION READ ONLY; SET LOCAL statement_timeout = ${timeout}${charset}`))
    const setupError = await untilReady(messages)
    if (setupError) throw new ServiceError(`O banco não abriu a transação: ${setupError.M}`)

    socket.write(protocol.extendedQuery(sql, config.maxRows + 1))
    let columns: { name: string; type: number }[] = []
    const rows: (string | null)[][] = []
    let command = ''
    let bytes = 0
    let truncated = false
    let error: Record<string, string> | null = null
    for (;;) {
      const { type, body } = await messages.next()
      if (type === 'T') columns = protocol.readColumns(body)
      else if (type === 'D') {
        bytes += body.length
        if (rows.length < config.maxRows && bytes <= MAX_BYTES) {
          rows.push(protocol.readRow(body).map((cell) => cell && decode(cell)))
        } else truncated = true
      } else if (type === 's') truncated = true
      else if (type === 'C') command = body.toString('utf8', 0, body.length - 1)
      else if (type === 'E') error ??= protocol.readFields(body)
      else if (type === 'Z') break
    }

    socket.write(protocol.simpleQuery('ROLLBACK'))
    await untilReady(messages)
    if (error) return toFailure(error)
    return { ok: true, columns, rows, truncated, command, ms: Math.round(performance.now() - started) }
  } finally {
    clearTimeout(timer)
    if (!socket.destroyed) socket.end(protocol.terminate())
    setTimeout(() => socket.destroy(), 1000).unref()
  }
}
