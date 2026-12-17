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
  /** Célula escrita no SQL, como {E} ou {E4}. */
  cell?: { column: string; row?: number }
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
  ['cell', /\{\$?[A-Za-z]{1,3}\$?\d*\}/y],
  ['number', /\d+(?:\.\d+)?/y],
  ['symbol', /<>|!=|<=|>=|[\s\S]/y],
]

const STRING_PREFIX = /^(?:n|date\s*)'/i
const CELL = /\{\$?([A-Za-z]{1,3})\$?(\d*)\}/
const CELL_PARTS = /(\{\$?[A-Za-z]{1,3}\$?\d*\})/
const COMPARISON = new Set(['=', '<>', '!=', '<', '>', '<=', '>='])
/** Palavras que nunca são o nome de um campo. */
const NOT_A_FIELD =
  /^(where|and|or|not|set|on|when|then|else|case|select|having|by|in|like|between|is|null|values|from)$/i

const readCell = (text: string): SqlValue['cell'] => {
  const [, column, row] = CELL.exec(text)!
  return { column: column.toUpperCase(), row: row ? Number(row) : undefined }
}

const withoutDelimiters = (name: string) => name.replace(/^[["`]|[\]"`]$/g, '')

interface Frame {
  kind: 'values' | 'in' | 'columns' | 'other'
  field: string
  /** Posição do item atual, para achar o campo no INSERT. */
  index: number
  /** Tabelas do comando de fora, retomadas quando o parêntese fecha. */
  outerTables: string[]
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
    else if (kind === 'cell') this.addValue(text, '', false, readCell(text))
    else if (kind === 'number') this.addValue(this.minus + text, this.minus + text, false)
    else {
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

  private addValue(raw: string, content: string, isQuoted: boolean, cell?: SqlValue['cell']) {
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
      raw,
      content,
      isQuoted,
      isCandidate: cell !== undefined || frame?.kind === 'values' || this.isComparing,
      cell,
    }
    this.result.values.push(value)
    this.result.tokens.push({ type: 'value', text: cell || !isQuoted ? raw : raw.slice(1, -1), value })
  }

  private readString(text: string) {
    const inner = text.slice(1, -1)
    this.addText('other', "'")
    if (CELL.test(inner)) {
      // '%{E}%': só a parte entre chaves vem da planilha.
      for (const part of inner.split(CELL_PARTS)) {
        if (CELL.test(part)) this.addValue(part, '', true, readCell(part))
        else this.addText('other', part)
      }
    } else {
      this.addValue(text, inner.replaceAll("''", "'"), true)
    }
    this.addText('other', "'")
  }

  private readName(text: string) {
    const word = text.toLowerCase()
    const { insert } = this
    this.readTable(word, text)

    this.isComparing = word === 'like' || word === 'between' || (word === 'and' && this.betweenField !== '')
    if (word === 'between') this.betweenField = this.field
    else if (word === 'and' && this.betweenField) {
      this.field = this.betweenField
      this.betweenField = ''
    } else if (!NOT_A_FIELD.test(word)) this.field = withoutDelimiters(text)

    if (this.frames.at(-1)?.kind === 'columns') insert.columns.push(withoutDelimiters(text))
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
    if (text !== '.') this.isSchema = false
    if (text === '(') {
      this.frames.push({ kind: this.frameKind(), field: this.field, index: 0, outerTables: [...this.tables] })
    } else if (text === ')') {
      const closed = this.frames.pop()
      if (closed) this.tables = closed.outerTables
      if (closed?.kind === 'columns') this.insert.stage = 'none'
    } else if (text === ',' && frame) frame.index++
    else if (text === ';') {
      this.frames = []
      this.tables = []
      this.isInValues = false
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
