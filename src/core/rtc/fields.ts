/**
 * Os campos do modelo de importação da tributação IBS/CBS/IS do iCompany e o
 * reconhecimento automático das colunas da planilha do cliente pelo nome do cabeçalho.
 */

import { parseNumber } from './values'

export type FieldKey =
  | 'codigoProduto'
  | 'descricaoProduto'
  | 'ncm'
  | 'cstIbsCbs'
  | 'cClassTrib'
  | 'descricaoRegra'
  | 'cbsAliq'
  | 'cbsReduc'
  | 'cbsDif'
  | 'ibsUfAliq'
  | 'ibsMunAliq'
  | 'ibsUfReduc'
  | 'ibsMunReduc'
  | 'ibsDif'
  | 'isCst'
  | 'isClassTrib'
  | 'isAliq'

export type FieldGroup = 'Produto' | 'Classificação' | 'CBS' | 'IBS' | 'Imposto Seletivo'

export interface RtcField {
  key: FieldKey
  label: string
  group: FieldGroup
  required: boolean
  /** Alíquotas e reduções são percentuais, candidatas ao ×100 quando vêm como fração. */
  percent: boolean
  /** Nomes de cabeçalho que indicam este campo, do mais específico ao mais genérico. */
  aliases: string[]
}

export const FIELDS: RtcField[] = [
  { key: 'codigoProduto', label: 'Código do produto', group: 'Produto', required: false, percent: false, aliases: ['codigo do produto', 'codigo produto', 'cod prod', 'codprod', 'codigo', 'cod'] },
  { key: 'descricaoProduto', label: 'Descrição do produto', group: 'Produto', required: false, percent: false, aliases: ['descricao do produto', 'descricao produto', 'descricao', 'desc produto', 'produto'] },
  { key: 'ncm', label: 'NCM', group: 'Classificação', required: true, percent: false, aliases: ['ncm'] },
  { key: 'cstIbsCbs', label: 'CST IBS/CBS', group: 'Classificação', required: true, percent: false, aliases: ['cst ibs cbs', 'cst ibscbs', 'cst ibs', 'cst cbs', 'cst'] },
  { key: 'cClassTrib', label: 'cClassTrib', group: 'Classificação', required: true, percent: false, aliases: ['cclasstrib', 'classtrib', 'class trib', 'classificacao tributaria', 'codigo de classificacao tributaria'] },
  { key: 'descricaoRegra', label: 'Descrição da regra', group: 'Classificação', required: false, percent: false, aliases: ['descricao da regra', 'descricao regra', 'nome da regra', 'regra'] },
  { key: 'cbsAliq', label: 'CBS alíquota %', group: 'CBS', required: true, percent: true, aliases: ['cbs aliquota', 'aliquota cbs', 'aliq cbs', 'cbs aliq', 'cbs'] },
  { key: 'cbsReduc', label: 'CBS redução %', group: 'CBS', required: false, percent: true, aliases: ['cbs reducao', 'reducao cbs', 'reduc cbs', 'cbs reduc', 'reducao base cbs'] },
  { key: 'cbsDif', label: 'CBS diferimento %', group: 'CBS', required: false, percent: true, aliases: ['cbs diferimento', 'diferimento cbs', 'cbs dif', 'dif cbs'] },
  { key: 'ibsUfAliq', label: 'IBS UF alíquota %', group: 'IBS', required: true, percent: true, aliases: ['ibs uf aliquota', 'aliquota ibs uf', 'ibs uf aliq', 'ibs estadual', 'ibs uf'] },
  { key: 'ibsMunAliq', label: 'IBS Mun alíquota %', group: 'IBS', required: false, percent: true, aliases: ['ibs mun aliquota', 'aliquota ibs mun', 'ibs mun aliq', 'ibs municipal', 'ibs mun'] },
  { key: 'ibsUfReduc', label: 'IBS UF redução %', group: 'IBS', required: false, percent: true, aliases: ['ibs uf reducao', 'reducao ibs uf', 'ibs uf reduc'] },
  { key: 'ibsMunReduc', label: 'IBS Mun redução %', group: 'IBS', required: false, percent: true, aliases: ['ibs mun reducao', 'reducao ibs mun', 'ibs mun reduc', 'ibs municipal reducao'] },
  { key: 'ibsDif', label: 'IBS diferimento %', group: 'IBS', required: false, percent: true, aliases: ['ibs diferimento', 'diferimento ibs', 'ibs dif', 'dif ibs'] },
  { key: 'isCst', label: 'IS – CST', group: 'Imposto Seletivo', required: false, percent: false, aliases: ['is cst', 'cst is', 'cst seletivo', 'imposto seletivo cst'] },
  { key: 'isClassTrib', label: 'IS – cClassTrib', group: 'Imposto Seletivo', required: false, percent: false, aliases: ['is cclasstrib', 'is classtrib', 'cclasstrib is', 'classtrib seletivo'] },
  { key: 'isAliq', label: 'IS alíquota %', group: 'Imposto Seletivo', required: false, percent: true, aliases: ['is aliquota', 'aliquota is', 'is aliq', 'imposto seletivo aliquota', 'aliquota seletivo'] },
]

export const FIELD_BY_KEY: Record<FieldKey, RtcField> = Object.fromEntries(FIELDS.map((field) => [field.key, field])) as Record<
  FieldKey,
  RtcField
>

/** De onde sai o valor de um campo: nenhum, um valor fixo para todas as linhas, ou uma coluna. */
export type FieldSource = { kind: 'none' } | { kind: 'fixed'; value: string } | { kind: 'column'; index: number }

export type Mapping = Record<FieldKey, FieldSource>

/** Deixa o cabeçalho comparável: sem acento, sem maiúscula e com só um espaço entre as palavras. */
export const normalizeHeader = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Pontuação de quanto um cabeçalho combina com um campo: quanto mais específico o apelido, maior. */
function score(field: RtcField, header: string): number {
  let best = 0
  for (const alias of field.aliases) {
    const words = alias.split(' ')
    if (words.every((word) => new RegExp(`(^| )${word}( |$)`).test(header))) {
      best = Math.max(best, alias === header ? words.length + 10 : words.length)
    }
  }
  return best
}

/** Liga cada campo à coluna mais parecida, sem repetir coluna, dos pares mais específicos aos menos. */
export function autoRecognize(headers: string[]): Mapping {
  const normalized = headers.map(normalizeHeader)
  const candidates: { key: FieldKey; column: number; score: number }[] = []
  for (const field of FIELDS) {
    normalized.forEach((header, column) => {
      const value = score(field, header)
      if (value > 0) candidates.push({ key: field.key, column, score: value })
    })
  }
  candidates.sort((a, b) => b.score - a.score || a.column - b.column)

  const mapping = Object.fromEntries(FIELDS.map((field) => [field.key, { kind: 'none' }])) as Mapping
  const usedColumn = new Set<number>()
  const usedField = new Set<FieldKey>()
  for (const { key, column } of candidates) {
    if (usedField.has(key) || usedColumn.has(column)) continue
    mapping[key] = { kind: 'column', index: column }
    usedField.add(key)
    usedColumn.add(column)
  }
  return mapping
}

/** Sugere o ×100 quando a coluna tem fração (algum valor entre 0 e 1) e nenhum acima de 1 nem com "%". */
export function suggestScale(values: string[]): boolean {
  let sawFraction = false
  for (const raw of values) {
    const text = raw.trim()
    if (!text) continue
    if (text.includes('%')) return false
    const number = parseNumber(text)
    if (number === null) continue
    if (number < 0 || number > 1) return false
    if (number > 0 && number < 1) sawFraction = true
  }
  return sawFraction
}
