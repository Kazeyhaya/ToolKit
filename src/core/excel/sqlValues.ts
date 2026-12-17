/** Acha, em um comando SQL, os valores que podem vir das colunas de uma planilha. */

export type SqlToken =
  | { type: 'space' | 'comment' | 'other'; text: string }
  /** `text` é o conteúdo; as aspas ficam nos trechos vizinhos. */
  | { type: 'value'; text: string; value: SqlValue }

export interface SqlValue {
  /** Continua o mesmo enquanto o campo existir no SQL, mesmo que o valor mude. */
  id: string
  /** Campo que recebe o valor, ex.: "c_codigo". Vazio quando não dá para saber. */
  field: string
  /** Tabela do comando, quando há uma só. Vazia quando não dá para saber. */
  table: string
  /** Como está no SQL, com aspas. */
  raw: string
  /** Conteúdo, sem as aspas e com apóstrofos simples. */
  content: string
  isQuoted: boolean
  /** Compara ou grava um campo: candidato a vir da planilha. */
  isCandidate: boolean
  /** Célula ou intervalo escrito no SQL, como {E}, {E4} ou {A1:A100}. */
  cell?: { column: string; row?: number }
  /** Onde um intervalo da planilha pode entrar. Sem ela, só cabe um valor. */
  list?: SqlList
}

/** Trecho que um intervalo substitui: os itens de um IN, ou "= 'x'" no WHERE. */
export interface SqlList {
  /** Do primeiro trecho trocado até antes do último. */
  start: number
  end: number
  /** Comparação trocada por IN. Vazia quando o IN já está no SQL. */
  operator: '' | '=' | '<>'
}

export interface SqlReading {
  tokens: SqlToken[]
  values: SqlValue[]
  /** Posição do apóstrofo que não foi fechado. */
  openQuote?: number
}

type Kind = 'space' | 'comment' | 'string' | 'name' | 'cell' | 'number' | 'symbol'

/** Pedaço do SQL. Juntos, os textos dos pedaços formam o SQL original. */
export interface SqlPiece {
  kind: Kind
  text: string
}

const SCANNERS: [kind: Kind, pattern: RegExp][] = [
  ['space', /\s+/y],
  ['comment', /--[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],
  ['string', /'(?:[^']|'')*'/y],
  ['name', /\[[^\]]*\]|"[^"]*"|`[^`]*`|[@#:$]*[\p{L}_][\p{L}\d_$#@]*/uy],
  ['cell', /\{\$?[A-Za-z]{1,3}\$?\d*(?::\$?[A-Za-z]{1,3}\$?\d+)?\}/y],
  ['number', /\d+(?:\.\d+)?/y],
  ['symbol', /<>|!=|<=|>=|[\s\S]/y],
]

const STRING_PREFIX = /^(?:n|date\s*)'/i
const CELL = /\{\$?([A-Za-z]{1,3})\$?(\d*)(:\$?[A-Za-z]{1,3}\$?\d+)?\}/
const CELL_PARTS = /(\{\$?[A-Za-z]{1,3}\$?\d*(?::\$?[A-Za-z]{1,3}\$?\d+)?\})/
const COMPARISON = new Set(['=', '<>', '!=', '<', '>', '<=', '>='])
/** Palavras que nunca são o nome de um campo. */
const NOT_A_FIELD =
  /^(where|and|or|not|set|on|when|then|else|case|select|having|by|in|like|between|is|null|values|from)$/i

const readCell = (text: string): SqlValue['cell'] => {
  const [, column, row, isRange] = CELL.exec(text)!
  if (isRange) return { column: text.slice(1, -1).toUpperCase() }
  return { column: column.toUpperCase(), row: row ? Number(row) : undefined }
}

/** Aparece no lugar do valor quando o SQL traz IN (). */
export const EMPTY_LIST = '()'

const withoutDelimiters = (name: string) => name.replace(/^[["`]|[\]"`]$/g, '')

interface Frame {
  kind: 'values' | 'in' | 'columns' | 'other'
  field: string
  /** Posição do item atual, para achar o campo no INSERT. */
  index: number
  /** Tabelas do comando de fora, retomadas quando o parêntese fecha. */
  outerTables: string[]
  outerIsFilter: boolean
  /** Itens do IN. */
  list: SqlList
}

export function readSqlValues(sql: string): SqlReading {
  const reader = new Reader()
  let position = 0
  while (position < sql.length) {
    const [kind, text] = scan(sql, position)
    if (kind === 'symbol' && text === "'") return { ...reader.result, openQuote: position }
    position += text.length
    // N'texto' e DATE '2026-12-31': a palavra é só o prefixo do valor.
    const isPrefix = kind === 'name' && STRING_PREFIX.test(text + sql.slice(position, position + 10))
    if (isPrefix) reader.result.tokens.push({ type: 'other', text })
    else reader.read(kind, text, sql.charAt(position))
  }
  return reader.result
}

export function splitSql(sql: string): SqlPiece[] {
  const pieces: SqlPiece[] = []
  let position = 0
  while (position < sql.length) {
    const [kind, text] = scan(sql, position)
    pieces.push({ kind, text })
    position += text.length
  }
  return pieces
}

function scan(sql: string, position: number): [Kind, string] {
  for (const [kind, pattern] of SCANNERS) {
    pattern.lastIndex = position
    const found = pattern.exec(sql)
    if (found) return [kind, found[0]]
  }
  return ['symbol', sql[position]]
}

/** Guarda o que já passou, para saber a que campo cada valor pertence. */
class Reader {
  result: { tokens: SqlToken[]; values: SqlValue[] } = { tokens: [], values: [] }

  private counts = new Map<string, number>()
  private frames: Frame[] = []
  private field = ''
  private previous = ''
  private previousKind: Kind | '' = ''
  private isComparing = false
  private betweenField = ''
  private minus = ''
  private insert: { stage: 'none' | 'into' | 'table'; columns: string[] } = { stage: 'none', columns: [] }
  private isInValues = false
  /** Está em um WHERE ou ON, onde "=" compara. No SET, ele grava. */
  private isFilter = true
  /** Comparação que espera um valor. */
  private comparison?: Pick<SqlList, 'start' | 'operator'>
  private tables: string[] = []
  /** O último nome lido foi o de uma tabela: um ponto depois dele indica o esquema. */
  private isSchema = false

  read(kind: Kind, text: string, next: string) {
    if (kind === 'space' || kind === 'comment') {
      this.addText(kind, text)
      return
    }
    // O sinal faz parte do número: "= -5".
    if (text === '-' && this.isComparing && /\d/.test(next)) {
      this.minus = '-'
      return
    }

    if (kind === 'string') this.readString(text)
    else if (kind === 'cell') this.addValue({ raw: text, content: '', isQuoted: false, cell: readCell(text) }, text)
    else if (kind === 'number') {
      const number = this.minus + text
      this.addValue({ raw: number, content: number, isQuoted: false }, number)
    } else {
      // IN (): a lista vazia também pode receber a planilha.
      if (text === ')' && this.previous === '(' && this.frames.at(-1)?.kind === 'in') {
        this.addValue({ raw: EMPTY_LIST, content: '', isQuoted: false }, '')
      }
      this.addText('other', text)
      if (kind === 'name') this.readName(text)
      else this.readSymbol(text)
      this.previous = text.toLowerCase()
      this.previousKind = kind
      return
    }
    this.minus = ''
    this.isComparing = false
    this.previous = 'value'
    this.previousKind = kind
  }

  private addText(type: 'space' | 'comment' | 'other', text: string) {
    if (text) this.result.tokens.push({ type, text })
  }

  /** @param isWhole O valor é o texto inteiro, e não uma parte, como em '%{E}%'. */
  private addValue(found: Pick<SqlValue, 'raw' | 'content' | 'isQuoted' | 'cell'>, text: string, isWhole = true) {
    const frame = this.frames.at(-1)
    const field =
      frame?.kind === 'values'
        ? (this.insert.columns[frame.index] ?? '')
        : frame?.kind === 'in'
          ? frame.field
          : this.field
    const count = (this.counts.get(field) ?? 0) + 1
    this.counts.set(field, count)
    const value: SqlValue = {
      id: `${field}#${count}`,
      field,
      table: this.tables.length === 1 ? this.tables[0] : '',
      ...found,
      isCandidate: found.cell !== undefined || frame?.kind === 'values' || this.isComparing,
    }
    this.result.values.push(value)
    this.result.tokens.push({ type: 'value', text, value })
    if (!isWhole) return
    if (frame?.kind === 'in') value.list = frame.list
    else if (this.isComparing && this.comparison) {
      // O apóstrofo que fecha o texto ainda vai entrar.
      value.list = { ...this.comparison, end: this.result.tokens.length + (found.isQuoted ? 1 : 0) }
    }
  }

  private readString(text: string) {
    const inner = text.slice(1, -1)
    this.addText('other', "'")
    if (CELL.test(inner)) {
      // '%{E}%': só a parte entre chaves vem da planilha.
      for (const part of inner.split(CELL_PARTS)) {
        if (CELL.test(part)) {
          this.addValue({ raw: part, content: '', isQuoted: true, cell: readCell(part) }, part, part === inner)
        } else this.addText('other', part)
      }
    } else {
      this.addValue({ raw: text, content: inner.replaceAll("''", "'"), isQuoted: true }, inner)
    }
    this.addText('other', "'")
  }

  private readName(text: string) {
    const word = text.toLowerCase()
    const { insert } = this
    const frame = this.frames.at(-1)
    this.readTable(word, text)
    this.comparison = undefined
    if (/^(where|on|having)$/.test(word)) this.isFilter = true
    else if (/^(select|insert|update|delete|set|values|from)$/.test(word)) this.isFilter = false
    // IN (SELECT ...): os valores são da subconsulta, e não uma lista.
    if (word === 'select' && frame?.kind === 'in') frame.kind = 'other'

    this.isComparing = word === 'like' || word === 'between' || (word === 'and' && this.betweenField !== '')
    if (word === 'between') this.betweenField = this.field
    else if (word === 'and' && this.betweenField) {
      this.field = this.betweenField
      this.betweenField = ''
    } else if (!NOT_A_FIELD.test(word)) this.field = withoutDelimiters(text)

    if (frame?.kind === 'columns') insert.columns.push(withoutDelimiters(text))
    if (word === 'insert') this.insert = { stage: 'into', columns: [] }
    else if (insert.stage === 'into' && word !== 'into') insert.stage = 'table'

    if (word === 'values') {
      this.isInValues = true
      insert.stage = 'none'
    } else if (word === 'select' || word === 'where' || word === 'set') this.isInValues = false
  }

  private readTable(word: string, text: string) {
    if (/^(update|from|into|join)$/.test(this.previous) && !NOT_A_FIELD.test(word)) {
      // Em "UPDATE p ... FROM a_produt p", a tabela é a do FROM.
      if (this.previous === 'from') this.tables = []
      this.tables.push(withoutDelimiters(text))
    } else if (this.previous === '.' && this.isSchema) {
      this.tables.splice(-1, 1, withoutDelimiters(text)) // dbo.a_produt
    }
    this.isSchema = this.tables.length > 0 && /^(update|from|into|join|\.)$/.test(this.previous)
  }

  private readSymbol(text: string) {
    this.isComparing = COMPARISON.has(text) && this.previousKind === 'name'
    const frame = this.frames.at(-1)
    const { tokens, values } = this.result
    const isEquality = text === '=' || text === '<>' || text === '!='
    this.comparison =
      this.isComparing && isEquality && this.isFilter
        ? { start: tokens.length - 1, operator: text === '=' ? '=' : '<>' }
        : undefined
    // = 5 + 1 e = '2026-01-01'::date: o valor é só parte da expressão, e não cabe em um IN.
    const last = values.at(-1)
    if (this.previous === 'value' && /[-+*/|%:]/.test(text) && last?.list?.operator) last.list = undefined
    if (text !== '.') this.isSchema = false
    if (text === '(') {
      this.frames.push({
        kind: this.frameKind(),
        field: this.field,
        index: 0,
        outerTables: [...this.tables],
        outerIsFilter: this.isFilter,
        list: { start: tokens.length, end: Infinity, operator: '' },
      })
    } else if (text === ')') {
      const closed = this.frames.pop()
      if (closed) {
        this.tables = closed.outerTables
        this.isFilter = closed.outerIsFilter
        closed.list.end = tokens.length - 1
      }
      if (closed?.kind === 'columns') this.insert.stage = 'none'
    } else if (text === ',' && frame) frame.index++
    else if (text === ';') {
      this.frames = []
      this.tables = []
      this.isInValues = false
      this.isFilter = true
      this.insert.stage = 'none'
    }
  }

  private frameKind(): Frame['kind'] {
    if (this.previous === 'in') return 'in'
    const isRow = this.isInValues && !this.frames.length && (this.previous === 'values' || this.previous === ',')
    if (isRow) return 'values'
    return this.insert.stage === 'table' ? 'columns' : 'other'
  }
}
