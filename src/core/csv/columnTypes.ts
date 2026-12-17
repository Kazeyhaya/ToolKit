/** Descobre o que é número e o que é data em cada coluna. Na dúvida, fica texto: nada se perde. */

/** Como ler os números: descobrir, decimal com vírgula, decimal com ponto, ou deixar tudo como texto. */
export type NumberStyle = 'auto' | 'comma' | 'dot' | 'text'

/** O que vai para a célula. O Excel guarda datas como número de dias. */
export interface ColumnType {
  kind: 'text' | 'number' | 'date'
  /** Formato do Excel, ex.: "#,##0.00". Só em números e datas. */
  format?: string
  read: (text: string) => string | number
  /** Como o Excel mostra o valor. Só em números e datas. */
  show?: (text: string) => string
  /** "1.234" pode ser mil ou um e pouco, e o resto do arquivo não esclarece. */
  isAmbiguous?: boolean
}

const TEXT: ColumnType = { kind: 'text', read: (text) => text }

/** Números sem zeros à esquerda: 1.234,50 e 1234.50. */
const COMMA_DECIMAL = /^-?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:\.\d{3})+)(?:,\d+)?$/
const DOT_DECIMAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/
/** O Excel e o JavaScript só guardam 15 dígitos com segurança. */
const MAX_DIGITS = 15

type Decimal = 'comma' | 'dot'

/**
 * A coluna inteira decide: um código como 00389 mantém todos os outros como texto.
 * Devolve "ambiguous" quando 1.234 pode ser mil ou um e pouco.
 */
function decimalOf(cells: string[]): Decimal | 'integer' | 'ambiguous' | null {
  const filled = cells.filter(Boolean)
  if (!filled.length || filled.some((cell) => cell.replace(/\D/g, '').length > MAX_DIGITS)) return null
  const isComma = filled.every((cell) => COMMA_DECIMAL.test(cell))
  const isDot = filled.every((cell) => DOT_DECIMAL.test(cell))
  if (isComma && isDot) return filled.some((cell) => cell.includes('.')) ? 'ambiguous' : 'integer'
  return isDot ? 'dot' : isComma ? 'comma' : null
}

/** Escreve o número com ponto no decimal e sem separador de milhar. */
const normalize = (text: string, decimal: Decimal) =>
  decimal === 'comma' ? text.replaceAll('.', '').replace(',', '.') : text

/** Como ler os números de uma coluna, ou null para deixá-la como texto. */
export function numberReader(cells: string[]): ((text: string) => string) | null {
  const decimal = decimalOf(cells)
  if (!decimal || decimal === 'ambiguous') return null
  return (text) => normalize(text, decimal === 'comma' ? 'comma' : 'dot')
}

/* ---------- Colunas da planilha ---------- */

/**
 * Nomes de colunas que são código, mesmo quando só têm algarismos. Somar um CNPJ não faz
 * sentido, e o próximo arquivo pode ter um código com zero à esquerda.
 */
const CODE_NAME =
  /^(?:co?d|cst|ean|cep$|ie$|rg$|uf$)|cnpj|cpf|cgc|ncm|cfop|csosn|cest$|gtin|barras?$|chave|fone|celular|classtrib/

function isCodeName(name: string): boolean {
  const words = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/)
  return words.some((word) => CODE_NAME.test(word))
}

export function detectColumns(names: string[], rows: string[][], style: NumberStyle): ColumnType[] {
  if (style === 'text') return names.map(() => TEXT)
  const columns = names.map((name, index) => {
    const cells = rows.map((row) => row[index])
    return { name, cells, decimal: decimalOf(cells) }
  })

  // Um arquivo usa um decimal só: 10.50 em uma coluna explica o 1.234 da outra.
  const used = new Set(columns.map(({ decimal }) => decimal).filter((decimal) => decimal === 'comma' || decimal === 'dot'))
  const main = style !== 'auto' ? style : used.size === 1 ? [...used][0] : null

  return columns.map(({ name, cells, decimal }): ColumnType => {
    if (!decimal) return detectDates(cells) ?? TEXT
    if (decimal === 'integer') return isCodeName(name) ? TEXT : numberColumn(cells, 'dot')
    if (decimal === 'ambiguous') return main ? numberColumn(cells, main) : { ...TEXT, isAmbiguous: true }
    return style === 'auto' || style === decimal ? numberColumn(cells, decimal) : TEXT
  })
}

function numberColumn(cells: string[], decimal: Decimal): ColumnType {
  let places = 0
  let hasDecimals = false
  let hasThousands = false
  for (const cell of cells) {
    const [, fraction] = normalize(cell, decimal).split('.')
    hasDecimals ||= fraction !== undefined
    places = Math.max(places, (fraction ?? '').replace(/0+$/, '').length)
    hasThousands ||= decimal === 'comma' && cell.includes('.')
  }
  const format = hasDecimals ? `#,##0.${'0'.repeat(Math.max(2, places))}` : hasThousands ? '#,##0' : '0'
  const digits = hasDecimals ? Math.max(2, places) : 0
  const writer = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: format !== '0',
  })
  const read = (text: string) => (text ? Number(normalize(text, decimal)) : '')
  return {
    kind: 'number',
    format,
    read,
    show: (text) => {
      const value = read(text)
      return value === '' ? '' : writer.format(value)
    },
  }
}

/* ---------- Datas ---------- */

const TIME = String.raw`(?:[ T](?<hour>\d\d):(?<minute>\d\d)(?::(?<second>\d\d)(?:[.,](?<fraction>\d{1,9}))?)?)?`
const DATES = [
  new RegExp(String.raw`^(?<year>\d{4})-(?<month>\d\d)-(?<day>\d\d)${TIME}$`),
  new RegExp(String.raw`^(?<day>\d\d)/(?<month>\d\d)/(?<year>\d{4})${TIME}$`),
]
const DAY = 86_400_000
const EXCEL_START = Date.UTC(1899, 11, 30)
/** 01/03/1900: antes disso, o Excel conta os dias errado ou nem aceita a data. */
const FIRST_SAFE_DAY = 61

/** Dias desde o início do calendário do Excel, ou null se a data não existe. */
function readDate(text: string, pattern: RegExp): number | null {
  const parts = pattern.exec(text)?.groups
  if (!parts) return null
  const [year, month, day, hour, minute, second] = ['year', 'month', 'day', 'hour', 'minute', 'second'].map((part) =>
    Number(parts[part] ?? 0),
  )
  const fraction = (parts.fraction ?? '').replace(/0+$/, '')
  // O Excel guarda até milésimos de segundo: com mais que isso, o texto é o único fiel.
  if (hour > 23 || minute > 59 || second > 59 || fraction.length > 3) return null
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  const time = (hour * 3600 + minute * 60 + second) * 1000 + Number(fraction.padEnd(3, '0'))
  return (date.getTime() - EXCEL_START + time) / DAY
}

function writeDate(day: number, hasTime: boolean, hasFraction: boolean): string {
  const [date, time] = new Date(EXCEL_START + Math.round(day * DAY)).toISOString().split('T')
  const written = date.split('-').toReversed().join('/')
  if (!hasTime) return written
  return `${written} ${time.slice(0, 8)}${hasFraction ? `,${time.slice(9, 12)}` : ''}`
}

/** 2026-12-17, 17/12/2026, com ou sem hora. Todas as células preenchidas precisam ser data. */
function detectDates(cells: string[]): ColumnType | null {
  const filled = cells.filter(Boolean)
  if (!filled.length) return null
  for (const pattern of DATES) {
    const days = filled.map((cell) => readDate(cell, pattern))
    if (days.some((day) => day === null)) continue
    // Todas à meia-noite: o banco guarda data e hora, mas só a data interessa.
    const hasTime = days.some((day) => !Number.isInteger(day))
    // Sem mostrar os milésimos, o Excel arredonda: 23:59:59.999 apareceria como o dia seguinte.
    const hasFraction = filled.some((cell) => /[.,]\d*[1-9]\d*$/.test(cell))
    const read = (text: string) => {
      const day = text ? readDate(text, pattern) : null
      return day !== null && day >= FIRST_SAFE_DAY ? day : text
    }
    return {
      kind: 'date',
      format: `dd/mm/yyyy${hasTime ? ' hh:mm:ss' : ''}${hasFraction ? '.000' : ''}`,
      read,
      show: (text) => {
        const day = read(text)
        return typeof day === 'number' ? writeDate(day, hasTime, hasFraction) : day
      },
    }
  }
  return null
}
