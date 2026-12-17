/** Dados da visualização em grade: o que a planilha vai mostrar, célula por célula. */

export interface GridColumn {
  name: string
  kind: 'text' | 'number' | 'date'
  /** Como o Excel mostra o valor, ex.: 1234.5 como 1.234,50. Sem isto, aparece como está. */
  show?: (text: string) => string
}

export interface Grid {
  columns: GridColumn[]
  /** Sem cabeçalho, os dados começam na linha 1 da planilha. */
  hasHeader: boolean
  rows: string[][]
}

/** Lê de volta o texto com Tab que vai para o Excel: a grade mostra o mesmo que será colado. */
export function readTabs(text: string, hasHeader: boolean): Grid | undefined {
  if (!text) return undefined
  const rows = text.split('\n').map((line) => line.split('\t').map(unprotect))
  const header = hasHeader ? rows.shift()! : []
  const width = Math.max(header.length, rows.reduce((longest, row) => Math.max(longest, row.length), 0))
  return {
    columns: Array.from({ length: width }, (_, index) => ({ name: header[index] ?? '', kind: 'text' })),
    hasHeader,
    rows,
  }
}

/** Desfaz as aspas que protegem uma célula começada por aspas, como o Excel faz ao colar. */
const unprotect = (cell: string) =>
  cell.length > 1 && cell.startsWith('"') && cell.endsWith('"') ? cell.slice(1, -1).replaceAll('""', '"') : cell

/** Tirar acentos é lento: só vale quando há algum. */
const simplify = (text: string) =>
  (/[^\p{ASCII}]/u.test(text) ? text.normalize('NFD').replace(/\p{M}/gu, '') : text).toLowerCase()

/** Entre as células, para a busca não achar o fim de uma junto do começo da outra. */
const CELL_END = '\u0000'

/** O texto de cada linha, pronto para a busca, com os valores também como o Excel mostra. */
export function indexRows({ columns, rows }: Grid): string[] {
  const formatted = columns.flatMap(({ show }, column) => (show ? { show, column } : []))
  return rows.map((row) =>
    simplify([...row, ...formatted.map(({ show, column }) => show(row[column] ?? ''))].join(CELL_END)),
  )
}

/** Posições das linhas com o texto procurado, sem diferenciar acentos e maiúsculas. */
export function searchRows(index: string[], query: string): number[] {
  const wanted = simplify(query.trim())
  return index.flatMap((line, position) => (line.includes(wanted) ? position : []))
}

const MIN_WIDTH = 5
const MAX_WIDTH = 40

/** Quanto as letras maiúsculas ocupam a mais. */
const WIDE = 1.2

export const textWidth = (text: string) => text.length * (/\p{Lu}{3}/u.test(text) ? WIDE : 1)

/** Largura de cada coluna, em caracteres. O que passa do limite é cortado na tela, não no arquivo. */
export const measureGrid = ({ columns, rows }: Grid): number[] =>
  columns.map(({ name, show }, index) => {
    const longest = rows.reduce((longest, row) => {
      const cell = row[index] ?? ''
      return cell.length * WIDE > longest ? Math.max(longest, textWidth(cell)) : longest
    }, 0)
    // O valor formatado ganha pontos de milhar ou casas decimais. O nome é em negrito, mais largo.
    const width = Math.ceil(Math.max(MIN_WIDTH, longest + (show ? 3 : 0), textWidth(name) * 1.1 + 1))
    return Math.min(MAX_WIDTH, width)
  })
