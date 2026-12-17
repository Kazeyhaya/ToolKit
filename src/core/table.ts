import { plural, sample } from './text'
import type { Issue } from './types'

/** Escrita de linhas e colunas: para colar no Excel ou em CSV. */

export interface Table {
  header: string[]
  rows: string[][]
}

/** O Excel separa as colunas pelo Tab, então uma célula não pode ter Tab nem quebra de linha. */
const oneLine = (text: string) => text.replace(/\s*[\t\r\n]+\s*/g, ' ')

/** O Excel trata aspas no começo da célula como delimitador. */
const protectQuotes = (text: string) => (text.startsWith('"') ? `"${text.replaceAll('"', '""')}"` : text)

/** O que o Excel altera: zeros à esquerda, mais de 15 dígitos, "1.5" e textos que parecem fórmula. */
function isRisky(text: string): boolean {
  if (/^0\d+$/.test(text) || /^\d+\.\d+$/.test(text) || /^(?:[=+@]|-(?![\d\s]|$))./.test(text)) return true
  return /^-?\d[\d.,]*$/.test(text) && text.replace(/\D/g, '').length > 15
}

/** Texto para colar no Excel e os cuidados antes de colar. */
export function writeForExcel({ header, rows }: Table): { text: string; issues: Issue[] } {
  const risky = header.filter((_, column) => rows.some((row) => isRisky(row[column] ?? '')))
  let joined = 0
  const clean = (cell: string) => {
    const line = oneLine(cell)
    if (line !== cell) joined++
    return protectQuotes(line)
  }
  const text = [header, ...rows].map((row) => row.map(clean).join('\t')).join('\n')

  const issues: Issue[] = []
  if (risky.length) {
    issues.push({
      level: 'warning',
      message: `Antes de colar, deixe estas colunas no formato Texto, ou o Excel muda zeros à esquerda e números longos: ${sample(risky)}.`,
    })
  }
  if (joined) {
    const cells = plural(joined, 'célula tinha', 'células tinham')
    issues.push({ level: 'info', message: `${cells} quebra de linha ou Tab. Troquei por espaço.` })
  }
  return { text, issues }
}

/** Aspas só onde o separador, aspas ou espaços nas pontas confundiriam a leitura. */
export function writeCsv(rows: string[][], separator: string, quoteAll = false): string {
  const write = (cell: string) =>
    quoteAll || cell.includes(separator) || /["\r\n]|^\s|\s$/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell
  return rows.map((row) => row.map(write).join(separator)).join('\n')
}

/** Troca uma tabela separada por Tab pelo CSV que o Excel em português abre em colunas. */
export const tabsToCsv = (text: string): string =>
  writeCsv(text.split('\n').map((line) => line.split('\t')), SEPARATORS.semicolon.char)

export type Separator = 'semicolon' | 'comma' | 'tab' | 'pipe'

export const SEPARATORS: Record<Separator, { char: string; name: string }> = {
  semicolon: { char: ';', name: 'ponto e vírgula' },
  comma: { char: ',', name: 'vírgula' },
  tab: { char: '\t', name: 'Tab' },
  pipe: { char: '|', name: 'barra vertical' },
}
