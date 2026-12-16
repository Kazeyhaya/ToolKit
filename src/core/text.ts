/** Utilitários de texto e listas, sem regra de SQL. */

export const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString('pt-BR')} ${count === 1 ? one : many}`

/** Divide a lista em blocos. Tamanho 0 devolve um bloco único. */
export function chunk<T>(items: T[], size: number): T[][] {
  if (size <= 0 || items.length <= size) return [items]
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return chunks
}

/** Mostra os primeiros itens e resume o restante. */
export function sample(items: string[], limit = 4): string {
  const shown = items.slice(0, limit).join(', ')
  return items.length > limit ? `${shown} e mais ${items.length - limit}` : shown
}

/** Espaços invisíveis que o Excel e páginas da web trazem junto com os dados. */
const INVISIBLE_SPACE = /[\u00A0\u2007\u202F]/g
const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g

/** Troca espaços invisíveis por comuns, apaga os de largura zero e diz em que linhas estavam. */
export function cleanInvisible(text: string): { text: string; lines: number[] } {
  const lines: number[] = []
  const cleaned = splitLines(text).map((line, index) => {
    const result = line.replace(INVISIBLE_SPACE, ' ').replace(ZERO_WIDTH, '')
    if (result !== line) lines.push(index + 1)
    return result
  })
  return { text: cleaned.join('\n'), lines }
}

export const splitLines = (text: string) => text.split(/\r\n|\r|\n/)

/** Remove qualquer aspa nas pontas, inclusive as tipográficas. */
export const stripQuotes = (text: string) => text.replace(/^['"“”‘’`]+|['"“”‘’`]+$/g, '')

/** Remove as aspas só quando o texto inteiro está entre elas (preserva D'Ávila e 5"). */
export function stripMatchingQuotes(text: string): string {
  const match = /^(['"`])([\s\S]*)\1$/.exec(text)
  return match ? match[2] : text
}

/** Números que o Excel abreviou, ex.: 7,89E+12. Os dígitos originais já se perderam. */
const SCIENTIFIC = /(?<!\w)\d+(?:[.,]\d+)?E\+\d+(?!\w)/gi

export function extractScientific(line: string): { rest: string; found: string[] } {
  const found = line.match(SCIENTIFIC) ?? []
  return { rest: found.length ? line.replace(SCIENTIFIC, ' ') : line, found }
}

/** O primeiro item parece cabeçalho: não tem dígitos, enquanto todos os demais têm. */
export function looksLikeHeader(first: string, others: string[]): boolean {
  return /^\D+$/.test(first) && others.length > 0 && others.every((item) => /\d/.test(item))
}
