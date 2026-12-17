/** Dígitos verificadores de documentos e códigos da NF-e. */

/** Soma ponderada com pesos de 2 a 9, da direita para a esquerda. Letras valem o código ASCII menos 48. */
function weightedSum(text: string): number {
  let sum = 0
  for (let i = 0; i < text.length; i++) sum += (text.charCodeAt(text.length - 1 - i) - 48) * (2 + (i % 8))
  return sum
}

const mod11 = (text: string) => {
  const rest = weightedSum(text) % 11
  return String(rest < 2 ? 0 : 11 - rest)
}

/** Aceita o CNPJ alfanumérico: 12 letras ou números e 2 dígitos verificadores. */
export function isCnpj(cnpj: string): boolean {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || /^(.)\1+$/.test(cnpj)) return false
  return cnpj.slice(12) === cnpjDigits(cnpj.slice(0, 12))
}

/** Os dois dígitos verificadores dos 12 primeiros caracteres do CNPJ. */
export function cnpjDigits(base: string): string {
  const first = mod11(base)
  return first + mod11(base + first)
}

export function isCpf(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(.)\1+$/.test(cpf)) return false
  return cpf.slice(9) === cpfDigits(cpf.slice(0, 9))
}

/** Os dois dígitos verificadores dos 9 primeiros números do CPF. */
export function cpfDigits(base: string): string {
  const digit = (text: string) => {
    let sum = 0
    for (let i = 0; i < text.length; i++) sum += Number(text[i]) * (text.length + 1 - i)
    return String(((sum * 10) % 11) % 10)
  }
  const first = digit(base)
  return first + digit(base + first)
}

/** Dígito verificador dos 43 primeiros caracteres da chave de acesso. */
export const accessKeyDigit = (key: string) => mod11(key.slice(0, 43))

/** Código de barras GTIN de 8, 12, 13 ou 14 dígitos. */
export function isGtin(gtin: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(gtin)) return false
  let sum = 0
  for (let i = 0; i < gtin.length - 1; i++) sum += Number(gtin[gtin.length - 2 - i]) * (i % 2 ? 1 : 3)
  return Number(gtin.at(-1)) === (10 - (sum % 10)) % 10
}

/** Código do IBGE de cada UF. */
export const UF_CODES: Record<string, string> = {
  RO: '11', AC: '12', AM: '13', RR: '14', PA: '15', AP: '16', TO: '17',
  MA: '21', PI: '22', CE: '23', RN: '24', PB: '25', PE: '26', AL: '27', SE: '28', BA: '29',
  MG: '31', ES: '32', RJ: '33', SP: '35',
  PR: '41', SC: '42', RS: '43',
  MS: '50', MT: '51', GO: '52', DF: '53',
}
