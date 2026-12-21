import { DIALECTS } from '../dialects'
import { generateFormatted } from '../generators/formatSql'
import { applyNaming } from '../naming'
import type { Settings } from '../settings'
import { checkIdentifier, formatIdentifier } from '../sql'
import { plural } from '../text'
import type { GenerationResult, Issue } from '../types'
import { buildCondition, type Built } from './conditions'
import {
  acceptsTrim,
  hasMixedJoiners,
  isAggregate,
  isBlankCondition,
  type ColumnFunction,
  type SelectColumn,
  type SelectOptions,
} from './options'
import { splitList } from './splitList'

/** Junta o que foi preenchido em "Gerar SQL" em um SELECT, já organizado. */
export function buildSelect(options: SelectOptions, settings: Settings): GenerationResult {
  if (!options.table.trim()) return { sql: '', stats: [], issues: [] }

  const writer = createWriter(settings)
  const columns = readColumns(options.columns, writer)
  const where = buildWhere(options, writer, settings)
  const grouping = buildGrouping(options, columns, writer)
  const order = buildOrder(options, columns, grouping.terms, writer)
  const limit = buildLimit(options, settings, order.terms.length > 0)

  const { top = '', tail = '' } = limit
  const sql = [
    `SELECT ${options.distinct ? 'DISTINCT ' : ''}${top}${columns.map(({ sql }) => sql).join(', ') || '*'}`,
    `FROM ${writer.table(options.table)}${options.tableAlias.trim() ? ` ${writer.alias(options.tableAlias)}` : ''}`,
    where.sql && `WHERE ${where.sql}`,
    grouping.terms.length > 0 && `GROUP BY ${grouping.terms.join(', ')}`,
    grouping.having && `HAVING ${grouping.having}`,
    order.terms.length > 0 && `ORDER BY ${order.terms.map(({ sql }) => sql).join(', ')}`,
    tail,
  ]
  const issues = [
    ...checkNames(options.table, options.columns.map(({ name }) => name), settings),
    ...where.issues,
    ...grouping.issues,
    ...order.issues,
    ...limit.issues,
  ]

  const formatted = generateFormatted(`${sql.filter(Boolean).join('\n')};`, settings)
  issues.push(...formatted.issues.map((issue) => ({ ...issue, lines: undefined })))
  return {
    sql: formatted.sql,
    stats: [
      columns.length ? plural(columns.length, 'coluna', 'colunas') : 'todas as colunas',
      plural(where.count, 'condição', 'condições'),
    ],
    issues: unique(issues),
    blocked: issues.find(({ level }) => level === 'error')?.message,
  }
}

export const unique = (issues: Issue[]) =>
  issues.filter(({ message }, index) => issues.findIndex((other) => other.message === message) === index)

/* ---------- Nomes ---------- */

const SIMPLE_NAME = /^[\p{L}_#@][\p{L}\d_$#@]*$/u
const PATH = /^(?:(?:[\p{L}_#@][\p{L}\d_$#@]*|\[[^\]]+\]|"[^"]+"|`[^`]+`)?\.)*(?:[\p{L}_#@][\p{L}\d_$#@]*|\[[^\]]+\]|"[^"]+"|`[^`]+`)$/u

/** Só um nome recebe prefixo e delimitadores. O resto é expressão e sai como foi digitado. */
const isName = (text: string) => PATH.test(text)

export type Writer = ReturnType<typeof createWriter>

export function createWriter({ database, naming }: Settings) {
  const { dialect, quoteIdentifiers } = database
  const write = (kind: 'table' | 'column', text: string) => {
    const name = text.trim()
    return isName(name) ? formatIdentifier(applyNaming(kind, name, naming), dialect, quoteIdentifiers) : name
  }
  return {
    table: (name: string) => write('table', name),
    column: (name: string) => write('column', name),
    /** Nome com espaço ou símbolo só é aceito entre delimitadores. */
    alias: (text: string) => {
      const name = text.trim()
      return isName(name) && !SIMPLE_NAME.test(name) && !name.includes('.')
        ? name
        : formatIdentifier(name, dialect, quoteIdentifiers || !SIMPLE_NAME.test(name))
    },
    /** O SQL Server só tem TRIM a partir de 2017. */
    trim: (sql: string) => (dialect === 'sqlserver' ? `LTRIM(RTRIM(${sql}))` : `TRIM(${sql})`),
  }
}

/** Confere a tabela e as colunas. Cada coluna pode ter vários nomes separados por vírgula. */
export function checkNames(table: string, columns: string[], { database }: Settings): Issue[] {
  const check = (label: string, name: string) =>
    // Espaço ou parêntese indicam uma expressão, um JOIN ou uma subconsulta.
    !name || name === '*' || /[\s()*+/|']/.test(name) ? [] : checkIdentifier(label, name, database.quoteIdentifiers)
  return [
    ...check('Tabela', table.trim()),
    ...columns.flatMap((name) => splitList(name).flatMap((item) => check('Coluna', item))),
  ]
}

/* ---------- Colunas ---------- */

interface BuiltColumn {
  /** Como a pessoa escreveu, para achar a coluna no GROUP BY e no ORDER BY. */
  written: string
  /** Sem o AS. */
  expression: string
  /** Vazio quando a coluna sai com o próprio nome. */
  alias: string
  sql: string
  isAggregate: boolean
  isAll: boolean
}

const ALIAS_PREFIX: Partial<Record<ColumnFunction, string>> = {
  sum: 'total_',
  avg: 'media_',
  min: 'menor_',
  max: 'maior_',
}

function readColumns(columns: SelectColumn[], writer: Writer): BuiltColumn[] {
  return columns.flatMap((column) => {
    const names = splitList(column.name)
    // Contar sem escolher a coluna é contar as linhas.
    if (!names.length) return column.fn === 'count' ? [buildColumn('*', column, writer)] : []
    const alias = names.length === 1 ? column.alias : ''
    return names.map((name) => buildColumn(name, { ...column, alias }, writer))
  })
}

function buildColumn(name: string, { fn, trim, alias }: SelectColumn, writer: Writer): BuiltColumn {
  const isAll = /(^|\.)\*$/.test(name)
  const base = writer.column(name)
  const expression = isAll && fn !== 'count' ? base : applyFunction(fn, trim && acceptsTrim(fn) ? writer.trim(base) : base)
  const isChanged = expression !== base
  const finalAlias = alias.trim() || (isChanged && isName(name) ? automaticAlias(fn, base) : isAll && isChanged ? 'quantidade' : '')
  const written = finalAlias && writer.alias(finalAlias)
  return {
    written: name,
    expression,
    alias: written,
    sql: written ? `${expression} AS ${written}` : expression,
    isAggregate: isAggregate(fn) || AGGREGATE_CALL.test(name),
    isAll: isAll && fn !== 'count',
  }
}

/** Função de agrupamento digitada no lugar do nome, como SUM(a * b). */
const AGGREGATE_CALL = /\b(count|sum|avg|min|max|string_agg|array_agg|group_concat|listagg)\s*\((?![^]*\bover\b)/i

function applyFunction(fn: ColumnFunction, sql: string): string {
  if (fn === 'none') return sql
  if (fn === 'countDistinct') return `COUNT(DISTINCT ${sql})`
  return `${fn.toUpperCase()}(${sql})`
}

/** "p.c_descri" com TRIM continua se chamando c_descri; a soma de n_valor vira total_valor. */
function automaticAlias(fn: ColumnFunction, name: string): string {
  const last = name.slice(name.lastIndexOf('.') + 1)
  if (fn === 'none' || fn === 'upper') return last
  const bare = last.replace(/^[["`]|[\]"`]$/g, '').replace(/^[a-z]_/i, '')
  return fn === 'count' || fn === 'countDistinct' ? `quantidade_${bare}` : `${ALIAS_PREFIX[fn]}${bare}`
}

const isSame = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/* ---------- WHERE ---------- */

export function buildWhere(options: SelectOptions, writer: Writer, settings: Settings): Built & { count: number } {
  const { conditions, binding, ignoreCase } = options
  const used = conditions.filter((condition) => !isBlankCondition(condition))
  const built = used.map((condition) => ({
    joiner: condition.joiner,
    ...buildCondition(condition, { ignoreCase, writer, settings, position: conditions.indexOf(condition) + 1 }),
  }))
  const complete = built.filter(({ sql }) => sql)
  const issues = built.flatMap((condition) => condition.issues)

  const loose = binding === 'and' ? 'or' : 'and'
  const isMixed = hasMixedJoiners(used)
  if (isMixed) {
    issues.push({
      level: 'info',
      message:
        binding === 'and'
          ? 'Há E e OU juntos: as condições ligadas por E são avaliadas primeiro. Confira os parênteses.'
          : 'Há E e OU juntos: as condições ligadas por OU são avaliadas primeiro. Confira os parênteses.',
    })
  }

  // Os parênteses deixam à vista o que cada banco faria em silêncio.
  const groups: string[][] = []
  complete.forEach(({ joiner, sql }, index) => {
    if (!index || joiner === loose) groups.push([sql])
    else groups.at(-1)!.push(sql)
  })
  const inner = ` ${binding.toUpperCase()} `
  const sql = groups
    .map((group) => (group.length > 1 && groups.length > 1 ? `(${group.join(inner)})` : group.join(inner)))
    .join(` ${loose.toUpperCase()} `)
  return { sql, issues, count: complete.length }
}

/* ---------- GROUP BY e HAVING ---------- */

function buildGrouping(options: SelectOptions, columns: BuiltColumn[], writer: Writer) {
  const issues: Issue[] = []
  const plain = columns.filter((column) => !column.isAggregate)
  const chosen = splitList(options.groupBy)
  const hasAggregate = columns.some((column) => column.isAggregate)
  const isGrouped = chosen.length > 0 || hasAggregate || options.having.trim() !== ''

  // A coluna é agrupada como aparece: só assim TRIM junta 'A' e 'A '.
  const terms = chosen.length
    ? chosen.map((name) => findColumn(plain, name)?.expression ?? writer.column(name))
    : isGrouped
      ? [...new Set(plain.filter(({ isAll }) => !isAll).map(({ expression }) => expression))]
      : []

  if (isGrouped && (!columns.length || plain.some(({ isAll }) => isAll))) {
    issues.push({ level: 'error', message: 'Para agrupar, escolha as colunas. O * traz todas e não pode ser agrupado.' })
  } else if (chosen.length) {
    const missing = plain.filter(({ expression }) => !terms.includes(expression)).map(({ written }) => written)
    if (missing.length) {
      issues.push({
        level: 'error',
        message: `${missing.join(', ')}: inclua em Agrupar por ou escolha uma função, como Maior valor. Sem isso, o banco recusa o comando.`,
      })
    }
  } else if (terms.length && isGrouped) {
    issues.push({ level: 'info', message: `GROUP BY preenchido sozinho com as colunas sem soma nem contagem: ${terms.join(', ')}.` })
  }
  return { terms, having: replaceAliases(options.having.trim(), columns), issues }
}

/** O HAVING não enxerga os apelidos em todos os bancos: "quantidade > 1" vira "COUNT(*) > 1". */
function replaceAliases(having: string, columns: BuiltColumn[]): string {
  return having.replace(/'(?:[^']|'')*'|[\p{L}_][\p{L}\d_]*/gu, (word, start: number) => {
    const isPartOfName = having[start - 1] === '.' || having[start + word.length] === '('
    if (word.startsWith("'") || isPartOfName) return word
    return columns.find((column) => column.isAggregate && isSame(column.alias, word))?.expression ?? word
  })
}

const findColumn = (columns: BuiltColumn[], name: string) =>
  columns.find(({ alias, written }) => isSame(written, name) || isSame(alias, name))

/* ---------- ORDER BY ---------- */

interface OrderTerm {
  sql: string
}

function buildOrder(options: SelectOptions, columns: BuiltColumn[], groups: string[], writer: Writer) {
  const issues: Issue[] = []
  const isAllSelected = !columns.length || columns.some(({ isAll }) => isAll)
  const isGrouped = groups.length > 0 || columns.some((column) => column.isAggregate)
  const terms = options.order.flatMap(({ column, descending }) =>
    splitList(column).map((name): OrderTerm => {
      const selected =
        columns.find(({ alias }) => isSame(alias, name)) ??
        columns.find((item) => !item.isAggregate && isSame(item.written, name)) ??
        columns.find(({ written }) => isSame(written, name))
      const sql = selected ? selected.alias || selected.expression : writer.column(name)
      const isNumber = /^\d+$/.test(name)
      if (!selected && !isNumber && isName(name)) {
        if (isGrouped && !groups.includes(sql)) {
          issues.push({ level: 'error', message: `Ordenar por ${name}: com agrupamento, use uma coluna do resultado.` })
        } else if (options.distinct && !isAllSelected) {
          issues.push({ level: 'error', message: `Ordenar por ${name}: com Sem repetidos, a coluna precisa estar no resultado.` })
        }
      }
      return { sql: descending ? `${sql} DESC` : sql }
    }),
  )
  return { terms, issues }
}

/* ---------- Limite ---------- */

interface Limit {
  /** Vai logo depois do SELECT. */
  top?: string
  /** Vai no fim do comando. */
  tail?: string
  issues: Issue[]
}

/** O MySQL não pula linhas sem um limite; este é o maior que ele aceita. */
const MYSQL_NO_LIMIT = '18446744073709551615'

function buildLimit({ limit, offset }: SelectOptions, { database }: Settings, isOrdered: boolean): Limit {
  if (!limit && !offset) return { issues: [] }
  const issues: Issue[] = []
  const { dialect } = database
  if (!isOrdered && !(dialect === 'sqlserver' && offset)) {
    issues.push({ level: 'info', message: 'Sem Ordenar por, o banco escolhe quais linhas voltam, e elas podem mudar a cada execução.' })
  }
  if (dialect === 'postgres' || dialect === 'mysql') {
    const rows = limit || (dialect === 'mysql' ? MYSQL_NO_LIMIT : '')
    return { tail: [rows && `LIMIT ${rows}`, offset && `OFFSET ${offset}`].filter(Boolean).join(' '), issues }
  }
  if (dialect === 'sqlserver' && !offset) return { top: `TOP (${limit}) `, issues }
  if (dialect === 'sqlserver' && !isOrdered) {
    issues.push({ level: 'error', message: `O ${DIALECTS.sqlserver.label} só pula linhas com uma coluna em Ordenar por.` })
  }
  if (dialect === 'oracle') {
    issues.push({ level: 'info', message: 'O limite com FETCH funciona a partir do Oracle 12c.' })
  }
  return {
    tail: [offset && `OFFSET ${offset} ROWS`, limit && `FETCH ${offset ? 'NEXT' : 'FIRST'} ${limit} ROWS ONLY`]
      .filter(Boolean)
      .join(' '),
    issues,
  }
}
