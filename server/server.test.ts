import { createServer, get, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import type { DatabaseSchema, QueryResponse } from '../src/core/database/types'
import { createApi } from './api'
import { cacheSchema, readSchema } from './schema'
import { MessageReader, readColumns, readRow, startup } from './protocol'
import { ScramClient } from './scram'

describe('SCRAM-SHA-256', () => {
  it('responde como no exemplo da RFC 7677', () => {
    const client = new ScramClient('pencil', 'rOprNGfwEbeRWgbNEkqO', 'user')
    expect(client.first()).toBe('n,,n=user,r=rOprNGfwEbeRWgbNEkqO')
    const serverFirst = 'r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0,s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096'
    expect(client.final(serverFirst)).toBe(
      'c=biws,r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0,p=dHzbZapWIk4jUhN+Ute9ytag9zjfMHgsqmmiz7AndVQ=',
    )
    expect(() => client.verify('v=6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4=')).not.toThrow()
  })

  it('recusa um banco que não comprova a senha', () => {
    const client = new ScramClient('pencil', 'rOprNGfwEbeRWgbNEkqO', 'user')
    client.final('r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0,s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096')
    expect(() => client.verify('v=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=')).toThrow()
  })

  it('recusa uma resposta que não continua o código que ele mandou', () => {
    const client = new ScramClient('pencil', 'abc', 'user')
    expect(() => client.final('r=xyz,s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096')).toThrow()
  })
})

/** Monta uma mensagem do banco, como chega pela rede. */
function backend(type: string, body: Buffer): Buffer {
  const size = Buffer.alloc(4)
  size.writeInt32BE(body.length + 4)
  return Buffer.concat([Buffer.from(type), size, body])
}

describe('protocolo', () => {
  it('a primeira mensagem tem o tamanho certo e termina em zero', () => {
    const message = startup('toolkit', 'teste')
    expect(message.readInt32BE(0)).toBe(message.length)
    expect(message.readInt32BE(4)).toBe(196_608)
    expect(message.at(-1)).toBe(0)
    expect(message.toString('utf8')).toContain('user\0toolkit\0database\0teste\0')
  })

  it('junta mensagens que chegam em pedaços', () => {
    const data = Buffer.concat([backend('Z', Buffer.from('I')), backend('C', Buffer.from('SELECT 1\0'))])
    const reader = new MessageReader()
    const received = [...reader.push(data.subarray(0, 3)), ...reader.push(data.subarray(3, 9)), ...reader.push(data.subarray(9))]
    expect(received.map(({ type, body }) => [type, body.toString()])).toEqual([
      ['Z', 'I'],
      ['C', 'SELECT 1\0'],
    ])
  })

  it('lê as colunas e as linhas, com NULL', () => {
    const column = (name: string, type: number) => {
      const fixed = Buffer.alloc(18)
      fixed.writeInt32BE(type, 6)
      return Buffer.concat([Buffer.from(`${name}\0`), fixed])
    }
    const count = Buffer.from([0, 2])
    expect(readColumns(Buffer.concat([count, column('c_codigo', 1043), column('n_preco', 1700)]))).toEqual([
      { name: 'c_codigo', type: 1043 },
      { name: 'n_preco', type: 1700 },
    ])
    const row = Buffer.from([0, 2, 0, 0, 0, 5, ...Buffer.from('07349'), 255, 255, 255, 255])
    expect(readRow(row).map((cell) => cell?.toString() ?? null)).toEqual(['07349', null])
  })
})

describe('rotas do serviço', () => {
  let server: Server
  const logs: string[] = []
  let schemaAnswer: DatabaseSchema | null = null

  afterEach(() => {
    server?.close()
    logs.length = 0
  })

  async function start(run: (sql: string) => Promise<QueryResponse>) {
    const api = createApi({
      status: { database: 'teste', maxRows: 1000, timeoutSeconds: 15 },
      hosts: ['toolkit.local'],
      run,
      schema: async () => schemaAnswer,
      log: (line) => logs.push(line),
    })
    server = createServer((request, response) => void api(request, response))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  }

  const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${url}/api/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })

  it('informa o banco e os limites', async () => {
    const url = await start(async () => ({ ok: false, message: '' }))
    const response = await fetch(`${url}/api/status`)
    expect(await response.json()).toEqual({ database: 'teste', maxRows: 1000, timeoutSeconds: 15 })
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('roda o SQL e registra quem pediu', async () => {
    const url = await start(async (sql) => ({
      ok: true,
      columns: [{ name: 'sql', type: 25 }],
      rows: [[sql]],
      truncated: false,
      command: 'SELECT 1',
      ms: 3,
    }))
    const response = await post(url, { sql: 'SELECT 1' })
    expect(await response.json()).toMatchObject({ ok: true, rows: [['SELECT 1']] })
    expect(logs[0]).toMatch(/^127\.0\.0\.1 ok 1 linhas 3ms \| SELECT 1$/)
  })

  it('também funciona em uma subpasta', async () => {
    const url = await start(async () => ({ ok: false, message: 'erro' }))
    expect((await fetch(`${url}/toolkit/api/status`)).status).toBe(200)
  })

  it('só aceita JSON: um formulário de outro site não chega a rodar nada', async () => {
    let ran = false
    const url = await start(async () => {
      ran = true
      return { ok: false, message: '' }
    })
    const response = await fetch(`${url}/api/query`, { method: 'POST', body: 'sql=SELECT 1' })
    expect(response.status).toBe(415)
    expect(ran).toBe(false)
  })

  it('recusa um nome de endereço desconhecido', async () => {
    const url = await start(async () => ({ ok: false, message: '' }))
    const port = new URL(url).port
    const ask = (host: string) =>
      new Promise<number>((resolve) =>
        get({ host: '127.0.0.1', port, path: '/api/status', headers: { host } }, (response) => {
          response.resume()
          resolve(response.statusCode ?? 0)
        }),
      )
    expect(await ask('site-de-fora.com')).toBe(403)
    expect(await ask(`toolkit.local:${port}`)).toBe(200)
    expect(await ask('192.168.0.10:8080')).toBe(200)
  })

  it('recusa SQL vazio, grande demais ou com o caractere nulo', async () => {
    const url = await start(async () => ({ ok: false, message: '' }))
    expect((await post(url, { sql: '  ' })).status).toBe(400)
    expect((await post(url, { sql: 'SELECT 1\0' })).status).toBe(400)
    expect((await post(url, { sql: 'x'.repeat(300_000) })).status).toBe(413)
  })

  it('a falha do banco vira uma mensagem, sem derrubar o serviço', async () => {
    const url = await start(async () => {
      throw new Error('interno')
    })
    const response = await post(url, { sql: 'SELECT 1' })
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ ok: false, message: 'O serviço do banco falhou' })
  })

  it('lista as tabelas e as colunas', async () => {
    schemaAnswer = { tables: [{ name: 'a_produt', columns: [{ name: 'c_codigo', type: 'varchar(5)' }] }] }
    const url = await start(async () => ({ ok: false, message: '' }))
    expect(await (await fetch(`${url}/api/schema`)).json()).toEqual(schemaAnswer)
    schemaAnswer = null
    expect((await fetch(`${url}/api/schema`)).status).toBe(502)
    expect((await fetch(`${url}/api/schema`, { method: 'POST' })).status).toBe(405)
  })
})

describe('tabelas do banco', () => {
  it('lê uma linha por tabela, com as colunas em ordem', () => {
    const schema = readSchema({
      ok: true,
      columns: [],
      rows: [
        ['a_produt', 'c_codigo\tvarchar(5)\nn_preco\tnumeric(15,2)'],
        ['fiscal.a_tabncm', 'c_codigo\tbpchar(8)'],
        [null, null],
      ],
      truncated: false,
      command: 'SELECT 2',
      ms: 1,
    })
    expect(schema).toEqual({
      tables: [
        {
          name: 'a_produt',
          columns: [
            { name: 'c_codigo', type: 'varchar(5)' },
            { name: 'n_preco', type: 'numeric(15,2)' },
          ],
        },
        { name: 'fiscal.a_tabncm', columns: [{ name: 'c_codigo', type: 'bpchar(8)' }] },
      ],
    })
    expect(readSchema({ ok: false, message: 'erro' })).toBeNull()
  })

  it('guarda a lista por um tempo e não guarda a falha', async () => {
    let calls = 0
    let time = 0
    let answer: DatabaseSchema | null = null
    const get = cacheSchema(
      async () => (calls++, answer),
      1000,
      () => time,
    )
    expect(await get()).toBeNull()
    answer = { tables: [] }
    expect(await get()).toEqual({ tables: [] })
    expect(await get()).toEqual({ tables: [] })
    expect(calls).toBe(2)
    time = 2000
    await get()
    expect(calls).toBe(3)
  })
})
