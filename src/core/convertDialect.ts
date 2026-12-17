import { DIALECTS, type DialectId } from './dialects'
import { readSqlValues, splitSql, type SqlPiece } from './excel/sqlValues'
import type { Issue } from './types'

/*
 * Adapta um comando SQL ao banco escolhido.
 *
 * Só troca o que tem equivalente de mesmo resultado. O que muda de sentido de um
 * banco para outro fica como está e vira aviso, para a pessoa decidir.
 */

type Target = Exclude<DialectId, 'generic'>

export interface Conversion {
  sql: string
  issues: Issue[]
}

/** Hora atual do servidor em cada banco. */
const NOW: Record<Target, string> = {
  sqlserver: 'GETDATE()',
  postgres: 'CURRENT_TIMESTAMP',
  mysql: 'CURRENT_TIMESTAMP',
  oracle: 'SYSDATE',
}
const NOW_FUNCTIONS: Record<string, Target[]> = {
  getdate: ['sqlserver'],
  now: ['postgres', 'mysql'],
  sysdate: ['oracle', 'mysql'],
}

/** Trocam NULL por outro valor. COALESCE faz o mesmo em todos os bancos. */
const NULL_FUNCTIONS: Record<string, Target> = { isnull: 'sqlserver', ifnull: 'mysql', nvl: 'oracle' }

/** Funções sem troca segura e os bancos que as aceitam. Para avisar sobre outra, acrescente aqui. */
const FUNCTIONS: Record<string, Target[]> = {
  add_months: ['oracle'],
  charindex: ['sqlserver'],
  date_add: ['mysql'],
  date_format: ['mysql'],
  date_sub: ['mysql'],
  date_trunc: ['postgres'],
  dateadd: ['sqlserver'],
  decode: ['oracle'],
  group_concat: ['mysql'],
  iif: ['sqlserver'],
  len: ['sqlserver'],
  length: ['postgres', 'mysql', 'oracle'],
  newid: ['sqlserver'],
  nvl2: ['oracle'],
  str_to_date: ['mysql'],
  string_agg: ['sqlserver', 'postgres'],
  stuff: ['sqlserver'],
  to_char: ['postgres', 'oracle'],
  to_date: ['postgres', 'oracle'],
  to_number: ['postgres', 'oracle'],
  try_cast: ['sqlserver'],
  try_convert: ['sqlserver'],
}
/** Primeiro argumento do CONVERT no SQL Server. No MySQL, o tipo vem depois. */
const SQL_SERVER_TYPE = /^(?:n?(?:var)?char|(?:big|small|tiny)?int|bit|(?:small)?datetime2?|date|time|decimal|numeric|float|real|money|varbinary)$/
const WORDS: Record<string, Target[]> = {
  apply: ['sqlserver', 'oracle'],
  ilike: ['postgres'],
  nolock: ['sqlserver'],
  returning: ['postgres', 'oracle'],
  rownum: ['oracle'],
}

/** Nomes que precisam de delimitador por serem comandos do banco. */
const RESERVED = new Set(
  ('access add all alter analyse analyze and any array as asc audit authorization between both by case cast check ' +
    'cluster collate column comment compress connect constraint create cross current current_date current_time ' +
    'current_timestamp current_user date decimal default deferrable delete desc distinct do drop else end except ' +
    'exclusive exists false fetch file float for foreign freeze from full grant group having identified ilike immediate ' +
    'in increment index initial initially inner insert integer intersect into is isnull join lateral leading left level ' +
    'like limit lock long maxextents minus mode modify natural noaudit nocompress not notnull nowait null number of ' +
    'offline offset on online only option or order outer overlaps pctfree placing primary prior public raw references ' +
    'rename resource returning revoke right row rowid rownum rows select session session_user set share similar size ' +
    'smallint some start successful symmetric synonym sysdate table tablesample then to trailing trigger true uid ' +
    'union unique update user using validate values varchar varchar2 variadic verbose view when whenever where window with').split(' '),
)

/** Palavras que começam um comando. */
const STATEMENT = /^(select|insert|update|delete|merge|replace|with|call|create|alter|drop|truncate|begin)$/

const ISO_DATE = /^(\d{4})(-?)(\d\d)\2(\d\d)$/
/** d_venda, dt_venda, dtVenda, data_venda, venda_data. */
const DATE_FIELD = /^(?:[dD]|[dD][tT]|[dD]ata|DATA|[dD]ate|DATE)(?:_|$)|^(?:dt|Dt|data|Data|date|Date)[A-Z]|_(?:dt|data|date)$/

/** @param endStatement Termina o comando com ";" quando o banco exige, para colar vários em seguida. */
export function convertDialect(sql: string, dialect: DialectId, endStatement = false): Conversion {
  const pieces = splitSql(sql)
  // Com um apóstrofo aberto não dá para saber o que é texto e o que é comando.
  const isBroken = pieces.some(({ kind, text }) => kind === 'symbol' && text === "'")
  if (dialect === 'generic' || isBroken) return { sql, issues: [] }

  const converter = new Converter(pieces, dialect)
  const { label, requiresSemicolon } = DIALECTS[dialect]
  const converted = converter.convert(endStatement && requiresSemicolon)
  const changes = [...converter.changes]
  const pending = [...converter.pending]
  const issues: Issue[] = []
  if (pending.length) {
    issues.push({
      level: 'warning',
      message: `Confira antes de usar em ${label}, porque não dá para trocar com segurança: ${pending.join('; ')}.`,
    })
  }
  if (changes.length) {
    issues.push({ level: 'info', message: `Adaptei o comando para ${label}: ${changes.join('; ')}.` })
  }
  if (!issues.length) issues.push({ level: 'info', message: `Não achei nada para adaptar ao ${label} neste comando.` })
  return { sql: converted, issues }
}

/** Trecho do SQL que não é espaço nem comentário. */
interface Part extends SqlPiece {
  /** Em minúsculas, para comparar. */
  word: string
  /** Quantos parênteses estão abertos em volta. */
  depth: number
}

class Converter {
  changes = new Set<string>()
  pending = new Set<string>()
  private pieces: SqlPiece[]
  private parts: Part[]
  private target: Target

  constructor(pieces: SqlPiece[], target: Target) {
    this.target = target
    let depth = 0
    this.parts = []
    this.pieces = pieces.map((piece) => {
      if (piece.kind === 'space' || piece.kind === 'comment') return piece
      if (piece.text === ')') depth--
      const part = { ...piece, word: piece.text.toLowerCase(), depth }
      if (piece.text === '(') depth++
      this.parts.push(part)
      return part
    })
  }

  convert(endStatement: boolean): string {
    this.parts.forEach((part, i) => {
      if (part.kind === 'name') {
        this.convertName(part, i)
        this.convertNow(part, i)
        this.convertNullFunction(part, i)
        this.checkWord(part, i)
      } else this.checkOperator(part, i)
    })
    this.convertTop()
    this.convertLimit()
    this.checkUpdateFrom()
    // Um trecho, como "c_codigo IN (...)", vai para o meio de outro comando: não termina com ";".
    const isStatement = STATEMENT.test(this.parts.find(({ word }) => word !== '(')?.word ?? '')
    if (endStatement && isStatement && this.word(this.parts.length - 1) !== ';') {
      this.parts.at(-1)!.text += ';'
      this.changes.add('ponto e vírgula no fim')
    }
    return this.convertDates(this.pieces.map(({ text }) => text).join(''))
  }

  /* ---------- Nomes ---------- */

  private convertName(part: Part, i: number) {
    const [open] = part.text
    if (open === '"' && this.target === 'mysql') {
      this.pending.add(`${part.text} entre aspas duplas, que o MySQL lê como texto`)
    }
    const name = part.text.slice(1, -1)
    const isForeign = (open === '[' && this.target !== 'sqlserver') || (open === '`' && this.target !== 'mysql')
    // lista[1] e lista[i] são posições de um array do PostgreSQL.
    const isIndex = open === '[' && (/^\d*$/.test(name) || (this.isGlued(i) && this.parts[i - 1]?.kind === 'name'))
    if (!isForeign || isIndex) return

    // No PostgreSQL e no Oracle, um nome delimitado passa a diferenciar maiúsculas.
    const isPlain = /^[A-Za-z_][A-Za-z\d_]*$/.test(name) && !RESERVED.has(name.toLowerCase())
    const canBeBare = isPlain && (this.target === 'postgres' || this.target === 'oracle')
    const [start, end] = DIALECTS[this.target].identifierQuotes
    part.text = canBeBare ? name : start + name.replaceAll(end, end + end) + end
    this.changes.add(open === '[' ? 'nomes entre colchetes' : 'nomes entre crases')
  }

  /* ---------- Funções ---------- */

  private convertNow(part: Part, i: number) {
    const natives = NOW_FUNCTIONS[part.word]
    if (!natives || natives.includes(this.target) || this.word(i - 1) === '.') return
    const hasCall = this.word(i + 1) === '(' && this.word(i + 2) === ')'
    if (!hasCall && part.word !== 'sysdate') return

    // GETDATE() + 1 soma um dia no SQL Server, mas não nos outros.
    if (/^[-+]$/.test(this.word(i - 1)) || /^[-+]$/.test(this.word(i + (hasCall ? 3 : 1)))) {
      this.pending.add(`a conta com ${part.text}`)
      return
    }
    const before = hasCall ? `${part.text}()` : part.text
    part.text = NOW[this.target]
    if (hasCall) this.erase(i + 1, i + 2)
    this.changes.add(`${before} virou ${NOW[this.target]}`)
  }

  private convertNullFunction(part: Part, i: number) {
    const native = NULL_FUNCTIONS[part.word]
    if (!native || native === this.target || this.word(i + 1) !== '(') return
    if (this.countArguments(i + 1) === 2) {
      this.changes.add(`${part.text} virou COALESCE`)
      part.text = 'COALESCE'
    } else if (this.target !== 'mysql') this.pending.add(part.text) // ISNULL(x), do MySQL
  }

  private countArguments(open: number): number {
    let count = 1
    for (let i = open + 1; i < this.parts.length; i++) {
      const { word, depth } = this.parts[i]
      if (word === ')' && depth === this.parts[open].depth) return count
      if (word === ',' && depth === this.parts[open].depth + 1) count++
    }
    return 0
  }

  /* ---------- O que só dá para avisar ---------- */

  private checkWord({ word, text }: Part, i: number) {
    const isCall = this.word(i + 1) === '('
    const lists = [isCall ? this.banksOf(word, i) : undefined, Object.hasOwn(WORDS, word) ? WORDS[word] : undefined]
    if (lists.some((banks) => banks && !banks.includes(this.target))) this.pending.add(text.toUpperCase())
    if (word.startsWith('::') && this.target !== 'postgres') this.pending.add(`a conversão ${text}`)
    if (/^[["`]?dbo[\]"`]?$/.test(word) && this.word(i + 1) === '.' && this.target !== 'sqlserver') {
      this.pending.add('o esquema dbo, do SQL Server')
    }
    if (word === 'top' && /^(update|delete)$/.test(this.word(i - 1)) && this.target !== 'sqlserver') {
      this.pending.add(`${this.word(i - 1).toUpperCase()} TOP`)
    }
  }

  private banksOf(word: string, i: number): Target[] | undefined {
    // Estas existem nos dois bancos, com argumentos diferentes.
    if (word === 'datediff') return [this.countArguments(i + 1) === 3 ? 'sqlserver' : 'mysql']
    if (word === 'convert') return [SQL_SERVER_TYPE.test(this.word(i + 2)) ? 'sqlserver' : 'mysql']
    return Object.hasOwn(FUNCTIONS, word) ? FUNCTIONS[word] : undefined
  }

  private checkOperator({ word }: Part, i: number) {
    if (word === '|' && this.word(i + 1) === '|' && this.isGlued(i + 1) && /^(sqlserver|mysql)$/.test(this.target)) {
      this.pending.add('textos unidos com ||')
    }
    const joinsText = word === '+' && [i - 1, i + 1].some((index) => this.parts[index]?.kind === 'string')
    if (joinsText && this.target !== 'sqlserver') this.pending.add('textos unidos com +')
  }

  /** UPDATE com FROM: só o SQL Server aceita repetir no FROM a tabela que será alterada. */
  private checkUpdateFrom() {
    if (this.target === 'sqlserver') return
    this.parts.forEach(({ word, depth }, i) => {
      if (word !== 'update') return
      const set = this.findAfter(i, depth, 'set')
      const from = set < 0 ? -1 : this.findAfter(set, depth, 'from')
      if (from < 0) return
      const table = this.word(set - 1)
      const repeats = this.parts
        .slice(from, this.endOf(from))
        .some((part, index) => part.word === table && this.word(from + index + 1) !== '.')
      if (this.target !== 'postgres' || repeats) this.pending.add('UPDATE com FROM')
    })
  }

  /* ---------- Limite de linhas ---------- */

  /** SELECT TOP 10 ... do SQL Server vira LIMIT ou FETCH FIRST no fim do SELECT. */
  private convertTop() {
    if (this.target === 'sqlserver') return
    this.parts.forEach(({ word, depth }, i) => {
      const isDistinct = /^(distinct|all)$/.test(this.word(i - 1))
      const select = isDistinct ? i - 2 : i - 1
      if (word !== 'top' || this.word(select) !== 'select') return
      const hasParentheses = this.word(i + 1) === '('
      const amount = this.parts[i + (hasParentheses ? 2 : 1)]
      const last = i + (hasParentheses ? 3 : 1)
      if (amount?.kind !== 'number' && amount?.kind !== 'cell') {
        if (hasParentheses) this.pending.add('TOP')
        return // "top" é o nome de uma coluna
      }
      const end = this.endOf(i)
      const isPlain = !this.hasAny(i, end, depth, /^(for|option|select|insert|update|delete)$/) && !this.isCombined(i)
      const isSpecial = /^(percent|with)$/.test(this.word(last + 1)) || (hasParentheses && this.word(last) !== ')')
      if (!isPlain || isSpecial) {
        this.pending.add('TOP')
        return
      }
      const clause = this.target === 'oracle' ? `FETCH FIRST ${amount.text} ROWS ONLY` : `LIMIT ${amount.text}`
      this.erase(i, last)
      this.parts[end - 1].text += ` ${clause}`
      this.changes.add(`TOP virou ${this.target === 'oracle' ? 'FETCH FIRST' : 'LIMIT'}`)
    })
  }

  /** LIMIT 10 e FETCH FIRST 10 ROWS ONLY, no fim do SELECT. */
  private convertLimit() {
    this.parts.forEach(({ word, depth }, i) => {
      const isFetch = word === 'fetch' && /^(first|next)$/.test(this.word(i + 1))
      const isLimit = word === 'limit' && /^(number|cell)$/.test(this.parts[i + 1]?.kind ?? '')
      const accepts = isFetch ? this.target !== 'mysql' : this.target === 'postgres' || this.target === 'mysql'
      if (!isFetch && !isLimit) return

      const select = this.parts.findLastIndex((part, index) => index < i && part.word === 'select' && part.depth === depth)
      const amount = this.parts[i + (isFetch ? 2 : 1)]
      const last = i + (isFetch ? 4 : 1)
      const hasOffset = this.hasAny(Math.max(select, 0), this.endOf(i), depth, /^offset$/)
      // O SQL Server só aceita FETCH depois de OFFSET.
      if (accepts && (this.target !== 'sqlserver' || hasOffset)) return

      const name = isFetch ? 'FETCH FIRST' : 'LIMIT'
      const isPlain =
        select >= 0 &&
        !hasOffset &&
        this.endOf(i) === last + 1 &&
        /^(number|cell)$/.test(amount?.kind ?? '') &&
        (!isFetch || this.word(last) === 'only') &&
        !this.isCombined(i) &&
        !this.hasAny(select, i, depth, /^(update|delete|;)$/)
      if (!isPlain) {
        this.pending.add(name)
        return
      }
      if (this.target === 'sqlserver') {
        const hasDistinct = /^(distinct|all)$/.test(this.word(select + 1))
        this.parts[select + (hasDistinct ? 1 : 0)].text += ` TOP ${amount.text}`
        this.erase(i, last)
        this.changes.add(`${name} virou TOP`)
      } else {
        const clause = this.target === 'oracle' ? `FETCH FIRST ${amount.text} ROWS ONLY` : `LIMIT ${amount.text}`
        this.erase(i, last)
        this.parts[i].text = ` ${clause}`
        this.changes.add(`${name} virou ${this.target === 'oracle' ? 'FETCH FIRST' : 'LIMIT'}`)
      }
    })
  }

  /* ---------- Datas ---------- */

  /** Só mexe em campos com nome de data: em outro campo, '2026-01-31' pode ser um texto comum. */
  private convertDates(sql: string): string {
    const { tokens } = readSqlValues(sql)
    const texts = tokens.map(({ text }) => text)
    tokens.forEach((token, i) => {
      if (token.type !== 'value' || !token.value.isQuoted) return
      const keyword = tokens.findLastIndex(({ type }, index) => index < i - 1 && type !== 'space' && type !== 'comment')
      const hasKeyword = texts[keyword]?.toLowerCase() === 'date'
      const date = ISO_DATE.exec(token.value.content)
      if (!date) {
        // DATE '{B4}': a data vem da planilha, mas o SQL Server não aceita a palavra DATE.
        if (hasKeyword && token.value.cell && this.target === 'sqlserver') {
          texts.fill('', keyword, i - 1)
          this.changes.add('datas')
        }
        return
      }
      const isNational = texts[keyword]?.toLowerCase() === 'n'
      if (!hasKeyword && (isNational || !DATE_FIELD.test(token.value.field))) return

      const before = (hasKeyword ? 'DATE ' : '') + token.value.raw
      const literal = DIALECTS[this.target].dateLiteral(`${date[1]}-${date[3]}-${date[4]}`)
      const after = hasKeyword && this.target !== 'sqlserver' ? before : literal
      if (after === before) return
      if (hasKeyword) texts.fill('', keyword, i - 1)
      texts[i - 1] = ''
      texts[i] = after
      texts[i + 1] = ''
      this.changes.add('datas')
    })
    return texts.join('')
  }

  /* ---------- Apoio ---------- */

  private word = (i: number) => this.parts[i]?.word ?? ''

  /** Não há espaço entre a parte `i` e a anterior. */
  private isGlued(i: number): boolean {
    const index = this.pieces.indexOf(this.parts[i])
    return index > 0 && this.pieces[index - 1] === this.parts[i - 1]
  }

  /** Posição logo depois do comando, ou da subconsulta, em que a parte `i` está. */
  private endOf(i: number): number {
    const { depth } = this.parts[i]
    const end = this.parts.findIndex(
      (part, index) => index > i && ((part.word === ')' && part.depth < depth) || (part.word === ';' && part.depth === depth)),
    )
    return end < 0 ? this.parts.length : end
  }

  /** Com UNION e parecidos, o limite no fim vale para o conjunto, e o TOP, só para um SELECT. */
  private isCombined(i: number): boolean {
    const { depth } = this.parts[i]
    const start = this.parts.findLastIndex(
      (part, index) => index < i && (part.depth < depth || (part.word === ';' && part.depth === depth)),
    )
    return this.hasAny(start, this.endOf(i), depth, /^(union|except|intersect|minus)$/)
  }

  private findAfter = (i: number, depth: number, word: string) => {
    const end = this.endOf(i)
    return this.parts.findIndex((part, index) => index > i && index < end && part.depth === depth && part.word === word)
  }

  private hasAny = (from: number, to: number, depth: number, pattern: RegExp) =>
    this.parts.slice(from + 1, to).some((part) => part.depth === depth && pattern.test(part.word))

  /** Apaga as partes e o espaço antes delas. */
  private erase(from: number, to: number) {
    for (const part of this.parts.slice(from, to + 1)) {
      part.text = ''
      const previous = this.pieces[this.pieces.indexOf(part) - 1]
      if (previous?.kind === 'space') previous.text = ''
    }
  }
}
