/**
 * "1234.5000" vira "1.234,50". Trabalha no texto, sem passar por número, para não
 * arredondar: o preço unitário pode ter 10 casas. O que não é decimal fica como veio.
 */
export function formatDecimal(text: string, minDecimals: number): string {
  const match = /^(-?)0*(\d+)(?:\.(\d+))?$/.exec(text.trim())
  if (!match) return text
  const [, sign, integer, decimals = ''] = match
  const grouped = integer.replace(/\B(?=(\d{3})+$)/g, '.')
  const kept = decimals.replace(/0+$/, '').padEnd(minDecimals, '0')
  return `${sign}${grouped}${kept && `,${kept}`}`
}

export function formatMoney(text: string): string {
  const value = formatDecimal(text, 2)
  return value && value !== text ? `R$ ${value}` : value
}
