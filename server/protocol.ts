/**
 * Mensagens do protocolo do PostgreSQL (versão 3), sem biblioteca: só o que o serviço usa.
 * https://www.postgresql.org/docs/current/protocol-message-formats.html
 */

const int16 = (value: number) => {
  const bytes = Buffer.alloc(2)
  bytes.writeInt16BE(value)
  return bytes
}

const int32 = (value: number) => {
  const bytes = Buffer.alloc(4)
  bytes.writeInt32BE(value)
  return bytes
}

/** Texto terminado em zero, como o PostgreSQL lê. */
const cstring = (text: string) => Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([0])])

/** Tipo em uma letra, tamanho (que conta a si mesmo) e conteúdo. */
function message(type: string, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts)
  return Buffer.concat([Buffer.from(type, 'latin1'), int32(body.length + 4), body])
}

/** Primeira mensagem: versão 3.0 do protocolo, usuário, banco e o nome que aparece em pg_stat_activity. */
export function startup(user: string, database: string): Buffer {
  const pairs = { user, database, application_name: 'ToolKit' }
  const body = Buffer.concat([
    int32(196_608),
    ...Object.entries(pairs).flatMap(([key, value]) => [cstring(key), cstring(value)]),
    Buffer.from([0]),
  ])
  return Buffer.concat([int32(body.length + 4), body])
}

export const password = (text: string) => message('p', cstring(text))

export const saslInitial = (mechanism: string, data: string) => {
  const bytes = Buffer.from(data, 'utf8')
  return message('p', cstring(mechanism), int32(bytes.length), bytes)
}

export const saslResponse = (data: string) => message('p', Buffer.from(data, 'utf8'))

/** Consulta simples: aceita vários comandos separados por ponto e vírgula. */
export const simpleQuery = (sql: string) => message('Q', cstring(sql))

/**
 * Consulta estendida, sem nome. O PostgreSQL recusa mais de um comando aqui: o SQL de
 * quem usa o site não consegue emendar um COMMIT e sair da transação somente leitura.
 */
export const extendedQuery = (sql: string, maxRows: number) =>
  Buffer.concat([
    message('P', cstring(''), cstring(sql), int16(0)),
    message('B', cstring(''), cstring(''), int16(0), int16(0), int16(0)),
    message('D', Buffer.from('P', 'latin1'), cstring('')),
    message('E', cstring(''), int32(maxRows)),
    message('S'),
  ])

export const terminate = () => message('X')

export interface BackendMessage {
  type: string
  body: Buffer
}

/** Junta os pedaços que chegam pela rede e devolve as mensagens completas. */
export class MessageReader {
  private pending: Buffer = Buffer.alloc(0)

  push(chunk: Buffer): BackendMessage[] {
    this.pending = this.pending.length ? Buffer.concat([this.pending, chunk]) : chunk
    const messages: BackendMessage[] = []
    while (this.pending.length >= 5) {
      const size = this.pending.readInt32BE(1)
      if (size < 4) throw new Error('O banco respondeu algo que não é do protocolo do PostgreSQL')
      if (this.pending.length < size + 1) break
      messages.push({ type: String.fromCharCode(this.pending[0]), body: this.pending.subarray(5, size + 1) })
      this.pending = this.pending.subarray(size + 1)
    }
    return messages
  }
}

/** Campos do erro, pelas letras do protocolo: M mensagem, C código, P posição, D detalhe, H dica. */
export function readFields(body: Buffer): Record<string, string> {
  const fields: Record<string, string> = {}
  let offset = 0
  while (offset < body.length && body[offset] !== 0) {
    const end = body.indexOf(0, offset + 1)
    fields[String.fromCharCode(body[offset])] = body.toString('utf8', offset + 1, end)
    offset = end + 1
  }
  return fields
}

export function readColumns(body: Buffer): { name: string; type: number }[] {
  const count = body.readInt16BE(0)
  const columns = []
  let offset = 2
  for (let index = 0; index < count; index++) {
    const end = body.indexOf(0, offset)
    const name = body.toString('utf8', offset, end)
    // Depois do nome: tabela (4), posição (2), tipo (4), tamanho (2), modificador (4), formato (2).
    columns.push({ name, type: body.readInt32BE(end + 7) })
    offset = end + 19
  }
  return columns
}

export function readRow(body: Buffer): (Buffer | null)[] {
  const count = body.readInt16BE(0)
  const cells: (Buffer | null)[] = []
  let offset = 2
  for (let index = 0; index < count; index++) {
    const size = body.readInt32BE(offset)
    offset += 4
    cells.push(size < 0 ? null : body.subarray(offset, offset + size))
    offset += Math.max(0, size)
  }
  return cells
}

/** Lista de textos terminados em zero, como os mecanismos de senha que o banco aceita. */
export function readStrings(body: Buffer): string[] {
  return body.toString('utf8').split('\0').filter(Boolean)
}
