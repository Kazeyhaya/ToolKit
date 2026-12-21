import type { CodeReading } from './checkCodes'

/**
 * Inscrição Estadual: o cálculo muda de estado para estado.
 * Regras do SINTEGRA, conferidas com as páginas das SEFAZ de GO, SP e PR.
 * Onde as fontes divergem, vale a mais aberta: um número válido nunca é recusado por um prefixo
 * que só uma das fontes exige (GO 15 e 20–29, MS 50, PA 75–79, DF 08).
 * O dígito certo só mostra que o número é bem formado: a situação do cadastro é na SEFAZ.
 */

export const UF_LIST = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SE',
  'SP',
  'TO',
]

const toDigits = (code: string) => [...code].map(Number)

/** Soma dos números multiplicados pelos pesos, da esquerda para a direita. */
const weighted = (digits: number[], weights: number[]) => weights.reduce((sum, weight, i) => sum + digits[i] * weight, 0)

/** A regra da maioria: resto 0 ou 1 dá 0; os outros, 11 menos o resto. */
const mod11 = (sum: number) => {
  const rest = sum % 11
  return rest < 2 ? 0 : 11 - rest
}

/** Pesos de 9 a 2 sobre os 8 primeiros números, e o dígito no fim. */
const simple9 = (code: string) => mod11(weighted(toDigits(code), [9, 8, 7, 6, 5, 4, 3, 2])) === Number(code[8])

/** AC e DF: dois dígitos. */
function twoDigits13(code: string) {
  const digits = toDigits(code)
  const first = mod11(weighted(digits, [4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]))
  const second = mod11(weighted([...digits.slice(0, 11), first], [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]))
  return first === digits[11] && second === digits[12]
}

function amapa(code: string) {
  const base = Number(code.slice(0, 8))
  const [p, d] = base <= 3017000 ? [5, 0] : base <= 3019022 ? [9, 1] : [0, 0]
  const t = 11 - ((p + weighted(toDigits(code), [9, 8, 7, 6, 5, 4, 3, 2])) % 11)
  return (t === 10 ? 0 : t === 11 ? d : t) === Number(code[8])
}

/** BA: o último dígito é calculado primeiro; módulo 10 ou 11 conforme o segundo número. */
function bahia(code: string) {
  const digits = toDigits(code)
  const modulus = [6, 7, 9].includes(digits[1]) ? 11 : 10
  const check = (sum: number) => {
    const rest = sum % modulus
    return modulus === 10 ? (rest === 0 ? 0 : 10 - rest) : rest < 2 ? 0 : 11 - rest
  }
  const second = check(weighted(digits, [8, 7, 6, 5, 4, 3, 2]))
  const first = check(weighted([...digits.slice(0, 7), second], [9, 8, 7, 6, 5, 4, 3, 2]))
  return first === digits[7] && second === digits[8]
}

function goias(code: string) {
  const base = Number(code.slice(0, 8))
  const rest = weighted(toDigits(code), [9, 8, 7, 6, 5, 4, 3, 2]) % 11
  const digit = Number(code[8])
  // Exceção publicada pela SEFAZ-GO: esta inscrição vale com 0 ou com 1.
  if (base === 11094402) return digit === 0 || digit === 1
  const expected = rest === 0 ? 0 : rest === 1 ? (base >= 10103105 && base <= 10119997 ? 1 : 0) : 11 - rest
  return expected === digit
}

/** MG: o primeiro dígito soma os algarismos dos produtos, com um zero inserido depois do município. */
function minas(code: string) {
  const digits = toDigits(code)
  const withZero = [...digits.slice(0, 3), 0, ...digits.slice(3, 11)]
  const sum = withZero.reduce((total, digit, i) => {
    const product = digit * (i % 2 === 0 ? 1 : 2)
    return total + Math.floor(product / 10) + (product % 10)
  }, 0)
  const first = (10 - (sum % 10)) % 10
  const second = mod11(weighted([...digits.slice(0, 11), first], [3, 2, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2]))
  return first === digits[11] && second === digits[12]
}

function parana(code: string) {
  const digits = toDigits(code)
  const first = mod11(weighted(digits, [3, 2, 7, 6, 5, 4, 3, 2]))
  const second = mod11(weighted([...digits.slice(0, 8), first], [4, 3, 2, 7, 6, 5, 4, 3, 2]))
  return first === digits[8] && second === digits[9]
}

/** PE: 9 números (eFisco) ou 14 (CACEPE, antigo), em que o resto 0 dá 1. */
function pernambuco(code: string) {
  const digits = toDigits(code)
  if (code.length === 9) {
    const first = mod11(weighted(digits, [8, 7, 6, 5, 4, 3, 2]))
    const second = mod11(weighted([...digits.slice(0, 7), first], [9, 8, 7, 6, 5, 4, 3, 2]))
    return first === digits[7] && second === digits[8]
  }
  const t = 11 - (weighted(digits, [5, 4, 3, 2, 1, 9, 8, 7, 6, 5, 4, 3, 2]) % 11)
  return (t > 9 ? t - 10 : t) === digits[13]
}

/** RO: no formato antigo, de 9 números, o município fica fora da conta. Resto 0 dá 1. */
function rondonia(code: string) {
  const digits = toDigits(code)
  const sum =
    code.length === 14 ? weighted(digits, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) : weighted(digits.slice(3), [6, 5, 4, 3, 2])
  const t = 11 - (sum % 11)
  return (t >= 10 ? t - 10 : t) === digits.at(-1)
}

/** RR: módulo 9, com pesos de 1 a 8. */
const roraima = (code: string) => weighted(toDigits(code), [1, 2, 3, 4, 5, 6, 7, 8]) % 9 === Number(code[8])

/** SP: o dígito é o último algarismo do resto da divisão por 11. Produtor rural começa com P. */
function saoPaulo(code: string) {
  const spDigit = (digits: number[], weights: number[]) => (weighted(digits, weights) % 11) % 10
  if (code.startsWith('P')) {
    const digits = toDigits(code.slice(1))
    return spDigit(digits, [1, 3, 4, 5, 6, 7, 8, 10]) === digits[8]
  }
  const digits = toDigits(code)
  return spDigit(digits, [1, 3, 4, 5, 6, 7, 8, 10]) === digits[8] && spDigit(digits, [3, 2, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === digits[11]
}

/** TO: com 11 números, o 3º e o 4º são o tipo da empresa e ficam fora da conta. */
function tocantins(code: string) {
  const digits = toDigits(code)
  const used = code.length === 11 ? [...digits.slice(0, 2), ...digits.slice(4, 10)] : digits.slice(0, 8)
  return mod11(weighted(used, [9, 8, 7, 6, 5, 4, 3, 2])) === digits.at(-1)
}

interface Rule {
  lengths: number[]
  /** Começo fixo, quando a fonte oficial exige um. */
  prefix?: RegExp
  prefixText?: string
  isValid: (code: string) => boolean
}

const RULES: Record<string, Rule> = {
  AC: { lengths: [13], prefix: /^01/, prefixText: '01', isValid: twoDigits13 },
  AL: { lengths: [9], prefix: /^24/, prefixText: '24', isValid: simple9 },
  AP: { lengths: [9], prefix: /^03/, prefixText: '03', isValid: amapa },
  AM: { lengths: [9], isValid: simple9 },
  // BA com 8 números é o de 9 com um zero na frente.
  BA: { lengths: [9], isValid: bahia },
  CE: { lengths: [9], isValid: simple9 },
  DF: { lengths: [13], prefix: /^0[78]/, prefixText: '07 ou 08', isValid: twoDigits13 },
  ES: { lengths: [9], isValid: simple9 },
  GO: { lengths: [9], prefix: /^(10|11|15|2\d)/, prefixText: '10, 11, 15 ou 20 a 29', isValid: goias },
  MA: { lengths: [9], prefix: /^12/, prefixText: '12', isValid: simple9 },
  // MT com 9 números é o de 11 com dois zeros na frente.
  MT: { lengths: [11], isValid: (code) => mod11(weighted(toDigits(code), [3, 2, 9, 8, 7, 6, 5, 4, 3, 2])) === Number(code[10]) },
  MS: { lengths: [9], prefix: /^(28|50)/, prefixText: '28 ou 50', isValid: simple9 },
  MG: { lengths: [13], isValid: minas },
  PA: { lengths: [9], prefix: /^(15|7[5-9])/, prefixText: '15 ou 75 a 79', isValid: simple9 },
  PB: { lengths: [9], isValid: simple9 },
  PR: { lengths: [10], isValid: parana },
  PE: { lengths: [9, 14], prefix: /^(\d{9}|18\d{12})$/, prefixText: '18, no formato antigo de 14 números', isValid: pernambuco },
  PI: { lengths: [9], isValid: simple9 },
  RJ: { lengths: [8], isValid: (code) => mod11(weighted(toDigits(code), [2, 7, 6, 5, 4, 3, 2])) === Number(code[7]) },
  RN: {
    lengths: [9, 10],
    prefix: /^20/,
    prefixText: '20',
    isValid: (code) =>
      mod11(weighted(toDigits(code), code.length === 9 ? [9, 8, 7, 6, 5, 4, 3, 2] : [10, 9, 8, 7, 6, 5, 4, 3, 2])) ===
      Number(code.at(-1)),
  },
  RS: { lengths: [10], isValid: (code) => mod11(weighted(toDigits(code), [2, 9, 8, 7, 6, 5, 4, 3, 2])) === Number(code[9]) },
  RO: { lengths: [9, 14], isValid: rondonia },
  RR: { lengths: [9], prefix: /^24/, prefixText: '24', isValid: roraima },
  SC: { lengths: [9], isValid: simple9 },
  SE: { lengths: [9], isValid: simple9 },
  SP: { lengths: [12, 13], prefix: /^(\d{12}|P0\d{11})$/, prefixText: 'P0, no produtor rural', isValid: saoPaulo },
  TO: {
    lengths: [9, 11],
    prefix: /^29(\d{7}|0[123]\d{7}|99\d{7})$/,
    prefixText: '29 (com 11 números, o tipo 01, 02, 03 ou 99)',
    isValid: tocantins,
  },
}

/** Formatos curtos que valem como o longo com zeros na frente. */
const SHORT: Record<string, Record<number, number>> = { BA: { 8: 9 }, MT: { 9: 11 } }

type Check = { ok: true; code: string } | { ok: false; reason: string }

function checkUf(uf: string, code: string): Check {
  const rule = RULES[uf]
  const full = SHORT[uf]?.[code.length] ? code.padStart(SHORT[uf][code.length], '0') : code
  const isRural = uf === 'SP' && full.startsWith('P')
  if (full.includes('P') && !isRural) return { ok: false, reason: 'só o produtor rural de SP tem letra na inscrição' }
  if (!rule.lengths.includes(full.length)) {
    const sizes = [...new Set([...rule.lengths, ...Object.keys(SHORT[uf] ?? {}).map(Number)])].toSorted((a, b) => a - b)
    return { ok: false, reason: `${code.length} números, mas a IE de ${uf} tem ${sizes.join(' ou ')}` }
  }
  if (rule.prefix && !rule.prefix.test(full)) return { ok: false, reason: `a IE de ${uf} começa com ${rule.prefixText}` }
  return rule.isValid(full) ? { ok: true, code: full } : { ok: false, reason: `o dígito não confere pela regra de ${uf}` }
}

export function readIe(text: string, uf: string): CodeReading {
  const code = text.toUpperCase().replace(/[\s.\-/]/g, '')
  if (/^ISENT[OA]$/.test(code)) return { ok: true, code, wasPadded: false, note: 'isento de inscrição' }
  if (!/^P?\d+$/.test(code))
    return { ok: false, code: text.trim(), reason: 'a inscrição só tem números (e o P do produtor rural de SP)' }

  if (!uf) {
    // Sem o estado, vale para os estados em que o número confere.
    const states = UF_LIST.filter((state) => checkUf(state, code).ok)
    if (!states.length) return { ok: false, code, reason: 'não confere pela regra de nenhum estado; informe a UF' }
    return { ok: true, code, wasPadded: false, note: `confere pela regra de ${states.join(', ')}` }
  }
  if (!RULES[uf]) return { ok: false, code, reason: `${uf} não é uma UF` }

  const result = checkUf(uf, code)
  if (result.ok) return { ok: true, code: result.code, wasPadded: false, note: uf }
  // O Excel apaga os zeros do começo: com o estado conhecido, tenta completar.
  for (const size of RULES[uf].lengths) {
    if (/^\d+$/.test(code) && code.length < size && size - code.length <= 3) {
      const padded = checkUf(uf, code.padStart(size, '0'))
      if (padded.ok) return { ok: true, code: padded.code, wasPadded: true, note: uf }
    }
  }
  return { ok: false, code, reason: result.reason }
}

/** Começo e tamanho das inscrições geradas em "Dados de teste", um formato atual de cada estado. */
const SAMPLES: Record<string, { prefix: string; length: number; checks: number[] }> = {
  AC: { prefix: '01', length: 13, checks: [11, 12] },
  AL: { prefix: '240', length: 9, checks: [8] },
  AP: { prefix: '0305', length: 9, checks: [8] },
  AM: { prefix: '04', length: 9, checks: [8] },
  BA: { prefix: '1', length: 9, checks: [7, 8] },
  CE: { prefix: '06', length: 9, checks: [8] },
  DF: { prefix: '07', length: 13, checks: [11, 12] },
  ES: { prefix: '08', length: 9, checks: [8] },
  GO: { prefix: '10', length: 9, checks: [8] },
  MA: { prefix: '12', length: 9, checks: [8] },
  MT: { prefix: '0013', length: 11, checks: [10] },
  MS: { prefix: '28', length: 9, checks: [8] },
  MG: { prefix: '', length: 13, checks: [11, 12] },
  PA: { prefix: '15', length: 9, checks: [8] },
  PB: { prefix: '16', length: 9, checks: [8] },
  PR: { prefix: '', length: 10, checks: [8, 9] },
  PE: { prefix: '0', length: 9, checks: [7, 8] },
  PI: { prefix: '19', length: 9, checks: [8] },
  RJ: { prefix: '7', length: 8, checks: [7] },
  RN: { prefix: '20', length: 9, checks: [8] },
  RS: { prefix: '', length: 10, checks: [9] },
  RO: { prefix: '00000', length: 14, checks: [13] },
  RR: { prefix: '24', length: 9, checks: [8] },
  SC: { prefix: '25', length: 9, checks: [8] },
  SE: { prefix: '27', length: 9, checks: [8] },
  SP: { prefix: '', length: 12, checks: [8, 11] },
  TO: { prefix: '29', length: 9, checks: [8] },
}

/**
 * Uma inscrição válida para o estado, com números sorteados por quem chama.
 * Os dígitos são achados testando as combinações: no máximo 100, por causa dos estados com dois dígitos.
 */
export function generateIe(uf: string, randomDigits: (count: number) => string): string {
  const { prefix, length, checks } = SAMPLES[uf]
  for (;;) {
    const base = [...(prefix + randomDigits(length - prefix.length))]
    for (let n = 0; n < 10 ** checks.length; n++) {
      const tried = [...base]
      checks.forEach((position, i) => (tried[position] = String(Math.floor(n / 10 ** (checks.length - 1 - i)) % 10)))
      const code = tried.join('')
      if (RULES[uf].isValid(code) && checkUf(uf, code).ok) return code
    }
    // Raro: nenhuma combinação serve para esta base (como em BA, módulo 10). Sorteia outra.
  }
}
