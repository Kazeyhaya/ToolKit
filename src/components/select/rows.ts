/** Alterações nas listas de "Gerar SELECT". */

export const changeRow = <T extends { id: number }>(rows: T[], id: number, changes: Partial<T>): T[] =>
  rows.map((row) => (row.id === id ? { ...row, ...changes } : row))

/** Sempre sobra uma linha em branco, para ter onde escrever. */
export function removeRow<T extends { id: number }>(rows: T[], id: number, create: () => T): T[] {
  const others = rows.filter((row) => row.id !== id)
  return others.length ? others : [create()]
}
