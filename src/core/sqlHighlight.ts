import type { StreamParser, StringStream } from '@codemirror/language'

/** Classificação do SQL para colorir. As cores ficam em styles/tokens.css. */

export type SqlTokenKind =
  | 'select'
  | 'insert'
  | 'update'
  | 'delete'
  | 'keyword'
  | 'type'
  | 'function'
  | 'table'
  | 'column'
  | 'string'
  | 'number'
  | 'comment'
  | 'variable'

const words = (text: string) => new Set(text.split(/\s+/).filter(Boolean))

const COMMANDS = words('select insert update delete')

const KEYWORDS = words(`
  distinct top from where and or not in exists is null like ilike between as with recursive union all except intersect
  minus left right full inner outer cross natural join apply on using group order by having limit offset fetch next
  first only asc desc nulls over partition rows range unbounded preceding following into values set merge matched
  output returning create alter drop truncate table view procedure proc function trigger index unique primary foreign
  references constraint default check add column case when then else end begin tran transaction start commit rollback
  save declare if while go exec execute return print nolock any some pivot unpivot for collate escape grant revoke to
  true false current_date current_timestamp replace temporary temp interval
`)

/** Também são nomes comuns de colunas: "select first, next". */
const MAYBE_NAMES = words('first next only rows range output start save to add column temp replace index view')

const TYPES = words(`
  int integer bigint smallint tinyint bit decimal numeric number money smallmoney float real double char varchar varchar2
  nchar nvarchar nvarchar2 text ntext clob blob binary varbinary date datetime datetime2 smalldatetime time timestamp
  timestamptz datetimeoffset boolean bool json jsonb xml uuid uniqueidentifier serial bytea
`)

/** Depois destas palavras vem o nome de uma tabela. */
const BEFORE_TABLE = words('from join update into table delete using apply merge')

type Previous = 'start' | 'command' | 'name' | 'as' | 'dot' | 'close' | 'other'

interface State {
  /** Comentário ou texto que continua na linha seguinte. */
  open: 'comment' | 'string' | null
  expectsTable: boolean
  previous: Previous
}

export const sqlParser: StreamParser<State> = {
  name: 'sql',
  startState: () => ({ open: null, expectsTable: false, previous: 'start' }),
  languageData: { commentTokens: { line: '--', block: { open: '/*', close: '*/' } } },
  token(stream, state): SqlTokenKind | null {
    if (state.open === 'comment') return readComment(stream, state)
    if (state.open === 'string') return readString(stream, state)
    if (stream.eatSpace()) return null

    if (stream.match('--')) {
      stream.skipToEnd()
      return 'comment'
    }
    if (stream.match('/*')) return readComment(stream, state)
    if (stream.match(/^[NEBX]?'/i)) return readString(stream, state)
    if (stream.match(/^(?:@@?|#\{|\$\{|:(?=[\p{L}_]))[\p{L}\d_$#]*\}?/u)) {
      state.previous = 'name'
      return 'variable'
    }
    if (stream.match(/^(?:\[[^\]]*\]|"[^"]*"|`[^`]*`)/)) return readName(stream, state)
    if (stream.match(/^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i)) {
      state.previous = 'other'
      return 'number'
    }
    if (stream.match(/^#{0,2}[\p{L}_][\p{L}\d_$#]*/u)) return readWord(stream, state)
    readSymbol(stream, state)
    return null
  },
}

function readComment(stream: StringStream, state: State): SqlTokenKind {
  if (stream.skipTo('*/')) {
    stream.match('*/')
    state.open = null
  } else {
    stream.skipToEnd()
    state.open = 'comment'
  }
  return 'comment'
}

function readString(stream: StringStream, state: State): SqlTokenKind {
  stream.match(/^(?:[^']|'')*/)
  state.open = stream.eat("'") ? null : 'string'
  state.previous = 'other'
  return 'string'
}

function readSymbol(stream: StringStream, state: State): void {
  const char = stream.next()
  if (char === '.') state.previous = 'dot'
  else if (char === ',') state.previous = 'command' // vem outro item da mesma lista
  else {
    state.previous = char === ')' ? 'close' : 'other'
    if (char === '(' || char === ')' || char === ';') state.expectsTable = false
  }
}

function readWord(stream: StringStream, state: State): SqlTokenKind {
  const word = stream.current().toLowerCase()
  const { previous } = state
  const rest = stream.string.slice(stream.pos)
  const isCall = /^\s*\(/.test(rest)

  if (previous !== 'dot') {
    if (COMMANDS.has(word) || KEYWORDS.has(word)) {
      const isName = MAYBE_NAMES.has(word) && previous === 'command' && !/^\s+[\p{L}_\d]/u.test(rest)
      const isFunction = isCall && (word === 'left' || word === 'right' || word === 'replace')
      if (!isName && !isFunction) {
        state.expectsTable = BEFORE_TABLE.has(word) || (state.expectsTable && word === 'as')
        state.previous = word === 'as' ? 'as' : 'command'
        return COMMANDS.has(word) ? (word as SqlTokenKind) : 'keyword'
      }
    }
    if (TYPES.has(word) && (isCall || previous === 'name' || previous === 'as' || previous === 'other')) {
      state.previous = 'other'
      return 'type'
    }
  }
  if (isCall && !state.expectsTable && previous !== 'close') {
    state.previous = 'other'
    return 'function'
  }
  return readName(stream, state)
}

/** Tabela, apelido de tabela ou coluna, conforme o que veio antes e o ponto que vem depois. */
function readName(stream: StringStream, state: State): SqlTokenKind {
  const isTable = stream.peek() === '.' || state.expectsTable || state.previous === 'close'
  state.previous = 'name'
  return isTable ? 'table' : 'column'
}

/** Fórmula do Excel: textos, células e funções. */
export const formulaParser: StreamParser<{ isOpen: boolean }> = {
  name: 'fórmula',
  startState: () => ({ isOpen: false }),
  token(stream, state): SqlTokenKind | null {
    if (state.isOpen || stream.eat('"')) {
      stream.match(/^(?:[^"]|"")*/)
      state.isOpen = !stream.eat('"')
      return 'string'
    }
    if (stream.eatSpace()) return null
    if (stream.match(/^\$?[A-Za-z]{1,3}\$?\d+(?![\p{L}\d_(.])/u)) return 'table'
    if (stream.match(/^[\p{L}_][\p{L}\d_.]*/u)) return stream.peek() === '(' ? 'function' : 'column'
    if (stream.match(/^\d+(?:[.,]\d+)?/)) return 'number'
    stream.next()
    return null
  },
}

/** Dados colados: números em uma cor, textos em outra. */
export const dataParser: StreamParser<null> = {
  name: 'dados',
  startState: () => null,
  token(stream): SqlTokenKind | null {
    if (stream.eatWhile(/[\s,;]/)) return null
    stream.eatWhile(/[^\s,;]/)
    return /^['"]?\d[\d.,/-]*['"]?$/.test(stream.current()) ? 'number' : 'string'
  },
}
