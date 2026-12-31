/**
 * Limpeza de valores vindos da planilha, do jeito que o iCompany espera.
 * Portado do app de referência (rtc-normalizador).
 */

const ACENTOS: Record<string, string> = {
  á: 'a',
  à: 'a',
  ã: 'a',
  â: 'a',
  ä: 'a',
  é: 'e',
  è: 'e',
  ê: 'e',
  ë: 'e',
  í: 'i',
  ì: 'i',
  î: 'i',
  ï: 'i',
  ó: 'o',
  ò: 'o',
  õ: 'o',
  ô: 'o',
  ö: 'o',
  ú: 'u',
  ù: 'u',
  û: 'u',
  ü: 'u',
  ç: 'c',
  ñ: 'n',
  º: 'o',
  ª: 'a',
}

/** Cabeçalho comparável: minúsculo, sem acento, só letras e números ("Aliq Ref IBS (%)" -> "aliqrefibs"). */
export function chave(valor: unknown): string {
  return texto(valor)
    .toLowerCase()
    .replace(/[\u0080-\uffff]/g, (c) => ACENTOS[c] ?? '')
    .replace(/[^a-z0-9]+/g, '')
}

export function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return ''
  if (typeof valor === 'number') return Number.isInteger(valor) ? String(valor) : String(Number(valor.toFixed(10)))
  return String(valor)
    .replace(/\u00a0/g, ' ')
    .trim()
}

export function digitos(valor: unknown): string {
  return texto(valor).replace(/\D+/g, '')
}

/** Só dígitos, com zeros à esquerda (o Excel transforma "000001" em 1). Vazio continua vazio. */
export function codigo(valor: unknown, tamanho: number): string {
  const d = digitos(valor)
  return d === '' ? '' : d.padStart(tamanho, '0')
}

/**
 * Número de uma célula: aceita número, "0,9", "0.9", "60%", "1.234,5". Vazio ou só traço = null.
 * Devolve NaN quando o texto não é número.
 */
export function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null
  if (typeof valor === 'number') return valor
  let s = texto(valor).replace(/%/g, '').replace(/\s+/g, '')
  if (/^[-–—]*$/.test(s)) return null
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (/^-?\d+,\d+$/.test(s)) {
    s = s.replace(',', '.')
  }
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN
}

export function arredondar(n: number, casas = 4): number {
  const f = 10 ** casas
  return Math.round(n * f) / f
}
