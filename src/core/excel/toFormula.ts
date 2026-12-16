import type { ExcelSettings } from '../settings'
import { plural, splitLines } from '../text'
import type { Issue } from '../types'
import { functionName, type ExcelFunction } from './functions'
import { readSqlValues, type SqlToken, type SqlValue } from './sqlValues'

/** Transforma um comando SQL em fórmula do Excel: cada valor vira uma célula da linha. */

export type Treatment = 'text' | 'code' | 'number' | 'date'

/** Escolha feita para um valor. O que falta usa a sugestão. */
export interface ValueChoice {
  /** Letra da coluna. Vazia mantém o valor fixo. */
  column?: string
  treatment?: Treatment
  /** Tamanho do código com zeros à esquerda. */
  digits?: number
}
export type ValueChoices = Record<string, ValueChoice>

export interface MappedValue extends Required<ValueChoice> {
  value: SqlValue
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
/** Acima disso a tabela de valores deixa de ser prática: o SQL não é de uma linha só. */
const MAX_VALUES = 100

const ISO_DATE = /^\d{4}(-?)(?:0[1-9]|1[0-2])\1(?:0[1-9]|[12]\d|3[01])$/

export function sqlToFormula(sql: string, settings: ExcelSettings, choices: ValueChoices): FormulaResult {
  const reading = readSqlValues(sql)
  if (reading.openQuote !== undefined) {
    const line = splitLines(sql.slice(0, reading.openQuote)).length
    return {
      text: '',
      values: [],
      issues: [{ level: 'error', message: 'Falta fechar um apóstrofo no SQL.', lines: [line] }],
    }
  }

  const values = mapValues(reading.values, choices)
  const text = writeFormula(reading.tokens, values, settings)
  const { issues, blocked } = checkLimits(text, values)

  for (const [column, fields] of findRepeatedColumns(values)) {
    issues.push({
      level: 'warning',
      message: `A coluna ${column} está em mais de um campo: ${fields.join(', ')}. Confira se é isso mesmo.`,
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

function mapValues(values: SqlValue[], choices: ValueChoices): MappedValue[] {
  let next = 0
  return values.slice(0, MAX_VALUES).map((value) => {
    const suggested = value.cell?.column ?? (value.isCandidate ? columnName(next++) : '')
    const choice = choices[value.id] ?? {}
    const column = (choice.column ?? suggested).trim().toUpperCase()
    return {
      value,
      column,
      treatment: choice.treatment ?? suggestTreatment(value),
      digits: choice.digits ?? (/^\d+$/.test(value.content) ? value.content.length : 5),
      hasInvalidColumn: column !== '' && !isColumn(column),
    }
  })
}

function suggestTreatment({ content, isQuoted }: SqlValue): Treatment {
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
    blocked = 'Corrija a letra da coluna para copiar.'
    issues.push({
      level: 'error',
      message: `"${invalid.column}" não é uma coluna do Excel. Use as letras do alto da planilha, de A a XFD.`,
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

/** Campos diferentes na mesma coluna: costuma ser uma letra esquecida. */
function findRepeatedColumns(values: MappedValue[]): [column: string, fields: string[]][] {
  const fields = new Map<string, Set<string>>()
  for (const { value, column, hasInvalidColumn } of values) {
    if (!column || hasInvalidColumn || !value.field) continue
    fields.set(column, (fields.get(column) ?? new Set()).add(value.field))
  }
  return [...fields].filter(([, names]) => names.size > 1).map(([column, names]) => [column, [...names]])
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
  const mapped = values.filter(({ column }) => column)
  if (!mapped.length) {
    return { level: 'warning', message: 'Nenhum valor vem da planilha: o SQL vai sair igual em todas as linhas.' }
  }
  const row = mapped.find(({ value }) => value.cell?.row)?.value.cell?.row ?? firstRow
  return {
    level: 'success',
    message: `Cole na linha ${row} da planilha e arraste para baixo: cada linha vira um comando. Depois copie a coluna e cole no banco.`,
  }
}

/* ---------- Montagem ---------- */

function writeFormula(tokens: SqlToken[], values: MappedValue[], settings: ExcelSettings): string {
  const byValue = new Map(values.map((mapped) => [mapped.value, mapped]))
  const formula = new FormulaBuilder(settings)
  for (const [index, token] of tokens.entries()) {
    // Uma quebra de linha dividiria a fórmula em várias células ao colar.
    if (token.type === 'space' || token.type === 'comment') {
      const isInsideParenthesis = tokens[index - 1]?.text === '(' || tokens[index + 1]?.text === ')'
      if (!isInsideParenthesis) formula.addSpace()
    }
    else {
      const mapped = token.type === 'value' ? byValue.get(token.value) : undefined
      if (mapped?.column && !mapped.hasInvalidColumn) formula.addValue(mapped)
      else formula.addText(token.text)
    }
  }
  return formula.toString()
}

const quote = (text: string) => `"${text.replaceAll('"', '""')}"`

class FormulaBuilder {
  private pieces: string[] = []
  private text = ''
  private separator: string
  private settings: ExcelSettings

  constructor(settings: ExcelSettings) {
    this.settings = settings
    this.separator = settings.separator === 'semicolon' ? ';' : ','
  }

  addSpace() {
    const isStart = !this.text && !this.pieces.length
    if (!isStart && !this.text.endsWith(' ')) this.text += ' '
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
  addValue({ value, column, treatment, digits }: MappedValue) {
    const cell = `${column}${value.cell?.row ?? this.settings.row}`
    const clean = (apostrophe: string) => this.call('SUBSTITUTE', cell, quote("'"), quote(apostrophe))
    if (treatment === 'text') this.addExpression(clean(this.settings.apostrophe === 'keep' ? "''" : ''))
    else if (treatment === 'code') {
      const zeros = quote('0'.repeat(Math.max(1, digits)))
      this.addExpression(this.call('TEXT', this.call('VALUE', clean('')), zeros))
    } else if (treatment === 'number') this.addExpression(this.call('SUBSTITUTE', cell, quote(','), quote('.')))
    else {
      // Sem TEXT(...;"yyyy-mm-dd"): as letras desse formato mudam com o idioma do Windows.
      const mark = ISO_DATE.exec(value.content)?.[1] ? `&${quote('-')}&` : '&'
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
