import type { IssueLevel } from '../types'
import { accessKeyDigit, isCnpj, isCpf, isGtin, UF_CODES } from './documents'
import { attributeOf, childElements, find, localName, textOf, type XmlElement } from './parseXml'

/**
 * Regras da SEFAZ que dá para conferir só com o XML. As que dependem de consulta
 * (cadastro, duplicidade, NCM vigente) ficam de fora.
 *
 * "error" é usado quando a regra não tem exceção; "warning", quando a UF ou o
 * tipo de operação pode dispensá-la.
 */

export interface Finding {
  level: IssueLevel
  message: string
  /** Número da rejeição da SEFAZ. */
  code?: number
  /** Onde está o problema. */
  element?: XmlElement
}

type Report = (level: IssueLevel, message: string, element?: XmlElement, code?: number) => void

const HOMOLOGATION_NAME = 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL'

/** `infNFe` é o grupo principal da nota. */
export function checkNfeRules(infNFe: XmlElement): Finding[] {
  const findings: Finding[] = []
  const report: Report = (level, message, element, code) =>
    findings.push({ level, message: code ? `Rejeição ${code}: ${message}` : message, code, element })

  const items = childElements(infNFe).filter((element) => localName(element) === 'det')
  checkAccessKey(infNFe, report)
  checkParties(infNFe, report)
  for (const item of items) checkItem(infNFe, item, report)

  // Notas complementares, de ajuste, de crédito e de débito têm regras próprias para os totais.
  if (['1', '4'].includes(textOf(infNFe, 'ide', 'finNFe'))) {
    checkSums(infNFe, items, report)
    checkGrandTotal(infNFe, items, report)
  }
  return findings
}

/* ---------- Chave de acesso ---------- */

function checkAccessKey(infNFe: XmlElement, report: Report): void {
  const id = attributeOf(infNFe, 'Id')
  if (!id) return // o esquema já aponta a falta
  if (!id.startsWith('NFe')) return report('error', 'o Id da nota não começa com "NFe".', infNFe, 227)

  const key = id.slice(3)
  if (key.length !== 44) return
  const digit = accessKeyDigit(key)
  if (key[43] !== digit) {
    report('error', `o dígito verificador da chave de acesso deveria ser ${digit}, mas é ${key[43]}.`, infNFe, 253)
  }

  const ide = find(infNFe, 'ide')
  const issued = textOf(ide, 'dhEmi')
  const issuer = textOf(infNFe, 'emit', 'CNPJ') || textOf(infNFe, 'emit', 'CPF')
  const parts: [tag: string, label: string, start: number, expected: string][] = [
    ['cUF', 'UF', 0, textOf(ide, 'cUF')],
    ['dhEmi', 'ano e mês da emissão', 2, issued.slice(2, 4) + issued.slice(5, 7)],
    ['emit', 'CNPJ do emitente', 6, issuer && issuer.padStart(14, '0')],
    ['mod', 'modelo', 20, textOf(ide, 'mod')],
    ['serie', 'série', 22, pad(textOf(ide, 'serie'), 3)],
    ['nNF', 'número da nota', 25, pad(textOf(ide, 'nNF'), 9)],
    ['tpEmis', 'tipo de emissão', 34, textOf(ide, 'tpEmis')],
    ['cNF', 'código numérico', 35, textOf(ide, 'cNF')],
    ['cDV', 'dígito verificador', 43, textOf(ide, 'cDV')],
  ]
  for (const [tag, label, start, expected] of parts) {
    const found = key.slice(start, start + expected.length)
    if (!expected || found === expected) continue
    const element = tag === 'emit' ? find(infNFe, 'emit', 'CNPJ') : find(ide, tag)
    report('error', `${label} na chave de acesso é ${found}, mas na nota é ${expected}.`, element, 502)
  }
}

const pad = (text: string, size: number) => text && text.padStart(size, '0')

/* ---------- Emitente e destinatário ---------- */

function checkParties(infNFe: XmlElement, report: Report): void {
  const ide = find(infNFe, 'ide')
  const issuer = find(infNFe, 'emit')
  const recipient = find(infNFe, 'dest')

  const issuerCnpj = textOf(issuer, 'CNPJ')
  if (issuerCnpj && !isCnpj(issuerCnpj)) {
    report('error', `o CNPJ do emitente (${issuerCnpj}) é inválido.`, find(issuer, 'CNPJ'), 207)
  }
  const recipientCnpj = textOf(recipient, 'CNPJ')
  if (recipientCnpj && !isCnpj(recipientCnpj)) {
    report('error', `o CNPJ do destinatário (${recipientCnpj}) é inválido.`, find(recipient, 'CNPJ'), 208)
  }
  const recipientCpf = textOf(recipient, 'CPF')
  if (recipientCpf && !isCpf(recipientCpf)) {
    report('error', `o CPF do destinatário (${recipientCpf}) é inválido.`, find(recipient, 'CPF'), 237)
  }

  const uf = textOf(issuer, 'enderEmit', 'UF')
  const ufCode = textOf(ide, 'cUF')
  if (UF_CODES[uf] && ufCode && UF_CODES[uf] !== ufCode) {
    report('error', `cUF é ${ufCode}, mas o emitente é de ${uf} (código ${UF_CODES[uf]}).`, find(ide, 'cUF'), 226)
  }

  const name = textOf(recipient, 'xNome')
  const isTest = textOf(ide, 'tpAmb') === '2' && textOf(ide, 'mod') === '55'
  if (isTest && recipient && name !== HOMOLOGATION_NAME) {
    report(
      'error',
      `em homologação, o nome do destinatário precisa ser "${HOMOLOGATION_NAME}".`,
      find(recipient, 'xNome') ?? recipient,
      598,
    )
  }
}

/* ---------- Itens ---------- */

/** Primeiro dígito do CFOP: sentido da operação e destino. */
const DESTINATIONS: Record<string, { id: string; label: string; code: number }> = {
  1: { id: '1', label: 'interna', code: 733 },
  2: { id: '2', label: 'interestadual', code: 732 },
  3: { id: '3', label: 'com o exterior', code: 731 },
}

function checkItem(infNFe: XmlElement, item: XmlElement, report: Report): void {
  const ide = find(infNFe, 'ide')
  const product = find(item, 'prod')
  const cfopElement = find(product, 'CFOP')
  const cfop = textOf(cfopElement)

  if (/^[1-7]\d{3}$/.test(cfop) && cfop[0] !== '4') {
    const isInbound = Number(cfop[0]) <= 3
    const type = textOf(ide, 'tpNF')
    if (type === '1' && isInbound) report('error', `o CFOP ${cfop} é de entrada, mas a nota é de saída.`, cfopElement, 518)
    if (type === '0' && !isInbound) report('error', `o CFOP ${cfop} é de saída, mas a nota é de entrada.`, cfopElement, 519)

    const destination = DESTINATIONS[isInbound ? cfop[0] : Number(cfop[0]) - 4]
    const idDest = textOf(ide, 'idDest')
    if (idDest && destination.id !== idDest) {
      report(
        'warning',
        `o CFOP ${cfop} é de operação ${destination.label}, mas idDest é ${idDest}.`,
        cfopElement,
        destination.code,
      )
    }
  }

  for (const [tag, code] of [['cEAN', 611], ['cEANTrib', 612]] as const) {
    const gtin = textOf(product, tag)
    if (/^\d+$/.test(gtin) && !isGtin(gtin)) {
      report('error', `o código de barras ${gtin} tem o dígito verificador errado.`, find(product, tag), code)
    }
  }

  if (textOf(ide, 'finNFe') !== '1') return
  const total = decimal(textOf(product, 'vProd'))
  for (const [quantity, price, code] of [['qCom', 'vUnCom', 629], ['qTrib', 'vUnTrib', 630]] as const) {
    const expected = decimal(textOf(product, quantity)) * decimal(textOf(product, price))
    if (differs(total, expected)) {
      report('warning', `vProd é ${money(total)}, mas ${quantity} × ${price} dá ${money(expected)}.`, find(product, 'vProd'), code)
    }
  }

  const icms = find(item, 'imposto', 'ICMS')
  const tax = icms && childElements(icms)[0]
  if (tax && ['ICMS00', 'ICMS10', 'ICMS20'].includes(localName(tax))) {
    const value = decimal(textOf(tax, 'vICMS'))
    const expected = (decimal(textOf(tax, 'vBC')) * decimal(textOf(tax, 'pICMS'))) / 100
    if (differs(value, expected)) {
      report('warning', `vICMS é ${money(value)}, mas vBC × pICMS dá ${money(expected)}.`, find(tax, 'vICMS'), 528)
    }
  }
}

/* ---------- Totais ---------- */

/** Valor de um item para cada total da nota. `undefined` quando o item não participa. */
type ItemValue = (item: XmlElement) => XmlElement | undefined

const product = (tag: string): ItemValue => (item) => find(item, 'prod', tag)
const isService = (item: XmlElement) => Boolean(find(item, 'imposto', 'ISSQN'))

/** Os grupos de ICMS, PIS e COFINS têm um único filho, que muda com a situação tributária. */
const taxValue = (group: string, tag: string): ItemValue => (item) => {
  const tax = find(item, 'imposto', group)
  return tax && find(childElements(tax)[0], tag)
}

const goodsOnly = (read: ItemValue): ItemValue => (item) => (isService(item) ? undefined : read(item))

const SUMS: [tag: string, label: string, code: number, value: ItemValue][] = [
  ['vBC', 'da base do ICMS', 531, taxValue('ICMS', 'vBC')],
  ['vICMS', 'do ICMS', 532, taxValue('ICMS', 'vICMS')],
  ['vICMSDeson', 'do ICMS desonerado', 795, taxValue('ICMS', 'vICMSDeson')],
  ['vBCST', 'da base do ICMS-ST', 533, taxValue('ICMS', 'vBCST')],
  ['vST', 'do ICMS-ST', 534, taxValue('ICMS', 'vICMSST')],
  [
    'vProd',
    'dos produtos',
    564,
    goodsOnly((item) => (textOf(item, 'prod', 'indTot') === '0' ? undefined : find(item, 'prod', 'vProd'))),
  ],
  ['vFrete', 'do frete', 535, product('vFrete')],
  ['vSeg', 'do seguro', 536, product('vSeg')],
  ['vDesc', 'do desconto', 537, product('vDesc')],
  ['vII', 'do II', 601, (item) => find(item, 'imposto', 'II', 'vII')],
  ['vIPI', 'do IPI', 538, (item) => find(item, 'imposto', 'IPI', 'IPITrib', 'vIPI')],
  ['vPIS', 'do PIS', 602, goodsOnly(taxValue('PIS', 'vPIS'))],
  ['vCOFINS', 'da COFINS', 603, goodsOnly(taxValue('COFINS', 'vCOFINS'))],
  ['vOutro', 'de outras despesas', 604, product('vOutro')],
]

function checkSums(infNFe: XmlElement, items: XmlElement[], report: Report): void {
  const totals = find(infNFe, 'total', 'ICMSTot')
  for (const [tag, label, code, value] of SUMS) {
    const element = find(totals, tag)
    if (!element) continue
    const total = cents(textOf(element))
    const sum = items.reduce((result, item) => result + cents(textOf(value(item))), 0)
    if (Math.abs(total - sum) >= 1) {
      report(
        'error',
        `o total ${label} (${tag}) é ${money(total / 100)}, mas a soma dos itens dá ${money(sum / 100)}.`,
        element,
        code,
      )
    }
  }
}

const ADDED = ['vProd', 'vST', 'vFCPST', 'vICMSMonoReten', 'vFrete', 'vSeg', 'vOutro', 'vII', 'vIPI', 'vIPIDevol']

function checkGrandTotal(infNFe: XmlElement, items: XmlElement[], report: Report): void {
  const totals = find(infNFe, 'total', 'ICMSTot')
  const element = find(totals, 'vNF')
  if (!element) return
  const read = (tag: string) => cents(textOf(totals, tag))
  const sumWhen = (group: string, flag: string, tag: string) =>
    items.reduce((sum, item) => {
      const tax = find(item, 'imposto', group)
      const source = group === 'ICMS' ? tax && childElements(tax)[0] : tax
      return textOf(source, flag) === '1' ? sum + cents(textOf(source, tag)) : sum
    }, 0)

  const base =
    ADDED.reduce((sum, tag) => sum + read(tag), 0) -
    read('vDesc') +
    cents(textOf(infNFe, 'total', 'ISSQNtot', 'vServ')) +
    sumWhen('PISST', 'indSomaPISST', 'vPIS') +
    sumWhen('COFINSST', 'indSomaCOFINSST', 'vCOFINS')

  // O ICMS desonerado só é abatido quando o item diz isso; notas antigas abatiam sempre.
  const expected = base - sumWhen('ICMS', 'indDeduzDeson', 'vICMSDeson')
  const total = cents(textOf(element))
  if (Math.abs(total - expected) >= 1 && total !== base - read('vICMSDeson')) {
    report(
      'warning',
      `o total da nota (vNF) é ${money(total / 100)}, mas produtos, impostos e despesas menos descontos dão ${money(expected / 100)}.`,
      element,
      610,
    )
  }
}

/* ---------- Números ---------- */

/** Campo ausente vale zero. Valor mal escrito vira NaN, que nenhuma regra acusa: o esquema já o aponta. */
const decimal = (text: string) => Number(text)
const cents = (text: string) => Math.round(decimal(text) * 100)

/** A SEFAZ tolera um centavo de arredondamento nas multiplicações. */
const differs = (value: number, expected: number) => Math.abs(value - expected) > 0.01 + 1e-6

const money = (value: number) =>
  value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
