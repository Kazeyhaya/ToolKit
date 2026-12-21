import { applyNaming } from '../naming'
import type { SelectOptions } from '../select/options'
import { splitList } from '../select/splitList'
import type { Settings } from '../settings'
import type { Issue } from '../types'
import type { DatabaseSchema, SchemaColumn, SchemaTable } from './types'

/** Confere os nomes do "Gerar SQL" com as tabelas do banco. Só avisa: o comando continua liberado. */

const bare = (name: string) => name.replace(/^[["`]|[\]"`]$/g, '').toLowerCase()

/** "a_produt", "public.a_produt" e "dbo"."a_produt" apontam para a mesma tabela. */
export function findTable(schema: DatabaseSchema, written: string, settings: Settings): SchemaTable | undefined {
  const parts = applyNaming('table', written.trim(), settings.naming).split('.').map(bare)
  const wanted = parts[0] === 'public' && parts.length === 2 ? parts[1] : parts.join('.')
  return schema.tables.find(({ name }) => name.toLowerCase() === wanted)
}

const SIMPLE = /^[\p{L}_#@][\p{L}\d_$#@]*$/u
const QUALIFIED = /^(?:[\p{L}_][\p{L}\d_$]*\.)?[\p{L}_#@][\p{L}\d_$#@]*$/u

/** Tabelas citadas no campo Tabela: a primeira e as de cada JOIN. Subconsultas ficam de fora. */
function tablesIn(text: string): string[] {
  if (text.includes('(')) return []
  const words = text.trim().split(/\s+/)
  const names = [words[0]]
  words.forEach((word, index) => {
    if (/^join$/i.test(word) && words[index + 1]) names.push(words[index + 1])
  })
  return names.filter((name) => /^[\p{L}_"[`][\p{L}\d_$."\]`]*$/u.test(name))
}

/** O nome mais parecido, para "Você quis dizer". Só sugere quando a diferença é pequena. */
export function closest(name: string, options: string[]): string | undefined {
  const target = name.toLowerCase()
  let best: { option: string; distance: number } | undefined
  for (const option of options) {
    const distance = editDistance(target, option.toLowerCase(), 3)
    if (distance <= Math.min(3, Math.max(1, Math.floor(target.length / 3))) && (!best || distance < best.distance)) {
      best = { option, distance }
    }
  }
  return best?.option
}

/** Distância de Levenshtein, desistindo quando passa do limite. */
function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      rowMin = Math.min(rowMin, current[j])
    }
    if (rowMin > limit) return limit + 1
    previous = current
  }
  return previous[b.length]
}

const suggestion = (name: string | undefined) => (name ? ` Você quis dizer ${name}?` : '')

const isText = (type: string) => /^(varchar|bpchar|char|text|citext|name)\b/.test(type)
const isNumber = (type: string) => /^(int2|int4|int8|numeric|float4|float8|money|oid)\b/.test(type)
const lengthOf = (type: string) => Number(/\((\d+)\)$/.exec(type)?.[1] ?? 0)

/** As colunas das tabelas do comando. Vazio quando alguma tabela não foi achada. */
export function columnsOf(schema: DatabaseSchema, options: Pick<SelectOptions, 'table'>, settings: Settings): SchemaColumn[] {
  const tables = tablesIn(options.table).map((name) => findTable(schema, name, settings))
  if (!tables.length || tables.some((table) => !table)) return []
  return tables.flatMap((table) => table!.columns)
}

export function checkSchema(options: SelectOptions, schema: DatabaseSchema, settings: Settings): Issue[] {
  const written = options.table.trim()
  if (!written) return []
  const issues: Issue[] = []
  const names = tablesIn(written)
  for (const name of names) {
    if (findTable(schema, name, settings)) continue
    const real = applyNaming('table', name, settings.naming)
    issues.push({
      level: 'warning',
      message: `A tabela ${real} não existe no banco de teste.${suggestion(
        closest(
          bare(real),
          schema.tables.map((table) => table.name),
        ),
      )}`,
    })
  }
  const columns = columnsOf(schema, options, settings)
  if (!columns.length) return issues

  const byName = new Map(columns.map((column) => [column.name.toLowerCase(), column]))
  const tableName = names.length === 1 ? applyNaming('table', names[0], settings.naming) : 'nas tabelas do comando'
  const reported = new Set<string>()
  /** Devolve a coluna do banco, ou avisa que ela não existe. */
  const look = (text: string): SchemaColumn | undefined => {
    const name = text.trim()
    if (!QUALIFIED.test(name)) return undefined
    const last = applyNaming('column', name.slice(name.lastIndexOf('.') + 1), settings.naming)
    const found = byName.get(last.toLowerCase())
    if (!found && SIMPLE.test(last) && !reported.has(last.toLowerCase())) {
      reported.add(last.toLowerCase())
      const where = names.length === 1 ? `em ${tableName}` : tableName
      issues.push({
        level: 'warning',
        message: `A coluna ${last} não existe ${where}.${suggestion(
          closest(
            last,
            columns.map((column) => column.name),
          ),
        )}`,
      })
    }
    return found
  }

  if (options.command === 'select') options.columns.forEach(({ name }) => splitList(name).forEach(look))
  if (options.command === 'update' || options.command === 'insert') {
    options.assignments.forEach(({ column, kind }) => {
      const found = column.trim() ? look(column) : undefined
      if (found) checkKind(found, kind, issues, settings)
    })
  }
  if (options.command !== 'insert') {
    options.conditions.forEach(({ column, kind, operator }) => {
      const found = column.trim() ? look(column) : undefined
      const isTextOnly = operator === 'contains' || operator === 'starts' || operator === 'ends'
      if (found) checkKind(found, isTextOnly ? 'text' : kind, issues, settings)
    })
  }
  return issues
}

/** O tipo do valor escolhido na tela contra o tipo da coluna no banco. */
function checkKind({ name, type }: SchemaColumn, kind: string, issues: Issue[], { codes }: Settings) {
  if (kind === 'number' && isText(type) && !/^c_cod/i.test(name)) {
    issues.push({
      level: 'warning',
      message: `${name} é ${type}: escolha Texto ou Código, ou o PostgreSQL recusa a comparação com número.`,
    })
  } else if ((kind === 'text' || kind === 'code') && isNumber(type)) {
    issues.push({ level: 'warning', message: `${name} é ${type}: escolha Número, sem aspas.` })
  } else if (
    kind === 'code' &&
    codes.zeros === 'pad' &&
    isText(type) &&
    lengthOf(type) &&
    codes.size &&
    lengthOf(type) !== codes.size
  ) {
    issues.push({
      level: 'warning',
      message: `${name} é ${type}, mas os códigos estão sendo completados até ${codes.size} dígitos. Ajuste Dígitos do código nos parâmetros.`,
    })
  }
}
