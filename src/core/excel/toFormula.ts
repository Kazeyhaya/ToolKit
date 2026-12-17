import { convertDialect } from '../convertDialect'
import { DIALECTS, type Dialect } from '../dialects'
import { generateFormatted } from '../generators/formatSql'
import type { ExcelSettings, Settings } from '../settings'
import { plural, splitLines } from '../text'
import type { Issue } from '../types'
import { functionName, type ExcelFunction } from './functions'
import { columnName, looksLikeRange, readRange, readReference, type CellRange } from './references'
import { EMPTY_LIST, readSqlValues, type SqlList, type SqlToken, type SqlValue } from './sqlValues'

/** Transforma um comando SQL em fórmula do Excel: cada valor vira uma célula da linha. */

/** code completa com zeros até o tamanho; zeros põe sempre a mesma quantidade na frente. */
export type Treatment = 'text' | 'code' | 'zeros' | 'number' | 'date'

/** Escolha feita para um valor. O que falta usa a sugestão. */
export interface ValueChoice {
  /** Coluna (C), célula exata (C4, $C$4) ou intervalo (A1:A100). Vazia mantém o valor fixo. */
  column?: string
  treatment?: Treatment
  /** Tamanho do código com zeros à esquerda. */
  digits?: number
  /** Quantos zeros "zeros" põe na frente. */
  zeros?: number
  /** Só no intervalo: põe cada item entre aspas simples. */
  quotes?: boolean
  /** Só no intervalo: põe um espaço depois de cada vírgula. */
  spaced?: boolean
}
export type ValueChoices = Record<string, ValueChoice>

export interface MappedValue extends Required<ValueChoice> {
  value: SqlValue
  /** Célula que entra na fórmula. Vazia quando o valor é fixo ou a coluna é inválida. */
  cell: string
  /** Linha da célula. undefined quando ela não acompanha o arrasto, como em C$4. */
  row?: number
  /** Várias células de uma vez, dentro de um IN. */
  range?: CellRange
  /** Outro valor da mesma lista recebe um intervalo, que ocupa o lugar de todos. */
  isReplaced: boolean
  hasInvalidColumn: boolean
}

export interface FormulaResult {
  text: string
  values: MappedValue[]
  issues: Issue[]
  /** Motivo que impede copiar a fórmula. */
  blocked?: string
}

/** Limites do Excel. */
const MAX_TEXT = 255
const MAX_FORMULA = 8192
const MAX_RESULT = 32767
/** Acima disso a tabela de valores deixa de ser prática: o SQL não é de uma linha só. */
const MAX_VALUES = 100

const DEFAULT_ZEROS = 5

const ISO_DATE = /^\d{4}(-?)(?:0[1-9]|1[0-2])\1(?:0[1-9]|[12]\d|3[01])$/

/** Prepara o SQL, com o banco e as maiúsculas escolhidos, e monta a fórmula. */
export function generateFormula(input: string, settings: Settings, choices: ValueChoices): FormulaResult {
  const { dialect } = settings.database
  const converted = convertDialect(input, dialect, true)
  const cased = applyCase(converted.sql, settings)
  const result = sqlToFormula(cased.sql, settings.excel, choices, DIALECTS[dialect])
  if (!result.text) return result
  return { ...result, issues: [...converted.issues, ...cased.issues, ...result.issues] }
}

/** Na fórmula o comando fica em uma linha: da formatação, só as maiúsculas têm efeito. */
function applyCase(sql: string, settings: Settings): { sql: string; issues: Issue[] } {
  const { keywordCase, functionCase } = settings.format
  if (keywordCase === 'preserve' && functionCase === 'preserve') return { sql, issues: [] }
  const formatted = generateFormatted(sql, settings)
  if (formatted.sql) return { sql: formatted.sql, issues: [] }
  const message = 'Não consegui aplicar "Formatação do SQL": as maiúsculas e minúsculas ficaram como foram escritas.'
  return { sql, issues: [{ level: 'info', message }] }
}

export function sqlToFormula(
  sql: string,
  settings: ExcelSettings,
  choices: ValueChoices,
  dialect: Dialect = DIALECTS.generic,
): FormulaResult {
  const reading = readSqlValues(sql)
  if (reading.openQuote !== undefined) {
    const line = splitLines(sql.slice(0, reading.openQuote)).length
    return {
      text: '',
      values: [],
      issues: [{ level: 'error', message: 'Falta fechar um apóstrofo no SQL.', lines: [line] }],
    }
  }

  const values = mapValues(reading.values, choices, settings)
  const text = writeFormula(reading.tokens, values, settings, dialect)
  const { issues, blocked } = checkLimits(text, values)

  for (const mapped of values) issues.push(...checkRange(mapped, sql.length, dialect))
  for (const [place, fields] of findRepeatedCells(values)) {
    issues.push({
      level: 'warning',
      message: `${place} está em mais de um campo: ${fields.join(', ')}. Confira se é isso mesmo.`,
    })
  }
  const rows = new Set(values.flatMap(({ row }) => row ?? []))
  if (rows.size > 1) {
    const cells = values.filter(({ row }) => row).map(({ cell }) => cell)
    issues.push({
      level: 'warning',
      message: `As células estão em linhas diferentes: ${cells.join(', ')}. Se os dados são da mesma linha, use o mesmo número em todas.`,
    })
  }
  const quoted = values.filter((mapped) => needsQuotes(mapped) && hasZeros(mapped)).map(({ value }) => value.field || value.raw)
  if (quoted.length) {
    issues.push({
      level: 'info',
      message: `Coloquei aspas em ${[...new Set(quoted)].join(', ')}: sem elas, o banco descarta os zeros à esquerda.`,
    })
  }
  for (const command of findWithoutWhere(reading.tokens)) {
    issues.push({
      level: 'warning',
      message: `O ${command} não tem WHERE: cada linha da planilha vai mudar a tabela inteira.`,
    })
  }
  if (reading.values.length > MAX_VALUES) {
    issues.push({
      level: 'warning',
      message: `O SQL tem ${plural(reading.values.length, 'valor', 'valores')}; só os ${MAX_VALUES} primeiros podem vir da planilha. A fórmula é feita para o comando de uma linha.`,
    })
  }
  if (reading.tokens.some(({ type }) => type === 'comment')) {
    issues.push({ level: 'info', message: 'Os comentários do SQL ficaram fora da fórmula.' })
  }
  if (!blocked) issues.push(...explainUse(values, settings.row))
  return { text, values, issues, blocked }
}

/* ---------- Sugestões ---------- */

function mapValues(values: SqlValue[], choices: ValueChoices, settings: ExcelSettings): MappedValue[] {
  let next = 0
  const shown = values.slice(0, MAX_VALUES)
  const written = ({ id, cell }: SqlValue) => (choices[id]?.column ?? cell?.column)?.trim().toUpperCase()
  const ranged = new Map<SqlList, SqlValue>()
  for (const value of shown) {
    if (value.list && !ranged.has(value.list) && readRange(written(value) ?? '')) ranged.set(value.list, value)
  }

  return shown.map((value) => {
    // Com um intervalo sai um comando só: os outros valores começam fixos.
    const suggested = value.isCandidate && !value.cell && !ranged.size ? columnName(next++) : ''
    const isReplaced = !!value.list && ranged.has(value.list) && ranged.get(value.list) !== value
    const choice = choices[value.id] ?? {}
    const column = isReplaced ? '' : (written(value) ?? suggested)
    const range = value.list && readRange(column)
    const reference = range ? { cell: range.name } : readReference(column, value.cell?.row ?? settings.row)
    // Com zero, o código do produto é tratado como qualquer outro.
    const fixedDigits = isProductCode(value) ? settings.productDigits : isNcm(value) ? NCM_DIGITS : 0
    const treatment = choice.treatment ?? suggestTreatment(value, fixedDigits > 0)
    return {
      value,
      column,
      cell: reference?.cell ?? '',
      row: reference && 'row' in reference ? reference.row : undefined,
      range,
      isReplaced,
      treatment,
      digits: choice.digits ?? suggestDigits(value, fixedDigits),
      zeros: choice.zeros ?? DEFAULT_ZEROS,
      quotes: choice.quotes ?? (value.isQuoted || treatment !== 'number'),
      spaced: choice.spaced ?? false,
      hasInvalidColumn: column !== '' && !reference,
    }
  })
}

/** c_codprod em qualquer tabela, ou c_codigo na tabela de produtos. */
const isProductCode = ({ field, table }: SqlValue) =>
  /^([a-z]_)?(cod_?prod\w*|cprod)$/i.test(field) ||
  (/^([a-z]_)?(cod|codigo)$/i.test(field) && /prod/i.test(table))

const NCM_DIGITS = 8

/** c_codncm em qualquer tabela, ou c_codigo na tabela de NCM. "0201" é um capítulo, não um NCM sem zeros. */
const isNcm = ({ field, table, content }: SqlValue) =>
  (/ncm$/i.test(field) || (/^([a-z]_)?(cod|codigo)$/i.test(field) && /ncm/i.test(table))) &&
  (!/^\d+$/.test(content) || content.length >= NCM_DIGITS - 1)

function suggestDigits({ content }: SqlValue, minimum: number): number {
  const size = /^\d+$/.test(content) ? content.length : 0
  return Math.max(size, minimum) || 5
}

function suggestTreatment({ raw, content, isQuoted, cell }: SqlValue, hasFixedSize: boolean): Treatment {
  // Vazio ou com um texto de exemplo ('' ou 'codigo') também é código. Só letra com número, como A12, não é.
  if (hasFixedSize && (cell || /^(?:\d+|\D*)$/.test(content))) return 'code'
  if (!isQuoted) return raw === EMPTY_LIST ? 'text' : 'number'
  if (ISO_DATE.test(content)) return 'date'
  return /^\d+$/.test(content) ? 'code' : 'text'
}

/* ---------- Avisos ---------- */

function checkLimits(text: string, values: MappedValue[]): { issues: Issue[]; blocked?: string } {
  const issues: Issue[] = []
  let blocked: string | undefined
  const invalid = values.find(({ hasInvalidColumn }) => hasInvalidColumn)
  if (invalid) {
    blocked = 'Corrija a coluna ou a célula para copiar.'
    issues.push({ level: 'error', message: explainInvalid(invalid) })
  }
  if (text.length > MAX_FORMULA) {
    blocked = 'A fórmula é longa demais para o Excel.'
    const [size, limit] = [text.length, MAX_FORMULA].map((number) => number.toLocaleString('pt-BR'))
    issues.push({
      level: 'error',
      message: `A fórmula tem ${size} caracteres e o Excel aceita até ${limit}. Cole o comando de uma linha só da planilha.`,
    })
  }
  return { issues, blocked }
}

function explainInvalid({ column, value }: MappedValue): string {
  if (readRange(column)) {
    return `O intervalo ${column} traz vários valores, e ${value.field || value.raw} só aceita um. Use o intervalo em um IN, ou em uma comparação com = no WHERE.`
  }
  if (looksLikeRange(column)) {
    return `"${column}" não é um intervalo completo. Escreva a primeira e a última célula, como A1:A100.`
  }
  return `"${column}" não é uma coluna nem uma célula do Excel. Escreva a coluna, como C, ou a célula, como C4.`
}

/** Riscos de trazer muitas células para um comando só. */
function checkRange(mapped: MappedValue, sqlSize: number, dialect: Dialect): Issue[] {
  const { value, range, treatment, digits, zeros, quotes, spaced } = mapped
  if (!range) return []
  const issues: Issue[] = []
  const name = value.field || 'um valor'
  const format = (number: number) => number.toLocaleString('pt-BR')
  if (value.list?.operator) {
    const [from, to] = value.list.operator === '=' ? ['=', 'IN'] : ['<>', 'NOT IN']
    issues.push({ level: 'info', message: `Troquei ${from} por ${to} em ${name}, para caber o intervalo inteiro.` })
  }
  if (!quotes && treatment !== 'number') {
    const reason = hasZeros(mapped) ? 'o banco descarta os zeros à esquerda' : 'o banco não lê o valor como texto'
    issues.push({ level: 'warning', message: `${name} está sem aspas simples: assim, ${reason}.` })
  }
  const content =
    treatment === 'code' ? digits : treatment === 'date' ? 10 : Math.max(5, value.content.length) + (treatment === 'zeros' ? zeros : 0)
  const itemSize = content + (quotes ? 2 : 0) + (spaced ? 2 : 1)
  const maxItems = Math.floor((MAX_RESULT - sqlSize) / itemSize)
  if (range.size > maxItems) {
    issues.push({
      level: 'warning',
      message: `O intervalo ${range.name} tem ${format(range.size)} células. Se todas estiverem preenchidas, o comando passa de ${format(MAX_RESULT)} caracteres, o máximo de uma célula, e o Excel mostra #VALOR!. Divida em intervalos de até ${format(Math.max(1, Math.floor(maxItems / 100) * 100))} células.`,
    })
  }
  if (dialect.maxInItems && range.size > dialect.maxInItems) {
    issues.push({
      level: 'warning',
      message: `O ${dialect.label} aceita até ${format(dialect.maxInItems)} itens em um IN, e o intervalo ${range.name} tem ${format(range.size)} células. Divida em intervalos menores.`,
    })
  }
  return issues
}

/** Campos diferentes na mesma célula: costuma ser uma letra esquecida. */
function findRepeatedCells(values: MappedValue[]): [place: string, fields: string[]][] {
  const fields = new Map<string, Set<string>>()
  const places = new Map<string, string>()
  for (const { value, column, cell, range } of values) {
    if (!cell || !value.field) continue
    const key = cell.replaceAll('$', '')
    fields.set(key, (fields.get(key) ?? new Set()).add(value.field))
    const place = range ? `O intervalo ${key}` : /\d/.test(column) ? `A célula ${key}` : `A coluna ${column.replace('$', '')}`
    if (!places.has(key)) places.set(key, place)
  }
  return [...fields].filter(([, names]) => names.size > 1).map(([key, names]) => [places.get(key)!, [...names]])
}

function findWithoutWhere(tokens: SqlToken[]): string[] {
  const commands: string[] = []
  let current = ''
  for (const token of [...tokens, { type: 'other', text: ';' } as const]) {
    if (token.type === 'value') continue
    if (token.text === ';') {
      const command = /^\s*(update|delete)\b/i.exec(current)
      if (command && !/\bwhere\b/i.test(current)) commands.push(command[1].toUpperCase())
      current = ''
    } else current += token.type === 'comment' ? ' ' : token.text
  }
  return commands
}

function explainUse(values: MappedValue[], firstRow: number): Issue[] {
  if (!values.some(({ cell }) => cell)) {
    const list = values.find(({ value }) => value.list && !value.list.operator)
    const tip = list ? ` Para trazer vários valores de uma vez, escreva um intervalo, como A1:A100, em ${list.value.field || 'Valores da planilha'}.` : ''
    return [{ level: 'warning', message: `Nenhum valor vem da planilha: o SQL vai sair igual em todas as linhas.${tip}` }]
  }
  const row = values.find((mapped) => mapped.row)?.row
  const ranges = values.flatMap(({ range }) => range?.name ?? [])
  if (!ranges.length) {
    return [
      {
        level: 'success',
        message: `Cole na linha ${row ?? firstRow} da planilha e arraste para baixo: cada linha vira um comando. Depois copie a coluna e cole no banco.`,
      },
    ]
  }
  const outside = `fora de ${ranges.join(' e ')}`
  return [
    {
      level: 'info',
      message: 'O intervalo precisa do Excel 2019 ou mais novo. Se aparecer #VALOR! ou vier só um item, edite a célula e confirme com Ctrl+Shift+Enter.',
    },
    {
      level: 'success',
      message: row
        ? `Cole na linha ${row}, ${outside}, e arraste para baixo: cada linha vira um comando, sempre com o intervalo inteiro.`
        : `Cole em uma célula ${outside}. Não precisa arrastar: um comando só traz o intervalo inteiro, e as células vazias ficam de fora.`,
    },
  ]
}

/* ---------- Montagem ---------- */

function writeFormula(
  tokens: SqlToken[],
  values: MappedValue[],
  settings: ExcelSettings,
  dialect: Dialect,
): string {
  const byValue = new Map(values.map((mapped) => [mapped.value, mapped]))
  const formula = new FormulaBuilder(settings, dialect)
  const ranged = values.filter(({ range }) => range)
  for (const [index, token] of tokens.entries()) {
    const list = ranged.find(({ value }) => value.list!.start <= index && index < value.list!.end)
    if (list) {
      if (list.value.list!.start === index) formula.addRange(list)
      continue
    }
    // Uma quebra de linha dividiria a fórmula em várias células ao colar.
    if (token.type === 'space' || token.type === 'comment') {
      const isInsideParenthesis = tokens[index - 1]?.text === '(' || tokens[index + 1]?.text === ')'
      if (!isInsideParenthesis) formula.addSpace()
    }
    else {
      const mapped = token.type === 'value' ? byValue.get(token.value) : undefined
      if (mapped?.cell) formula.addValue(mapped)
      else {
        const next = tokens[index + 1]
        const opensDate = next?.type === 'value' && byValue.get(next.value)?.treatment === 'date'
        if (opensDate && byValue.get(next.value)?.cell && token.text === "'") formula.openDate()
        formula.addText(token.text)
      }
    }
  }
  return formula.toString()
}

const hasZeros = ({ treatment }: MappedValue) => treatment === 'code' || treatment === 'zeros'

/** Um código com zeros à esquerda só existe como texto: 00389 sem aspas é o número 389. */
const needsQuotes = (mapped: MappedValue) => {
  const { cell, range, treatment, value } = mapped
  if (!cell || range || value.isQuoted) return false
  return hasZeros(mapped) || (value.raw === EMPTY_LIST && treatment !== 'number')
}

const extraZeros = ({ treatment, zeros }: MappedValue) => (treatment === 'zeros' ? '0'.repeat(zeros) : '')

const quote = (text: string) => `"${text.replaceAll('"', '""')}"`

class FormulaBuilder {
  private pieces: string[] = []
  private text = ''
  private separator: string
  private settings: ExcelSettings
  private dialect: Dialect

  constructor(settings: ExcelSettings, dialect: Dialect) {
    this.settings = settings
    this.dialect = dialect
    this.separator = settings.separator === 'semicolon' ? ';' : ','
  }

  addSpace() {
    const isStart = !this.text && !this.pieces.length
    if (!isStart && !this.text.endsWith(' ')) this.text += ' '
  }

  /** O Oracle só lê '2026-12-31' como data depois da palavra DATE. */
  openDate() {
    if (this.needsDateKeyword() && !/\bdate\s*$/i.test(this.text)) this.text += 'DATE '
  }

  addText(text: string) {
    // Uma quebra dentro de um texto do SQL é conteúdo: precisa continuar lá.
    const [first, ...rest] = splitLines(text)
    this.text += first
    for (const line of rest) {
      this.addExpression(this.call('CHAR', '10'))
      this.text += line
    }
  }

  /** A célula, já tratada para caber no SQL. */
  addValue(mapped: MappedValue) {
    const apostrophe = needsQuotes(mapped) ? "'" : ''
    this.text += apostrophe + extraZeros(mapped)
    this.addExpression(this.convert(mapped, mapped.cell))
    this.text += apostrophe
  }

  /**
   * As células do intervalo, tratadas uma a uma e separadas por vírgula. As vazias ficam de fora.
   * INDEX e REPT, no lugar de IF, dispensam o Ctrl+Shift+Enter no Excel 2019.
   */
  addRange(mapped: MappedValue) {
    const { value, range, treatment, quotes, spaced } = mapped
    const { reference } = range!
    const operator = value.list!.operator
    const keyword = treatment === 'date' && this.needsDateKeyword() ? 'DATE ' : ''
    const before = (quotes ? `${keyword}'` : '') + extraZeros(mapped)
    const item = [before && quote(before), this.convert(mapped, reference), quotes && quote("'")].filter(Boolean).join('&')
    const isFilled = `${this.call('TRIM', reference)}<>""`
    const items = this.call('INDEX', this.call('REPT', item, isFilled), '0', '0')
    const yes = this.settings.language === 'pt' ? 'VERDADEIRO' : 'TRUE'

    if (operator) {
      this.addSpace()
      this.text += operator === '=' ? 'IN (' : 'NOT IN ('
    }
    this.addExpression(this.call('TEXTJOIN', quote(spaced ? ', ' : ','), yes, items))
    if (operator) this.text += ')'
  }

  /** Expressão que deixa a célula, ou cada célula do intervalo, do jeito que o banco espera. */
  private convert({ value, range, treatment, digits }: MappedValue, source: string): string {
    const replace = (text: string, from: string, to: string) => this.call('SUBSTITUTE', text, quote(from), quote(to))
    if (treatment === 'text') {
      // No MySQL, uma barra invertida sozinha some ou muda a letra seguinte.
      const escaped = this.dialect.backslashEscapes ? replace(source, '\\', '\\\\') : source
      return replace(escaped, "'", this.settings.apostrophe === 'keep' ? "''" : '')
    }
    if (treatment === 'code') {
      // O NCM pode vir da planilha com pontos: 0201.30.00.
      const digitsOnly = replace(/ncm$/i.test(value.field) ? replace(source, '.', '') : source, "'", '')
      // No intervalo, VALUE faria um cabeçalho ou um código com letra estragar a lista inteira.
      return this.call('TEXT', this.call(range ? 'TRIM' : 'VALUE', digitsOnly), quote('0'.repeat(Math.max(1, digits))))
    }
    if (treatment === 'zeros') return replace(source, "'", '')
    if (treatment === 'number') return replace(source, ',', '.')
    // Sem TEXT(...;"yyyy-mm-dd"): as letras desse formato mudam com o idioma do Windows.
    const sample = ISO_DATE.exec(value.content)?.[1] ?? ''
    const hyphen = this.dialect === DIALECTS.generic ? sample : this.dialect.dateLiteral('2026-12-31').includes('-')
    const mark = hyphen ? `&${quote('-')}&` : '&'
    const part = (name: ExcelFunction) => this.call('TEXT', this.call(name, source), quote('00'))
    return [this.call('YEAR', source), part('MONTH'), part('DAY')].join(mark)
  }

  private needsDateKeyword = () => this.dialect.dateLiteral('2026-12-31').startsWith('DATE')

  toString(): string {
    this.text = this.text.trimEnd()
    this.flush()
    return `=${this.pieces.join('&')}`
  }

  private addExpression(expression: string) {
    this.flush()
    this.pieces.push(expression)
  }

  private call(name: ExcelFunction, ...args: string[]) {
    return `${functionName(name, this.settings.language)}(${args.join(this.separator)})`
  }

  /** O Excel recusa textos com mais de 255 caracteres dentro da fórmula. */
  private flush() {
    let part = ''
    let size = 0
    for (const char of this.text) {
      const width = char === '"' ? 2 : char.length
      if (size + width > MAX_TEXT) {
        this.pieces.push(quote(part))
        part = ''
        size = 0
      }
      part += char
      size += width
    }
    if (part) this.pieces.push(quote(part))
    this.text = ''
  }
}
