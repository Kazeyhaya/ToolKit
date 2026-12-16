import type { DecimalMark } from '../settings'

/** Conversão de valores colados para o formato do SQL. Devolvem null quando inválidos. */

const NUMBER_PATTERNS: Record<DecimalMark, RegExp> = {
  comma: /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/,
  dot: /^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/,
}

/** "1.234,56" (vírgula) ou "1,234.56" (ponto) viram "1234.56". */
export function parseNumber(text: string, decimal: DecimalMark): string | null {
  const value = text.replace(/^R\$/, '').trim()
  if (!NUMBER_PATTERNS[decimal].test(value)) return null
  return decimal === 'comma'
    ? value.replaceAll('.', '').replace(',', '.')
    : value.replaceAll(',', '')
}

/** "31/12/2025" ou "2025-12-31" viram "2025-12-31". Datas inexistentes são recusadas. */
export function parseDate(text: string): string | null {
  const brazilian = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text)
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const parts = iso ? iso.slice(1) : brazilian?.slice(1).reverse()
  if (!parts) return null

  const [year, month, day] = parts
  const result = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(`${result}T00:00:00Z`)
  const exists = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(result)
  return exists ? result : null
}

export const isNcm = (text: string) => /^\d{4}\.\d{2}\.\d{2}$/.test(text) || /^\d{8}$/.test(text)

export function formatNcm(ncm: string, dots: boolean): string {
  const digits = ncm.replaceAll('.', '')
  return dots ? `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6)}` : digits
}
