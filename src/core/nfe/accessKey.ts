import { formatCnpj } from '../cnpj/cnpj'
import { accessKeyDigit, isCnpj, isCpf, UF_CODES } from '../xml/documents'

export const KEY_LENGTH = 44

/** O esquema da NF-e aceita letras só nos 12 primeiros caracteres do CNPJ. */
const KEY_PATTERN = /^\d{6}[0-9A-Z]{12}\d{26}$/

const UF_NAMES: Record<string, string> = {
  RO: 'Rondônia', AC: 'Acre', AM: 'Amazonas', RR: 'Roraima', PA: 'Pará', AP: 'Amapá', TO: 'Tocantins',
  MA: 'Maranhão', PI: 'Piauí', CE: 'Ceará', RN: 'Rio Grande do Norte', PB: 'Paraíba', PE: 'Pernambuco',
  AL: 'Alagoas', SE: 'Sergipe', BA: 'Bahia', MG: 'Minas Gerais', ES: 'Espírito Santo', RJ: 'Rio de Janeiro',
  SP: 'São Paulo', PR: 'Paraná', SC: 'Santa Catarina', RS: 'Rio Grande do Sul', MS: 'Mato Grosso do Sul',
  MT: 'Mato Grosso', GO: 'Goiás', DF: 'Distrito Federal',
}

const NFE_MODELS: Record<string, string> = { 55: 'NF-e', 65: 'NFC-e' }

/** Documentos que também têm chave de 44 dígitos, mas não são nota fiscal de produto. */
const OTHER_MODELS: Record<string, string> = {
  57: 'CT-e', 58: 'MDF-e', 59: 'CF-e SAT', 62: 'NFCom', 63: 'BP-e', 64: 'GTV-e', 66: 'NF3-e', 67: 'CT-e OS',
}

/** Tabela do campo tpEmis no esquema oficial da NF-e 4.00. */
const EMISSION_TYPES: Record<string, string> = {
  1: 'Normal',
  2: 'Contingência FS',
  3: 'Regime Especial NFF',
  4: 'Contingência DPEC',
  5: 'Contingência FSDA',
  6: 'Contingência SVC-AN',
  7: 'Contingência SVC-RS',
  9: 'Contingência off-line',
}

const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

export type KeyPartId =
  | 'uf'
  | 'year'
  | 'month'
  | 'issuer'
  | 'model'
  | 'series'
  | 'number'
  | 'emission'
  | 'code'
  | 'digit'

/** Um componente da chave, com o significado e o problema, se houver. */
export interface KeyPart {
  id: KeyPartId
  label: string
  /** Como está na chave. */
  value: string
  meaning: string
  problem?: string
}

export type KeyStatus = 'valid' | 'format' | 'digit' | 'invalid'

export const KEY_STATUS_LABELS: Record<KeyStatus, string> = {
  valid: 'Chave válida',
  format: 'Formato incorreto',
  digit: 'Dígito verificador incorreto',
  invalid: 'Chave inválida',
}

export interface KeyAnalysis {
  key: string
  status: KeyStatus
  /** Por que não é válida. Vazio quando está tudo certo. */
  reason: string
  /** Vazio quando o formato está errado: os campos ficariam deslocados. */
  parts: KeyPart[]
}

/** Tira o que separa os grupos. Letras ficam: podem ser de um CNPJ alfanumérico. */
export const cleanKey = (text: string) => text.toUpperCase().replace(/[^0-9A-Z]/g, '')

/** "35261211..." vira "3526 1211 ...", como aparece impresso no DANFE. */
export const groupKey = (key: string) => key.replace(/(.{4})(?=.)/g, '$1 ')

/** Posição de cada componente na chave. */
export const splitKey = (key: string): Record<KeyPartId, string> => ({
  uf: key.slice(0, 2),
  year: key.slice(2, 4),
  month: key.slice(4, 6),
  issuer: key.slice(6, 20),
  model: key.slice(20, 22),
  series: key.slice(22, 25),
  number: key.slice(25, 34),
  emission: key.slice(34, 35),
  code: key.slice(35, 43),
  digit: key.slice(43),
})

export const hasKeyFormat = (key: string) => KEY_PATTERN.test(key)
export const hasValidDigit = (key: string) => accessKeyDigit(key) === key[43]

export const formatCpf = (cpf: string) => cpf.replace(/^(.{3})(.{3})(.{3})(.{2})$/, '$1.$2.$3-$4')

/** Explica uma quantidade de dígitos diferente de 44. */
export function explainLength(length: number): string {
  const missing = KEY_LENGTH - length
  const has = `tem ${length} ${length === 1 ? 'dígito' : 'dígitos'}`
  if (missing > 0) return `${has}; ${missing === 1 ? 'falta' : 'faltam'} ${missing}`
  return `${has}; ${missing === -1 ? 'sobra' : 'sobram'} ${-missing}`
}

/** Lê uma chave já sem separadores. Não completa nem corrige nada. */
export function analyzeKey(key: string, today = new Date()): KeyAnalysis {
  if (key.length !== KEY_LENGTH) {
    return { key, status: 'format', reason: `A chave ${explainLength(key.length)}.`, parts: [] }
  }
  if (!hasKeyFormat(key)) {
    return {
      key,
      status: 'format',
      reason: 'Há letra onde só cabem números. Letras são aceitas apenas no CNPJ do emitente.',
      parts: [],
    }
  }

  const parts = readParts(key, today)
  const digit = parts.find(({ id }) => id === 'digit')!
  if (digit.problem) return { key, status: 'digit', reason: `${digit.problem} Algum número foi trocado.`, parts }

  const problems = parts.filter(({ problem }) => problem)
  return {
    key,
    status: problems.length ? 'invalid' : 'valid',
    reason: problems.map(({ label, problem }) => `${label}: ${problem}`).join(' '),
    parts,
  }
}

type PartBuilder = (id: KeyPartId, label: string, meaning: string, problem?: string | false) => KeyPart

function readParts(key: string, today: Date): KeyPart[] {
  const values = splitKey(key)
  const part: PartBuilder = (id, label, meaning, problem) => ({
    id,
    label,
    value: values[id],
    meaning,
    problem: problem || undefined,
  })

  const uf = Object.keys(UF_CODES).find((name) => UF_CODES[name] === values.uf)
  const model = NFE_MODELS[values.model]
  const other = OTHER_MODELS[values.model]
  const emission = EMISSION_TYPES[values.emission]
  const expectedDigit = accessKeyDigit(key)

  return [
    part('uf', 'UF', uf ? `${UF_NAMES[uf]} (${uf})` : 'Desconhecida', !uf && 'o código não é de nenhuma UF.'),
    ...readDate(values, today, part),
    readIssuer(values.issuer, part),
    part(
      'model',
      'Modelo',
      model ?? other ?? 'Desconhecido',
      !model && (other ? `é uma chave de ${other}, não de NF-e.` : 'o código não é de um documento com chave.'),
    ),
    part('series', 'Série', `Série ${Number(values.series)}`),
    part(
      'number',
      'Número da nota',
      Number(values.number).toLocaleString('pt-BR'),
      !Number(values.number) && 'não pode ser zero.',
    ),
    // Cada documento tem a própria tabela de emissão.
    other
      ? part('emission', 'Tipo de emissão', `Conforme a tabela de ${other}`)
      : part('emission', 'Tipo de emissão', emission ?? 'Desconhecido', !emission && 'o código não está na tabela oficial.'),
    part('code', 'Código numérico', 'Gerado pelo emissor (cNF)'),
    part(
      'digit',
      'Dígito verificador',
      values.digit === expectedDigit ? 'Confere' : `Deveria ser ${expectedDigit}`,
      values.digit !== expectedDigit && `O dígito verificador é ${values.digit}, mas o cálculo dá ${expectedDigit}.`,
    ),
  ]
}

function readDate(values: Record<KeyPartId, string>, today: Date, part: PartBuilder): KeyPart[] {
  const year = 2000 + Number(values.year)
  const month = Number(values.month)
  const name = MONTHS[month - 1]
  const isFutureYear = year > today.getFullYear()
  const isFutureMonth = year === today.getFullYear() && month > today.getMonth() + 1
  return [
    part('year', 'Ano', String(year), isFutureYear && 'a emissão está no futuro.'),
    part(
      'month',
      'Mês',
      name ?? 'Desconhecido',
      name ? isFutureMonth && 'a emissão está no futuro.' : 'o mês vai de 01 a 12.',
    ),
  ]
}

/** Produtor rural pode emitir com CPF, que ocupa o lugar do CNPJ com zeros à esquerda. */
function readIssuer(value: string, part: PartBuilder): KeyPart {
  const cpf = value.slice(3)
  if (!isCnpj(value) && value.startsWith('000') && isCpf(cpf)) {
    return part('issuer', 'CPF do emitente', formatCpf(cpf))
  }
  return part('issuer', 'CNPJ do emitente', formatCnpj(value), !isCnpj(value) && 'os dígitos finais não conferem.')
}
