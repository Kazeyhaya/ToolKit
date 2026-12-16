import { plural } from '../text'
import { isCnpj, isCpf } from '../xml/documents'

const LENGTH = 14

/** CNPJ com ou sem pontuação, solto no meio de um texto. Letras fazem parte do CNPJ alfanumérico. */
const CNPJ_IN_TEXT = /(?<![0-9A-Z])[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?\d{2}(?![0-9A-Z])/g

const onlyCode = (text: string) => text.toUpperCase().replace(/[^0-9A-Z]/g, '')

/** Primeiro CNPJ completo e válido do texto, sem pontuação. */
export function findCnpj(text: string): string | null {
  const candidates = (text.toUpperCase().match(CNPJ_IN_TEXT) ?? []).map(onlyCode)
  return [...candidates, onlyCode(text)].find(isCnpj) ?? null
}

export type CnpjReading = { ok: true; taxId: string } | { ok: false; message: string }

/** Lê o que foi digitado ou explica por que não é um CNPJ. */
export function readCnpj(text: string): CnpjReading {
  const found = findCnpj(text)
  if (found) return { ok: true, taxId: found }

  const code = onlyCode(text)
  if (!code) return { ok: false, message: 'Digite o CNPJ da empresa.' }
  if (isCpf(code)) return { ok: false, message: 'Isto é um CPF. A consulta funciona só com CNPJ.' }

  // O Excel apaga os zeros do começo.
  const padded = code.padStart(LENGTH, '0')
  if (code.length >= 8 && isCnpj(padded)) return { ok: true, taxId: padded }

  if (code.length !== LENGTH) {
    return {
      ok: false,
      message: `O CNPJ tem ${LENGTH} caracteres e aqui há ${plural(code.length, 'caractere', 'caracteres')}.`,
    }
  }
  return { ok: false, message: 'Os dígitos finais não conferem. Veja se algum número foi trocado.' }
}

export const formatCnpj = (cnpj: string) =>
  cnpj.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5')
