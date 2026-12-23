/**
 * Monta os produtos a partir do mapeamento e agrupa a tributação em regras:
 * cada combinação distinta vira uma regra (R001, R002...), cada NCM recebe a regra
 * da maioria dos seus produtos, e os produtos que divergem viram exceções.
 */

import type { FieldKey, Mapping } from './fields'
import { cleanNcm, formatRate, onlyDigits, padCode, parseNumber } from './values'

/** A tributação que define uma combinação. A descrição da regra não entra: ela decorre do cClassTrib. */
export interface TaxFields {
  cstIbsCbs: string
  cClassTrib: string
  descricaoRegra: string
  cbsAliq: string
  cbsReduc: string
  cbsDif: string
  ibsUfAliq: string
  ibsMunAliq: string
  ibsUfReduc: string
  ibsMunReduc: string
  ibsDif: string
  isCst: string
  isClassTrib: string
  isAliq: string
}

export interface Product {
  codigo: string
  descricao: string
  ncm: string
  tax: TaxFields
  /** Chave que iguala produtos com a mesma tributação. */
  signature: string
}

export interface Rule {
  code: string
  tax: TaxFields
  signature: string
  /** Quantos produtos caem nesta regra. */
  productCount: number
}

export interface ProductException {
  codigo: string
  descricao: string
  ruleCode: string
}

export interface NcmGroup {
  ncm: string
  /** Regra da maioria dos produtos do NCM. */
  ruleCode: string
  productCount: number
  exceptions: ProductException[]
}

export interface NormalizationResult {
  rules: Rule[]
  ncms: NcmGroup[]
  products: Product[]
}

/** Campos percentuais, que aceitam o ×100 quando a coluna vem em fração. */
export const PERCENT_KEYS: FieldKey[] = [
  'cbsAliq',
  'cbsReduc',
  'cbsDif',
  'ibsUfAliq',
  'ibsMunAliq',
  'ibsUfReduc',
  'ibsMunReduc',
  'ibsDif',
  'isAliq',
]

/** Tamanho fixo de cada código, para completar com zeros à esquerda. */
const CODE_SIZE: Partial<Record<FieldKey, number>> = {
  codigoProduto: 5,
  cstIbsCbs: 3,
  cClassTrib: 6,
  isCst: 3,
  isClassTrib: 6,
}

/** Lê o valor bruto de um campo numa linha, conforme a origem escolhida no mapeamento. */
function rawValue(source: Mapping[FieldKey], row: string[]): string {
  if (source.kind === 'fixed') return source.value.trim()
  if (source.kind === 'column') return (row[source.index] ?? '').trim()
  return ''
}

/** Converte uma linha da planilha num produto já com os valores limpos. `scale` liga o ×100 por campo. */
export function buildProduct(row: string[], mapping: Mapping, scale: Partial<Record<FieldKey, boolean>>): Product {
  const get = (key: FieldKey) => rawValue(mapping[key], row)

  const percent = (key: FieldKey) => {
    const number = parseNumber(get(key))
    return formatRate(number === null ? null : scale[key] ? number * 100 : number)
  }

  const code = (key: FieldKey) => {
    const digits = onlyDigits(get(key))
    const size = CODE_SIZE[key]
    return digits && size ? padCode(digits, size) : digits
  }

  const tax: TaxFields = {
    cstIbsCbs: code('cstIbsCbs'),
    cClassTrib: code('cClassTrib'),
    descricaoRegra: get('descricaoRegra'),
    cbsAliq: percent('cbsAliq'),
    cbsReduc: percent('cbsReduc'),
    cbsDif: percent('cbsDif'),
    ibsUfAliq: percent('ibsUfAliq'),
    ibsMunAliq: percent('ibsMunAliq'),
    ibsUfReduc: percent('ibsUfReduc'),
    ibsMunReduc: percent('ibsMunReduc'),
    ibsDif: percent('ibsDif'),
    isCst: code('isCst'),
    isClassTrib: code('isClassTrib'),
    isAliq: percent('isAliq'),
  }

  return { codigo: code('codigoProduto'), descricao: get('descricaoProduto'), ncm: cleanNcm(get('ncm')), tax, signature: signatureOf(tax) }
}

/** Chave da combinação: só a tributação, sem a descrição livre da regra. */
export function signatureOf(tax: TaxFields): string {
  return JSON.stringify([
    tax.cstIbsCbs,
    tax.cClassTrib,
    tax.cbsAliq,
    tax.cbsReduc,
    tax.cbsDif,
    tax.ibsUfAliq,
    tax.ibsMunAliq,
    tax.ibsUfReduc,
    tax.ibsMunReduc,
    tax.ibsDif,
    tax.isCst,
    tax.isClassTrib,
    tax.isAliq,
  ])
}

const ruleCode = (index: number) => 'R' + String(index + 1).padStart(3, '0')

/** Transforma linhas de dados (sem cabeçalho) em produtos. */
export function buildProducts(rows: string[][], mapping: Mapping, scale: Partial<Record<FieldKey, boolean>>): Product[] {
  return rows.map((row) => buildProduct(row, mapping, scale))
}

/** Agrupa os produtos em regras e decide a regra de cada NCM, apontando as exceções. */
export function normalize(products: Product[]): NormalizationResult {
  // Uma regra por combinação distinta, na ordem em que aparece.
  const rules: Rule[] = []
  const ruleBySignature = new Map<string, Rule>()
  for (const product of products) {
    const existing = ruleBySignature.get(product.signature)
    if (existing) existing.productCount++
    else {
      const rule: Rule = { code: ruleCode(rules.length), tax: product.tax, signature: product.signature, productCount: 1 }
      rules.push(rule)
      ruleBySignature.set(product.signature, rule)
    }
  }

  // Produtos por NCM, na ordem em que o NCM aparece.
  const byNcm = new Map<string, Product[]>()
  for (const product of products) {
    const list = byNcm.get(product.ncm)
    if (list) list.push(product)
    else byNcm.set(product.ncm, [product])
  }

  const ncms: NcmGroup[] = [...byNcm].map(([ncm, list]) => {
    const majority = majoritySignature(list)
    const exceptions = list
      .filter((product) => product.signature !== majority)
      .map((product) => ({ codigo: product.codigo, descricao: product.descricao, ruleCode: ruleBySignature.get(product.signature)!.code }))
    return { ncm, ruleCode: ruleBySignature.get(majority)!.code, productCount: list.length, exceptions }
  })

  return { rules, ncms, products }
}

/** A combinação mais frequente entre os produtos; no empate, a que apareceu primeiro. */
function majoritySignature(products: Product[]): string {
  const counts = new Map<string, number>()
  let best = products[0].signature
  let bestCount = 0
  for (const product of products) {
    const count = (counts.get(product.signature) ?? 0) + 1
    counts.set(product.signature, count)
    if (count > bestCount) {
      best = product.signature
      bestCount = count
    }
  }
  return best
}
