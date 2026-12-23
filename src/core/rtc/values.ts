/**
 * Limpeza dos valores que vêm da planilha do cliente, do jeito que o iCompany espera:
 * números no padrão brasileiro, códigos com os zeros à esquerda e alíquotas com 4 casas.
 */

/** Lê um número aceitando vírgula decimal e ponto de milhar. Devolve null quando não há número. */
export function parseNumber(raw: string): number | null {
  const text = raw.replace(/%/g, '').replace(/\s/g, '').trim()
  if (!text) return null
  const hasComma = text.includes(',')
  const hasDot = text.includes('.')
  // "1.234,56" → tira o ponto de milhar e troca a vírgula; "10,5" → troca a vírgula.
  const normalized = hasComma && hasDot ? text.replace(/\./g, '').replace(',', '.') : hasComma ? text.replace(',', '.') : text
  const number = Number(normalized)
  return Number.isFinite(number) ? number : null
}

/** Só os dígitos, preservando os zeros à esquerda. */
export const onlyDigits = (raw: string) => raw.replace(/\D/g, '')

/** Completa com zeros à esquerda até o tamanho; não corta o que já é maior. */
export const padCode = (digits: string, size: number) => (digits.length < size ? digits.padStart(size, '0') : digits)

/** NCM com 8 dígitos: o de 7 ganha um zero à esquerda (o resto fica como veio). */
export function cleanNcm(raw: string): string {
  const digits = onlyDigits(raw)
  return digits.length === 7 ? '0' + digits : digits
}

/** Alíquota como o iCompany guarda: decimal com 4 casas (0,9 vira "0.9000"). Vazio quando não há número. */
export function formatRate(value: number | null): string {
  return value === null ? '' : value.toFixed(4)
}
