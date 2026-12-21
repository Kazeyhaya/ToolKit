import { createServer } from 'node:http'
import { createApi } from './api'
import { runQuery, type DatabaseConfig } from './postgres'
import { cacheSchema, MAX_SCHEMA_TABLES, readSchema, SCHEMA_SQL } from './schema'

/**
 * Serviço do banco do ToolKit. Roda no servidor, atrás do nginx, e é o único que conhece
 * a senha do banco. Configuração pelas variáveis de ambiente (veja server/README.md).
 */

const env = process.env

function required(name: string): string {
  const value = env[name]
  if (!value) {
    console.error(`Falta a variável ${name}. Veja server/README.md.`)
    process.exit(1)
  }
  return value
}

/** Número dentro dos limites, ou o padrão. */
function number(name: string, fallback: number, min: number, max: number): number {
  const value = Number(env[name] ?? fallback)
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback
}

const config: DatabaseConfig = {
  host: env.PGHOST ?? '127.0.0.1',
  port: number('PGPORT', 5432, 1, 65_535),
  database: required('PGDATABASE'),
  user: required('PGUSER'),
  password: required('PGPASSWORD'),
  maxRows: number('TOOLKIT_MAX_ROWS', 1000, 1, 50_000),
  timeoutSeconds: number('TOOLKIT_TIMEOUT', 15, 1, 120),
}

const api = createApi({
  status: { database: config.database, maxRows: config.maxRows, timeoutSeconds: config.timeoutSeconds },
  hosts: (env.TOOLKIT_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean),
  run: (sql) => runQuery(config, sql),
  // O catálogo pode ser grande: limite e tempo próprios, sem mudar os das consultas.
  schema: cacheSchema(
    async () => readSchema(await runQuery({ ...config, maxRows: MAX_SCHEMA_TABLES, timeoutSeconds: Math.max(config.timeoutSeconds, 30) }, SCHEMA_SQL)),
    10 * 60 * 1000,
  ),
  log: (line) => console.log(`${new Date().toISOString()} ${line}`),
})

// Só no próprio servidor: quem vem de fora passa pelo nginx.
const listen = { host: env.TOOLKIT_API_HOST ?? '127.0.0.1', port: number('TOOLKIT_API_PORT', 8787, 1, 65_535) }
const server = createServer((request, response) => {
  api(request, response).catch((error: Error) => {
    // Um pedido interrompido no meio não pode derrubar o serviço.
    console.error(`${new Date().toISOString()} ${error.message}`)
    if (!response.headersSent) response.writeHead(500)
    response.end()
  })
})
server.listen(listen, () =>
  console.log(`Serviço do banco em http://${listen.host}:${listen.port}, banco ${config.database} em ${config.host}`),
)
