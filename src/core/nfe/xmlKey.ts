import { formatCnpj } from '../cnpj/cnpj'
import { findInvoices, type Invoice } from '../xml/checkXml'
import { attributeOf, find, findAll, parseXml, textOf, XmlSyntaxError, type XmlElement } from '../xml/parseXml'
import { formatCpf, groupKey, hasKeyFormat, splitKey } from './accessKey'

/** Uma informação que está na chave e também no XML. */
export interface KeyComparison {
  label: string
  inKey: string
  inXml: string
  result: 'match' | 'different' | 'missing'
}

export interface XmlKey {
  /** Ex.: "NF-e 1234". */
  label: string
  /** Vazia quando o XML não traz a chave. */
  key: string
  /** Posição da nota no XML. Ausente quando o XML tem a chave, mas não a nota. */
  invoice?: number
  comparisons: KeyComparison[]
}

const keyOfId = (infNFe: XmlElement) => attributeOf(infNFe, 'Id').replace(/^NFe/, '')

/** Protocolo da nota. Ele fica ao lado da NFe, e não dentro dela. */
export function findProtocol(root: XmlElement, { nfe, infNFe }: Invoice): XmlElement | undefined {
  const key = keyOfId(infNFe)
  return (
    findAll(root, 'infProt').find((protocol) => textOf(protocol, 'chNFe') === key) ??
    // O de outra nota também interessa: a diferença é apontada na comparação.
    (nfe.parent ? find(nfe.parent, 'protNFe', 'infProt') : undefined)
  )
}

/** Chaves de acesso do XML: uma por nota ou, sem nota, as citadas no retorno ou no evento. */
export function findXmlKeys(root: XmlElement, invoices: Invoice[]): XmlKey[] {
  if (!invoices.length) {
    const keys = new Set(findAll(root, 'chNFe').map((element) => textOf(element).trim()))
    return [...keys].filter(Boolean).map((key) => ({ label: 'Chave citada no XML', key, comparisons: [] }))
  }
  return invoices.map((invoice, index) => {
    const id = keyOfId(invoice.infNFe)
    const protocolKey = textOf(findProtocol(root, invoice), 'chNFe').trim()
    const key = id || protocolKey
    const comparisons = compareKey(key, id && protocolKey, invoice.infNFe)
    return { label: invoice.label, key, invoice: index, comparisons }
  })
}

export interface XmlKeyReading {
  keys: XmlKey[]
  /** Por que nenhuma chave foi encontrada. */
  problem?: string
}

/** Lê as chaves direto do texto do XML. Sem XML, não há chave nem problema. */
export function readXmlKeys(source: string): XmlKeyReading {
  if (!source.trim()) return { keys: [] }
  try {
    const { root } = parseXml(source.replace(/^\uFEFF/, ''))
    const keys = findXmlKeys(root, findInvoices(root))
    return keys.some(({ key }) => key) ? { keys } : { keys: [], problem: 'O XML carregado não traz uma chave de acesso.' }
  } catch (error) {
    if (!(error instanceof XmlSyntaxError)) throw error
    return { keys: [], problem: `O XML carregado está mal escrito. ${error.message}` }
  }
}

function compareKey(key: string, protocolKey: string, infNFe: XmlElement): KeyComparison[] {
  const ide = find(infNFe, 'ide')
  // Fora do formato, as posições não significam nada.
  const inKey = splitKey(hasKeyFormat(key) ? key : '')
  const cnpj = textOf(infNFe, 'emit', 'CNPJ')
  const cpf = textOf(infNFe, 'emit', 'CPF')
  // Até o leiaute 2.00, a data de emissão era dEmi, sem hora.
  const issued = textOf(ide, 'dhEmi') || textOf(ide, 'dEmi')
  const [, year, month] = /^\d{2}(\d{2})-(\d{2})/.exec(issued) ?? []

  return [
    cpf && !cnpj
      ? compare('CPF do emitente', inKey.issuer.slice(3), cpf, formatCpf)
      : compare('CNPJ do emitente', inKey.issuer, cnpj, formatCnpj),
    compare('Modelo', inKey.model, textOf(ide, 'mod')),
    compare('Série', inKey.series, pad(textOf(ide, 'serie'), 3), dropZeros),
    compare('Número', inKey.number, pad(textOf(ide, 'nNF'), 9), dropZeros),
    compare('Mês da emissão', inKey.year + inKey.month, year ? year + month : '', showMonth),
    ...(protocolKey ? [compare('Chave no protocolo', key, protocolKey, groupKey)] : []),
  ]
}

function compare(label: string, inKey: string, inXml: string, show = (value: string) => value): KeyComparison {
  return {
    label,
    inKey: inKey && show(inKey),
    inXml: inXml && show(inXml),
    result: !inKey || !inXml ? 'missing' : inKey === inXml ? 'match' : 'different',
  }
}

const pad = (text: string, size: number) => text && text.padStart(size, '0')
const dropZeros = (value: string) => value.replace(/^0+(?=.)/, '')
/** "2612" vira "12/2026". */
const showMonth = (value: string) => `${value.slice(2)}/20${value.slice(0, 2)}`
