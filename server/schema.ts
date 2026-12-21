import type { DatabaseSchema, QueryResponse } from '../src/core/database/types'

/**
 * Tabelas e colunas que o usuário do serviço consegue ler, uma linha por tabela.
 * O information_schema só mostra o que ele tem permissão de ver: é exatamente o que dá para consultar.
 * Funciona do PostgreSQL 9.0 em diante (string_agg com ORDER BY).
 */
export const SCHEMA_SQL = `SELECT
  CASE WHEN table_schema = 'public' THEN table_name ELSE table_schema || '.' || table_name END AS tabela,
  string_agg(
    column_name || chr(9) || CASE
      WHEN character_maximum_length IS NOT NULL THEN udt_name || '(' || character_maximum_length || ')'
      WHEN udt_name = 'numeric' AND numeric_precision IS NOT NULL THEN 'numeric(' || numeric_precision || ',' || numeric_scale || ')'
      ELSE udt_name
    END,
    chr(10) ORDER BY ordinal_position
  ) AS colunas
FROM information_schema.columns
WHERE table_schema NOT IN ('pg_catalog', 'information_schema') AND table_schema NOT LIKE 'pg\\_%'
GROUP BY 1
ORDER BY 1`

/** Bancos de ERP passam de mil tabelas, mas não de dezenas de milhares. */
export const MAX_SCHEMA_TABLES = 20_000

/** Monta a lista a partir da resposta do banco. */
export function readSchema(response: QueryResponse): DatabaseSchema | null {
  if (!response.ok) return null
  return {
    tables: response.rows.flatMap(([name, columns]) =>
      name
        ? [
            {
              name,
              columns: (columns ?? '').split('\n').flatMap((line) => {
                const [column, type = ''] = line.split('\t')
                return column ? [{ name: column, type }] : []
              }),
            },
          ]
        : [],
    ),
  }
}

/** A lista muda pouco: guarda por um tempo para não consultar o catálogo a cada página aberta. */
export function cacheSchema(load: () => Promise<DatabaseSchema | null>, ttlMs: number, now = () => Date.now()) {
  let cached: { at: number; value: Promise<DatabaseSchema | null> } | null = null
  return () => {
    if (!cached || now() - cached.at > ttlMs) {
      const value = load().catch(() => null)
      cached = { at: now(), value }
      // Uma falha não fica guardada: a próxima página tenta de novo.
      void value.then((schema) => {
        if (!schema && cached?.value === value) cached = null
      })
    }
    return cached.value
  }
}
