/** Lê as colunas, células e intervalos que a pessoa escreve. O Excel vai até XFD1048576. */

const MAX_ROW = 1048576

const isColumn = (name: string) => /^[A-Z]{1,3}$/.test(name) && (name.length < 3 || name <= 'XFD')

/** 0 = A, 25 = Z, 26 = AA. */
export function columnName(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26))
  return index < 26 ? letter : columnName(Math.floor(index / 26) - 1) + letter
}

const columnIndex = (name: string) => [...name].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0)

/** A = 1, XFD = 16384. 0 quando a coluna não existe. */
export function columnNumber(text: string): number {
  const name = text.trim().toUpperCase()
  return isColumn(name) ? columnIndex(name) : 0
}

export interface CellReference {
  cell: string
  /** Linha da célula. undefined quando ela não acompanha o arrasto, como em C$4. */
  row?: number
}

/** Coluna (C) ou célula (C4). O cifrão prende a coluna ou a linha, como no Excel. */
export function readReference(text: string, defaultRow: number): CellReference | undefined {
  const [, column, letters, fixed, digits] = /^(\$?([A-Z]{1,3}))(?:(\$?)([1-9]\d{0,6}))?$/.exec(text) ?? []
  const row = digits ? Number(digits) : defaultRow
  if (!column || !isColumn(letters) || row > MAX_ROW) return undefined
  return { cell: `${column}${fixed ?? ''}${row}`, row: fixed ? undefined : row }
}

export interface CellRange {
  /** Como a pessoa lê: A1:A100. */
  name: string
  /** Com cifrões, para não mudar quando a fórmula é copiada para outra célula. */
  reference: string
  /** Quantidade de células. */
  size: number
}

/** ATE também é uma coluna: só separa depois de um número. */
const RANGE_MARK = /[:-]|(?<=\d\s*)AT[ÉE]/

/** A1:A100, e também A1-A100 e "A1 até A100". */
export const looksLikeRange = (text: string) => RANGE_MARK.test(text)

export function readRange(text: string): CellRange | undefined {
  const corners = text
    .replace(/[\s$]/g, '')
    .split(RANGE_MARK)
    .map((corner) => /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(corner))
  const [first, last] = corners
  if (corners.length !== 2 || !first || !last) return undefined

  const [left, right] = [first[1], last[1]].toSorted((a, b) => columnIndex(a) - columnIndex(b))
  const [top, bottom] = [Number(first[2]), Number(last[2])].toSorted((a, b) => a - b)
  if (!isColumn(left) || !isColumn(right) || bottom > MAX_ROW) return undefined
  return {
    name: `${left}${top}:${right}${bottom}`,
    reference: `$${left}$${top}:$${right}$${bottom}`,
    size: (bottom - top + 1) * (columnIndex(right) - columnIndex(left) + 1),
  }
}
