import { formatCnpj } from '../cnpj/cnpj'
import { findInvoices, type Invoice } from '../xml/checkXml'
import { attributeOf, childElements, find, localName, parseXml, textOf, XmlSyntaxError, type XmlElement } from '../xml/parseXml'
import { formatCpf, groupKey } from './accessKey'
import { readItemTaxes, type TaxLine } from './itemTaxes'
import { formatDecimal, formatMoney } from './numbers'
import { findProtocol } from './xmlKey'

/*
 * Transforma uma nota no que a visualização mostra. Só lê: campo que não está no
 * XML fica vazio, e grupo que não está no XML não vira seção.
 */

export interface DanfeField {
  label: string
  /** Vazio quando o XML não traz a informação. */
  value: string
  /** Valor em dinheiro ou quantidade, alinhado à direita. */
  isNumber?: boolean
  /** Nomes e endereços ocupam dois espaços; a UF, menos de um. */
  size?: 'wide' | 'small'
  /** Já aparece no topo da nota e não se repete entre os campos. */
  isHeading?: boolean
  /** Parcela do valor da nota, mostrada como soma e não entre os impostos. */
  isSum?: boolean
  /** O valor que se procura primeiro. */
  isTotal?: boolean
}

/** O que identifica a nota de relance. */
export interface DanfeHeading {
  issuer: string
  number: string
  series: string
  /** Só os dígitos, para copiar. */
  key: string
  total: string
}

export interface DanfeSection {
  id: string
  title: string
  fields: DanfeField[]
}

export interface DanfeItem {
  number: string
  code: string
  name: string
  details: string
  ncm: string
  cfop: string
  unit: string
  quantity: string
  unitPrice: string
  total: string
  discount: string
  taxes: TaxLine[]
}

export interface Danfe {
  /** Ex.: "NF-e 1234". */
  label: string
  isTest: boolean
  heading: DanfeHeading
  situation: { level: 'success' | 'warning' | 'error'; text: string }
  identification: DanfeSection
  /** Emitente, destinatário, cobrança, impostos e transporte, na ordem do DANFE. */
  before: DanfeSection[]
  items: DanfeItem[]
  additional: DanfeSection[]
  /** Textos longos, com as quebras de linha do XML. */
  notes: { title: string; text: string }[]
}

export type DanfeReading =
  | { status: 'empty' }
  | { status: 'failed'; message: string }
  | { status: 'done'; root: XmlElement; invoices: Invoice[] }

/** Lê o XML sem conferir o esquema: a visualização serve também para notas com erro. */
export function readInvoices(source: string): DanfeReading {
  if (!source.trim()) return { status: 'empty' }
  try {
    const { root } = parseXml(source.replace(/^\uFEFF/, ''))
    const invoices = findInvoices(root)
    if (invoices.length) return { status: 'done', root, invoices }
    return { status: 'failed', message: `O XML carregado é <${root.name}>, que não traz uma NF-e.` }
  } catch (error) {
    if (!(error instanceof XmlSyntaxError)) throw error
    return { status: 'failed', message: `O XML está mal escrito. ${error.message}` }
  }
}

export function buildDanfe(root: XmlElement, invoice: Invoice): Danfe {
  const { infNFe, label } = invoice
  const protocol = findProtocol(root, invoice)
  return {
    label,
    isTest: textOf(infNFe, 'ide', 'tpAmb') === '2',
    heading: {
      issuer: textOf(infNFe, 'emit', 'xNome'),
      number: formatDecimal(textOf(infNFe, 'ide', 'nNF'), 0),
      series: textOf(infNFe, 'ide', 'serie'),
      key: readKey(infNFe, protocol),
      total: formatMoney(textOf(infNFe, 'total', 'ICMSTot', 'vNF')),
    },
    situation: readSituation(infNFe, protocol),
    identification: readIdentification(infNFe, protocol),
    before: [
      readIssuer(infNFe),
      readRecipient(infNFe),
      readBilling(infNFe),
      readTotals(infNFe),
      readTransport(infNFe),
    ].filter((section) => section !== null),
    items: childElements(infNFe)
      .filter((element) => localName(element) === 'det')
      .map(readItem),
    additional: [
      readPlace(infNFe, 'retirada', 'Local de retirada'),
      readPlace(infNFe, 'entrega', 'Local de entrega'),
      readOthers(infNFe),
    ].filter((section) => section !== null),
    notes: [
      { title: 'Informações complementares', text: textOf(infNFe, 'infAdic', 'infCpl') },
      { title: 'Informações de interesse do Fisco', text: textOf(infNFe, 'infAdic', 'infAdFisco') },
    ].filter(({ text }) => text.trim()),
  }
}

/* ---------- Campos ---------- */

const field = (label: string, value: string): DanfeField => ({ label, value })
const wide = (label: string, value: string): DanfeField => ({ label, value, size: 'wide' })
const stateField = (value: string): DanfeField => ({ label: 'UF', value, size: 'small' })
const money = (label: string, value: string): DanfeField => ({ label, value: formatMoney(value), isNumber: true })

const heading = (item: DanfeField): DanfeField => ({ ...item, isHeading: true })
const sum = (item: DanfeField): DanfeField => ({ ...item, isSum: true })

/** Só entra na tela quando o XML traz o valor, e ele não é zero. */
const optionalMoney = (label: string, value: string) => (Number(value) === 0 ? [] : [money(label, value)])

const childrenNamed = (element: XmlElement | undefined, name: string) =>
  element ? childElements(element).filter((child) => localName(child) === name) : []

/** CNPJ, CPF ou documento estrangeiro, o que a pessoa tiver. */
function documentOf(person: XmlElement | undefined): DanfeField {
  const cnpj = textOf(person, 'CNPJ')
  if (cnpj) return field('CNPJ', formatCnpj(cnpj))
  const cpf = textOf(person, 'CPF')
  if (cpf) return field('CPF', formatCpf(cpf))
  const foreign = textOf(person, 'idEstrangeiro')
  return foreign ? field('Documento estrangeiro', foreign) : field('CNPJ/CPF', '')
}

const streetOf = (address: XmlElement | undefined) =>
  ['xLgr', 'nro', 'xCpl', 'xBairro']
    .map((tag) => textOf(address, tag).trim())
    .filter(Boolean)
    .join(', ')

const formatZip = (zip: string) => zip.replace(/^(\d{5})(\d{3})$/, '$1-$2')
const formatPhone = (phone: string) => phone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')

/** Mantém a hora e o fuso do XML: converter mostraria um horário que não está na nota. */
function formatDate(text: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}:\d{2})(.*))?$/.exec(text)
  if (!match) return text
  const [, year, month, day, time, zone] = match
  const date = `${day}/${month}/${year}`
  return time ? `${date} ${time}${zone ? ` (${zone})` : ''}` : date
}

const addressFields = (address: XmlElement | undefined) => [
  wide('Endereço', streetOf(address)),
  field('Município', textOf(address, 'xMun')),
  stateField(textOf(address, 'UF')),
  field('CEP', formatZip(textOf(address, 'CEP'))),
]

const phoneField = (address: XmlElement | undefined) => field('Telefone', formatPhone(textOf(address, 'fone')))

/* ---------- Seções ---------- */

/** Na tabela da SEFAZ, até 200 é sucesso ou andamento; acima, recusa ou denegação. */
function readSituation(infNFe: XmlElement, protocol: XmlElement | undefined): Danfe['situation'] {
  const code = textOf(protocol, 'cStat')
  if (!code) return { level: 'warning', text: 'Sem protocolo: o XML não comprova que a nota foi autorizada' }
  if (`NFe${textOf(protocol, 'chNFe')}` !== attributeOf(infNFe, 'Id') && attributeOf(infNFe, 'Id')) {
    return { level: 'error', text: 'O protocolo do XML é de outra nota' }
  }
  const text = [code, textOf(protocol, 'xMotivo')].filter(Boolean).join(' - ')
  if (code === '100' || code === '150') return { level: 'success', text }
  return { level: Number(code) > 200 ? 'error' : 'warning', text }
}

const readKey = (infNFe: XmlElement, protocol: XmlElement | undefined) =>
  attributeOf(infNFe, 'Id').replace(/^NFe/, '') || textOf(protocol, 'chNFe')

const OPERATIONS: Record<string, string> = { 0: '0 - Entrada', 1: '1 - Saída' }

function readIdentification(infNFe: XmlElement, protocol: XmlElement | undefined): DanfeSection {
  const ide = find(infNFe, 'ide')
  const type = textOf(ide, 'tpNF')
  // Até o leiaute 2.00, data e hora vinham separadas.
  const issued = textOf(ide, 'dhEmi') || textOf(ide, 'dEmi')
  const oldMovement = [formatDate(textOf(ide, 'dSaiEnt')), textOf(ide, 'hSaiEnt')].filter(Boolean).join(' ')
  const protocolText = [textOf(protocol, 'nProt'), formatDate(textOf(protocol, 'dhRecbto'))].filter(Boolean).join(', em ')
  return {
    id: 'identification',
    title: 'Identificação da nota',
    fields: [
      heading(field('Número', formatDecimal(textOf(ide, 'nNF'), 0))),
      heading(field('Série', textOf(ide, 'serie'))),
      field('Modelo', textOf(ide, 'mod')),
      field('Operação', OPERATIONS[type] ?? type),
      field('Emissão', formatDate(issued)),
      field('Saída ou entrada', formatDate(textOf(ide, 'dhSaiEnt')) || oldMovement),
      wide('Natureza da operação', textOf(ide, 'natOp')),
      wide('Protocolo de autorização', protocolText),
      heading(wide('Chave de acesso', groupKey(readKey(infNFe, protocol)))),
    ],
  }
}

function readIssuer(infNFe: XmlElement): DanfeSection {
  const issuer = find(infNFe, 'emit')
  return {
    id: 'issuer',
    title: 'Emitente',
    fields: [
      heading(wide('Razão social', textOf(issuer, 'xNome'))),
      wide('Nome fantasia', textOf(issuer, 'xFant')),
      documentOf(issuer),
      field('Inscrição estadual', textOf(issuer, 'IE')),
      ...addressFields(find(issuer, 'enderEmit')),
      phoneField(find(issuer, 'enderEmit')),
    ],
  }
}

/** A NFC-e pode não ter destinatário. */
function readRecipient(infNFe: XmlElement): DanfeSection | null {
  const recipient = find(infNFe, 'dest')
  if (!recipient) return null
  return {
    id: 'recipient',
    title: 'Destinatário ou remetente',
    fields: [
      wide('Nome ou razão social', textOf(recipient, 'xNome')),
      documentOf(recipient),
      field('Inscrição estadual', textOf(recipient, 'IE')),
      ...addressFields(find(recipient, 'enderDest')),
      ...(textOf(recipient, 'enderDest', 'fone') ? [phoneField(find(recipient, 'enderDest'))] : []),
    ],
  }
}

function readBilling(infNFe: XmlElement): DanfeSection | null {
  const billing = find(infNFe, 'cobr')
  if (!billing) return null
  const invoice = find(billing, 'fat')
  return {
    id: 'billing',
    title: 'Fatura e duplicatas',
    fields: [
      ...(invoice
        ? [
            field('Fatura', textOf(invoice, 'nFat')),
            money('Valor original', textOf(invoice, 'vOrig')),
            money('Desconto', textOf(invoice, 'vDesc')),
            money('Valor líquido', textOf(invoice, 'vLiq')),
          ]
        : []),
      ...childrenNamed(billing, 'dup').map((item) => {
        const due = formatDate(textOf(item, 'dVenc'))
        const label = ['Duplicata', textOf(item, 'nDup'), due && `para ${due}`].filter(Boolean).join(' ')
        return { ...money(label, textOf(item, 'vDup')), size: 'wide' as const }
      }),
    ],
  }
}

function readTotals(infNFe: XmlElement): DanfeSection {
  const total = find(infNFe, 'total')
  const icms = (tag: string) => textOf(total, 'ICMSTot', tag)
  const services = find(total, 'ISSQNtot')
  const reform = find(total, 'IBSCBSTot')
  return {
    id: 'totals',
    title: 'Cálculo dos impostos',
    fields: [
      money('Base do ICMS', icms('vBC')),
      money('Valor do ICMS', icms('vICMS')),
      money('Base do ICMS ST', icms('vBCST')),
      money('Valor do ICMS ST', icms('vST')),
      ...optionalMoney('ICMS desonerado', icms('vICMSDeson')),
      ...optionalMoney('FCP', icms('vFCP')),
      ...optionalMoney('FCP ST', icms('vFCPST')),
      ...optionalMoney('ICMS para a UF de destino', icms('vICMSUFDest')),
      ...optionalMoney('ICMS monofásico', icms('vICMSMono')),
      ...optionalMoney('ICMS monofásico retido', icms('vICMSMonoReten')),
      ...optionalMoney('Imposto de importação', icms('vII')),
      money('IPI', icms('vIPI')),
      ...optionalMoney('IPI devolvido', icms('vIPIDevol')),
      money('PIS', icms('vPIS')),
      money('COFINS', icms('vCOFINS')),
      ...(services ? [money('Serviços', textOf(services, 'vServ')), money('ISS', textOf(services, 'vISS'))] : []),
      ...optionalMoney('Imposto Seletivo', textOf(total, 'ISTot', 'vIS')),
      ...(reform
        ? [
            money('Base do IBS e da CBS', textOf(reform, 'vBCIBSCBS')),
            money('IBS', textOf(reform, 'gIBS', 'vIBS')),
            money('CBS', textOf(reform, 'gCBS', 'vCBS')),
            ...optionalMoney('IBS monofásico', textOf(reform, 'gMono', 'vIBSMono')),
            ...optionalMoney('CBS monofásica', textOf(reform, 'gMono', 'vCBSMono')),
          ]
        : []),
      ...optionalMoney('Tributos aproximados', icms('vTotTrib')),
      sum(money('Produtos', icms('vProd'))),
      sum(money('Frete', icms('vFrete'))),
      sum(money('Seguro', icms('vSeg'))),
      sum(money('Outras despesas', icms('vOutro'))),
      sum(money('Desconto', icms('vDesc'))),
      { ...sum(money('Valor total da nota', icms('vNF'))), isTotal: true },
      ...optionalMoney('Total com IBS, CBS e IS', textOf(total, 'vNFTot')).map(sum),
    ],
  }
}

/** Tabela do campo modFrete no esquema oficial. */
const FREIGHT_MODES: Record<string, string> = {
  0: 'Por conta do remetente (CIF)',
  1: 'Por conta do destinatário (FOB)',
  2: 'Por conta de terceiros',
  3: 'Próprio, do remetente',
  4: 'Próprio, do destinatário',
  9: 'Sem transporte',
}

function readTransport(infNFe: XmlElement): DanfeSection | null {
  const transport = find(infNFe, 'transp')
  if (!transport) return null
  const mode = textOf(transport, 'modFrete')
  const carrier = find(transport, 'transporta')
  const vehicle = find(transport, 'veicTransp')
  const volumes = childrenNamed(transport, 'vol')
  return {
    id: 'transport',
    title: 'Transportador e volumes',
    fields: [
      wide('Modalidade do frete', [mode, FREIGHT_MODES[mode]].filter(Boolean).join(' - ')),
      ...(carrier
        ? [
            wide('Transportador', textOf(carrier, 'xNome')),
            documentOf(carrier),
            field('Inscrição estadual', textOf(carrier, 'IE')),
            wide('Endereço', textOf(carrier, 'xEnder')),
            field('Município', textOf(carrier, 'xMun')),
            stateField(textOf(carrier, 'UF')),
          ]
        : []),
      ...(vehicle
        ? [field('Placa', [textOf(vehicle, 'placa'), textOf(vehicle, 'UF')].filter(Boolean).join(' - '))]
        : []),
      ...volumes.flatMap((volume, index) => readVolume(volume, volumes.length > 1 ? ` (volume ${index + 1})` : '')),
    ],
  }
}

const readVolume = (volume: XmlElement, suffix: string): DanfeField[] => [
  { label: `Quantidade${suffix}`, value: formatDecimal(textOf(volume, 'qVol'), 0), isNumber: true },
  field(`Espécie${suffix}`, textOf(volume, 'esp')),
  ...(textOf(volume, 'marca') ? [field(`Marca${suffix}`, textOf(volume, 'marca'))] : []),
  ...(textOf(volume, 'nVol') ? [field(`Numeração${suffix}`, textOf(volume, 'nVol'))] : []),
  { label: `Peso bruto (kg)${suffix}`, value: formatDecimal(textOf(volume, 'pesoB'), 3), isNumber: true },
  { label: `Peso líquido (kg)${suffix}`, value: formatDecimal(textOf(volume, 'pesoL'), 3), isNumber: true },
]

function readItem(item: XmlElement): DanfeItem {
  const product = find(item, 'prod')
  return {
    number: attributeOf(item, 'nItem'),
    code: textOf(product, 'cProd'),
    name: textOf(product, 'xProd'),
    details: textOf(item, 'infAdProd'),
    ncm: textOf(product, 'NCM'),
    cfop: textOf(product, 'CFOP'),
    unit: textOf(product, 'uCom'),
    quantity: formatDecimal(textOf(product, 'qCom'), 0),
    unitPrice: formatDecimal(textOf(product, 'vUnCom'), 2),
    total: formatDecimal(textOf(product, 'vProd'), 2),
    discount: formatDecimal(textOf(product, 'vDesc'), 2),
    taxes: readItemTaxes(find(item, 'imposto')),
  }
}

function readPlace(infNFe: XmlElement, tag: string, title: string): DanfeSection | null {
  const place = find(infNFe, tag)
  if (!place) return null
  return {
    id: tag,
    title,
    fields: [
      ...(textOf(place, 'xNome') ? [wide('Nome', textOf(place, 'xNome'))] : []),
      documentOf(place),
      wide('Endereço', streetOf(place)),
      field('Município', textOf(place, 'xMun')),
      stateField(textOf(place, 'UF')),
    ],
  }
}

function readOthers(infNFe: XmlElement): DanfeSection | null {
  const purchase = find(infNFe, 'compra')
  const info = find(infNFe, 'infAdic')
  const fields = [
    ...childrenNamed(find(infNFe, 'ide'), 'NFref').flatMap((reference) => {
      const key = textOf(reference, 'refNFe') || textOf(reference, 'refCTe')
      return key ? [wide('Nota referenciada', groupKey(key))] : []
    }),
    field('Pedido', textOf(purchase, 'xPed')),
    field('Contrato', textOf(purchase, 'xCont')),
    field('Nota de empenho', textOf(purchase, 'xNEmp')),
    ...[...childrenNamed(info, 'obsCont'), ...childrenNamed(info, 'obsFisco')].map((note) =>
      wide(attributeOf(note, 'xCampo') || 'Observação', textOf(note, 'xTexto')),
    ),
  ].filter(({ value }) => value)
  return fields.length ? { id: 'others', title: 'Outras informações', fields } : null
}
