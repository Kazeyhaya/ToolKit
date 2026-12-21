/**
 * Código de barras GTIN (EAN-8, UPC-A, EAN-13 e GTIN-14), o cEAN da NF-e.
 * O dígito é o mesmo em todos os tamanhos: pesos 3 e 1 alternados, da direita para a esquerda.
 * Por isso os zeros à esquerda que o Excel apaga não mudam a conta.
 */

export const GTIN_LENGTHS = [8, 12, 13, 14]

/** Dígito verificador para o código sem ele. */
export function gtinDigit(base: string): number {
  let sum = 0
  for (let i = 0; i < base.length; i++) {
    const digit = Number(base[base.length - 1 - i])
    sum += digit * (i % 2 === 0 ? 3 : 1)
  }
  return (10 - (sum % 10)) % 10
}

export const isGtin = (code: string) =>
  /^\d+$/.test(code) && GTIN_LENGTHS.includes(code.length) && gtinDigit(code.slice(0, -1)) === Number(code.at(-1))

export type GtinReading =
  | { ok: true; code: string; wasPadded: boolean; note?: string }
  | { ok: false; code: string; reason: string }

/** Na NF-e, produto sem código de barras leva o texto "SEM GTIN". */
export const NO_GTIN = 'SEM GTIN'

export function readGtin(text: string): GtinReading {
  const trimmed = text.trim()
  if (trimmed.toUpperCase() === NO_GTIN) return { ok: true, code: NO_GTIN, wasPadded: false, note: 'produto sem código de barras' }
  // 7,89123E+12: o Excel mostrou em notação científica e guardou só os primeiros dígitos.
  if (/^\d+([.,]\d+)?e\+?\d+$/i.test(trimmed)) {
    return { ok: false, code: trimmed, reason: 'o Excel mostrou em notação científica e perdeu os últimos dígitos; formate a coluna como Texto' }
  }
  const code = trimmed.replace(/[\s.-]/g, '')
  if (!/^\d+$/.test(code)) return { ok: false, code: trimmed, reason: 'código de barras só tem números' }
  if (code.length < 8 || code.length > 14) {
    return { ok: false, code, reason: `${code.length} números, mas o código de barras tem 8, 12, 13 ou 14` }
  }
  // 9 a 11 números: um EAN-13 ou UPC sem os zeros do começo.
  const full = GTIN_LENGTHS.includes(code.length) ? code : code.padStart(code.length < 12 ? 12 : 13, '0')
  if (!isGtin(full)) return { ok: false, code, reason: 'o último dígito do código de barras não confere' }
  return { ok: true, code: full, wasPadded: full !== code, note: noteOf(full) }
}

/** Prefixos da GS1 que pedem atenção na nota. */
function noteOf(code: string): string | undefined {
  if (/^0*$/.test(code.slice(0, -1))) return 'todos os números zerados'
  // No GTIN-14, o primeiro número indica a embalagem; o prefixo da empresa vem depois.
  const prefix = code.length === 14 ? code.slice(1) : code.padStart(13, '0')
  if (/^(02|2)/.test(prefix)) return 'prefixo 2: código de uso interno da loja; na NF-e use SEM GTIN'
  if (/^(789|790)/.test(prefix)) return 'Brasil'
  return undefined
}
