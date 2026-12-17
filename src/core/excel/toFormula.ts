import { convertDialect } from '../convertDialect'
import { DIALECTS, type Dialect } from '../dialects'
import { generateFormatted } from '../generators/formatSql'
import type { ExcelSettings, Settings } from '../settings'
import { plural, splitLines } from '../text'
import type { Issue } from '../types'
import { functionName, type ExcelFunction } from './functions'
import { readSqlValues, type SqlToken, type SqlValue } from './sqlValues'

/** Transforma um comando SQL em fórmula do Excel: cada valor vira uma célula da linha. */

/** code completa com zeros até o tamanho; zeros põe sempre a mesma quantidade na frente. */
export type Treatment = 'text' | 'code' | 'zeros' | 'number' | 'date'

/** Escolha feita para um valor. O que falta usa a sugestão. */
export interface ValueChoice {
  /** Coluna (C) ou célula exata (C4, $C$4). Vazia mantém o valor fixo. */
  column?: string
  treatment?: Treatment
  /** Tamanho do código com zeros à esquerda. */
  digits?: number
  /** Quantos zeros "zeros" põe na frente. */
  zeros?: number
}
export type ValueChoices = Record<string, ValueChoice>

export interface MappedValue extends Required<ValueChoice> {
  value: SqlValue
  /** Célula que entra na fórmula. Vazia quando o valor é fixo ou a coluna é inválida. */
  cell: string
  /** Linha da célula. undefined quando ela não acompanha o arrasto, como em C$4. */
  row?: number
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
const MAX_ROW = 1048576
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

  for (const [place, fields] of findRepeatedCells(values)) {
    issues.push({
      level: 'warning',
      message: `A ${place} está em mais de um campo: ${fields.join(', ')}. Confira se é isso mesmo.`,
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
  const quoted = values.filter(needsQuotes).map(({ value }) => value.field || value.raw)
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
  if (!blocked) issues.push(explainUse(values, settings.row))
  return { text, values, issues, blocked }
}

/* ---------- Sugestões ---------- */

function mapValues(values: SqlValue[], choices: ValueChoices, settings: ExcelSettings): MappedValue[] {
  let next = 0
  return values.slice(0, MAX_VALUES).map((value) => {
    const suggested = value.cell?.column ?? (value.isCandidate ? columnName(next++) : '')
    const choice = choices[value.id] ?? {}
    const column = (choice.column ?? suggested).trim().toUpperCase()
    const reference = readReference(column, value.cell?.row ?? settings.row)
    // Com zero, o código do produto é tratado como qualquer outro.
    const fixedDigits = isProductCode(value) ? settings.productDigits : isNcm(value) ? NCM_DIGITS : 0
    return {
      value,
      column,
      cell: reference?.cell ?? '',
      row: reference?.row,
      treatment: choice.treatment ?? suggestTreatment(value, fixedDigits > 0),
      digits: choice.digits ?? suggestDigits(value, fixedDigits),
      zeros: choice.zeros ?? DEFAULT_ZEROS,
      hasInvalidColumn: column !== '' && !reference,
    }
  })
}

/** Colunas e linhas vão até XFD1048576. O cifrão prende a coluna ou a linha, como no Excel. */
function readReference(text: string, defaultRow: number): { cell: string; row?: number } | undefined {
  const [, column, letters, fixed, digits] = /^(\$?([A-Z]{1,3}))(?:(\$?)([1-9]\d{0,6}))?$/.exec(text) ?? []
  const row = digits ? Number(digits) : defaultRow
  if (!column || !isColumn(letters) || row > MAX_ROW) return undefined
  return { cell: `${column}${fixed ?? ''}${row}`, row: fixed ? undefined : row }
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

function suggestTreatment({ content, isQuoted, cell }: SqlValue, hasFixedSize: boolean): Treatment {
  // Vazio ou com um texto de exemplo ('' ou 'codigo') também é código. Só letra com número, como A12, não é.
  if (hasFixedSize && (cell || /^(?:\d+|\D*)$/.test(content))) return 'code'
  if (!isQuoted) return 'number'
  if (ISO_DATE.test(content)) return 'date'
  return /^\d+$/.test(content) ? 'code' : 'text'
}

/** 0 = A, 25 = Z, 26 = AA. */
export function columnName(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26))
  return index < 26 ? letter : columnName(Math.floor(index / 26) - 1) + letter
}

const isColumn = (name: string) => /^[A-Z]{1,3}$/.test(name) && (name.length < 3 || name <= 'XFD')

/* ---------- Avisos ---------- */

function checkLimits(text: string, values: MappedValue[]): { issues: Issue[]; blocked?: string } {
  const issues: Issue[] = []
  let blocked: string | undefined
  const invalid = values.find(({ hasInvalidColumn }) => hasInvalidColumn)
  if (invalid) {
    blocked = 'Corrija a coluna ou a célula para copiar.'
    issues.push({
      level: 'error',
      message: `"${invalid.column}" não é uma coluna nem uma célula do Excel. Escreva a coluna, como C, ou a célula, como C4.`,
    })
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

/** Campos diferentes na mesma célula: costuma ser uma letra esquecida. */
function findRepeatedCells(values: MappedValue[]): [place: string, fields: string[]][] {
  const fields = new Map<string, Set<string>>()
  const places = new Map<string, string>()
  for (const { value, column, cell } of values) {
    if (!cell || !value.field) continue
    const key = cell.replaceAll('$', '')
    fields.set(key, (fields.get(key) ?? new Set()).add(value.field))
    if (!places.has(key)) places.set(key, /\d/.test(column) ? `célula ${key}` : `coluna ${column.replace('$', '')}`)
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

function explainUse(values: MappedValue[], firstRow: number): Issue {
  if (!values.some(({ cell }) => cell)) {
    return { level: 'warning', message: 'Nenhum valor vem da planilha: o SQL vai sair igual em todas as linhas.' }
  }
  const row = values.find((mapped) => mapped.row)?.row ?? firstRow
  return {
    level: 'success',
    message: `Cole na linha ${row} da planilha e arraste para baixo: cada linha vira um comando. Depois copie a coluna e cole no banco.`,
  }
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
  for (const [index, token] of tokens.entries()) {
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

/** Um código com zeros à esquerda só existe como texto: 00389 sem aspas é o número 389. */
const needsQuotes = ({ cell, treatment, value }: MappedValue) =>
  cell !== '' && (treatment === 'code' || treatment === 'zeros') && !value.isQuoted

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
    const needsKeyword = this.dialect.dateLiteral('2026-12-31').startsWith('DATE')
    if (needsKeyword && !/\bdate\s*$/i.test(this.text)) this.text += 'DATE '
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
    const { value, cell, treatment, digits, zeros } = mapped
    const apostrophe = needsQuotes(mapped) ? "'" : ''
    const clean = (apostrophe: string, source = cell) =>
      this.call('SUBSTITUTE', source, quote("'"), quote(apostrophe))
    if (treatment === 'text') {
      // No MySQL, uma barra invertida sozinha some ou muda a letra seguinte.
      const source = this.dialect.backslashEscapes
        ? this.call('SUBSTITUTE', cell, quote('\\'), quote('\\\\'))
        : cell
      this.addExpression(clean(this.settings.apostrophe === 'keep' ? "''" : '', source))
    }
    else if (treatment === 'code') {
      // O NCM pode vir da planilha com pontos: 0201.30.00.
      const source = /ncm$/i.test(value.field) ? this.call('SUBSTITUTE', cell, quote('.'), quote('')) : cell
      const format = quote('0'.repeat(Math.max(1, digits)))
      this.text += apostrophe
      this.addExpression(this.call('TEXT', this.call('VALUE', clean('', source)), format))
      this.text += apostrophe
    } else if (treatment === 'zeros') {
      this.text += apostrophe + '0'.repeat(zeros)
      this.addExpression(clean(''))
      this.text += apostrophe
    } else if (treatment === 'number') this.addExpression(this.call('SUBSTITUTE', cell, quote(','), quote('.')))
    else {
      // Sem TEXT(...;"yyyy-mm-dd"): as letras desse formato mudam com o idioma do Windows.
      const sample = ISO_DATE.exec(value.content)?.[1] ?? ''
      const hyphen = this.dialect === DIALECTS.generic ? sample : this.dialect.dateLiteral('2026-12-31').includes('-')
      const mark = hyphen ? `&${quote('-')}&` : '&'
      const part = (name: ExcelFunction) => this.call('TEXT', this.call(name, cell), quote('00'))
      this.addExpression([this.call('YEAR', cell), part('MONTH'), part('DAY')].join(mark))
    }
  }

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
