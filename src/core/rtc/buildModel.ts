/**
 * Transforma o resultado da normalização nas linhas das abas IBS_CBS e Produtos
 * do modelo do iCompany. As alíquotas e reduções saem como fração (0,9% → 0,009),
 * somando IBS UF e Municipal numa única alíquota de IBS, como o modelo espera.
 */

import type { NormalizationResult, TaxFields } from './engine'

/** Uma célula pronta: texto, número (fração nas de porcentagem) ou vazia. */
export type ModelCell = string | number | ''

export interface ModelData {
  /** Linhas da aba IBS_CBS, uma por NCM, alinhadas às 14 colunas. */
  ibsCbs: ModelCell[][]
  /** Linhas da aba Produtos, uma por produto, alinhadas às 5 colunas. */
  produtos: ModelCell[][]
}

/** Lê uma alíquota guardada como texto ("0.9000") em número; vazio vira 0. */
const num = (rate: string) => (rate ? Number(rate) : 0)

/** Porcentagem guardada (0,9) para a fração do modelo (0,009), sem ruído de ponto flutuante. */
const fraction = (percent: number) => Math.round((percent / 100) * 1e8) / 1e8

/** IBS total do modelo = IBS UF + IBS Municipal. */
const ibsAliq = (tax: TaxFields) => fraction(num(tax.ibsUfAliq) + num(tax.ibsMunAliq))

/** Redução de IBS: a da UF, ou a Municipal quando a da UF não foi informada. */
const ibsReduc = (tax: TaxFields) => fraction(num(tax.ibsUfReduc) || num(tax.ibsMunReduc))

export function buildModel(result: NormalizationResult): ModelData {
  const taxByCode = new Map(result.rules.map((rule) => [rule.code, rule.tax]))
  const codeBySignature = new Map(result.rules.map((rule) => [rule.signature, rule.code]))
  const ruleByNcm = new Map(result.ncms.map((ncm) => [ncm.ncm, ncm.ruleCode]))

  // A primeira descrição encontrada para cada NCM entra como "Descrição (opcional)".
  const descByNcm = new Map<string, string>()
  for (const product of result.products) {
    if (product.descricao && !descByNcm.has(product.ncm)) descByNcm.set(product.ncm, product.descricao)
  }

  const ibsCbs: ModelCell[][] = result.ncms.map(({ ncm, ruleCode }) => {
    const tax = taxByCode.get(ruleCode)!
    return [
      ncm,
      descByNcm.get(ncm) ?? '',
      tax.cstIbsCbs,
      tax.cClassTrib,
      ibsAliq(tax),
      fraction(num(tax.cbsAliq)),
      ibsReduc(tax),
      fraction(num(tax.cbsReduc)),
      '', // Exceção art. 146: preenchida à mão, não vem dos dados do cliente.
      '',
      '',
      '',
      '',
      '',
    ]
  })

  const produtos: ModelCell[][] = result.products.map((product) => {
    const ncmCode = ruleByNcm.get(product.ncm)
    const ownCode = codeBySignature.get(product.signature)
    const diverge = ncmCode && ownCode && ownCode !== ncmCode
    return [
      product.codigo,
      product.descricao,
      product.ncm,
      '', // Tabela de ICMS: não vem do normalizador de IBS/CBS.
      diverge ? `Diverge da regra do NCM — usa ${ownCode}` : '',
    ]
  })

  return { ibsCbs, produtos }
}
