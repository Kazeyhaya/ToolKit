import { plural } from '../text'
import type { Issue } from '../types'
import { compactXml, declaredEncoding, indentXml, type FormattedXml } from './formatXml'
import { checkNfeRules } from './nfeRules'
import type { SchemaError } from './nfeSchema'
import {
  attributeOf,
  childElements,
  find,
  findAll,
  lineAt,
  localName,
  parseXml,
  textOf,
  XmlSyntaxError,
  type XmlElement,
} from './parseXml'
import { rejectionHelp } from './rejectionHelp'
import { translateSchemaMessage } from './schemaMessages'

const SCHEMA_VERSION = '4.00'
/** Na tabela da SEFAZ, os códigos até 200 são de sucesso ou andamento; acima, de recusa. */
const LAST_ACCEPTED = 200
const NFE_ROOTS = ['NFe', 'nfeProc', 'enviNFe']

/** Uma nota do XML: avulsa, autorizada ou dentro de um lote. */
export interface Invoice {
  /** Ex.: "NF-e 1234". */
  label: string
  nfe: XmlElement
  infNFe: XmlElement
}

/** XML lido e formatado, pronto para ser conferido. */
export interface XmlReading {
  /** O texto lido, sem a marca de UTF-8 do começo. As posições dos campos são nele. */
  source: string
  formatted: FormattedXml
  compact: string
  root: XmlElement
  invoices: Invoice[]
  /** É uma NF-e ou NFC-e na versão do esquema disponível. */
  hasSchema: boolean
  issues: Issue[]
  stats: string[]
}

export type XmlResult = { ok: true; reading: XmlReading } | { ok: false; issue: Issue }

/** Lê e formata. Não depende do validador de esquema, que é carregado à parte. */
export function readXml(pasted: string, indent: string): XmlResult {
  const source = pasted.replace(/^\uFEFF/, '')
  try {
    const tree = parseXml(source)
    const { root } = tree
    const invoices = findInvoices(root)
    const versions = new Set(invoices.map(({ infNFe }) => attributeOf(infNFe, 'versao')))
    const oldVersion = [...versions].find((version) => /^[123]\.\d\d$/.test(version))
    const isNfe = NFE_ROOTS.includes(localName(root))
    const issues: Issue[] = []

    if (!isNfe && findAll(root, 'cStat').length) {
      issues.push({ level: 'info', message: 'Este XML é um retorno da SEFAZ, sem a nota. Para conferir a nota, cole o XML dela.' })
    } else if (!isNfe) {
      issues.push({
        level: 'info',
        message: `<${root.name}> não é uma NF-e, uma NFC-e nem um lote. Só conferi se o XML está bem escrito.`,
      })
    } else if (oldVersion) {
      issues.push({
        level: 'info',
        message: `Esta nota usa o leiaute ${oldVersion}, que não é mais aceito. O esquema e as regras conferidos aqui são os da versão ${SCHEMA_VERSION}, então só conferi se o XML está bem escrito.`,
      })
    }
    const encoding = declaredEncoding(tree)
    if (encoding && encoding.toUpperCase() !== 'UTF-8') {
      issues.push({ level: 'info', message: `O XML declarava ${encoding}. O formatado é salvo em UTF-8 e declara UTF-8.` })
    }
    if (isSigned(root)) {
      issues.push({
        level: 'info',
        message: 'Este XML é assinado. Use o formatado só para ler: mudar os espaços invalida a assinatura. Para enviar ou importar, use o arquivo original.',
      })
    }
    return {
      ok: true,
      reading: {
        source,
        formatted: indentXml(source, tree, indent),
        compact: compactXml(source, tree),
        root,
        invoices,
        hasSchema: isNfe && !oldVersion,
        issues,
        stats: describe(root, invoices),
      },
    }
  } catch (error) {
    if (!(error instanceof XmlSyntaxError)) throw error
    return {
      ok: false,
      issue: { level: 'error', message: error.message, lines: [lineAt(source, error.offset)] },
    }
  }
}

export interface XmlReport {
  /** Avisos do arquivo inteiro. As linhas são as do XML formatado. */
  issues: Issue[]
  invoices: { label: string; issues: Issue[] }[]
}

/** Junta os erros do esquema e as regras da SEFAZ, separados por nota. */
export function buildReport(reading: XmlReading, schemaErrors: SchemaError[], checkRules: boolean): XmlReport {
  const { formatted, invoices, hasSchema } = reading
  const general = new IssueList()
  const lists = new Map(invoices.map((invoice) => [invoice.nfe, new IssueList()]))
  const ownerOf = (element: XmlElement | undefined): IssueList => {
    for (let node = element; node; node = node.parent ?? undefined) {
      const list = lists.get(node)
      if (list) return list
    }
    return general
  }

  for (const { message, line } of schemaErrors) {
    if (message.includes('No precomputed value')) continue // consequência de um erro já listado
    const element = formatted.elements.get(line)
    const isUnsigned = element && lists.has(element) && !find(element, 'Signature')
    if (isUnsigned && message.includes('Missing child') && message.includes('}Signature')) continue
    ownerOf(element).add('error', translateSchemaMessage(message), line)
  }

  for (const response of findAll(reading.root, 'cStat')) {
    const line = formatted.lines.get(response)
    const reason = textOf(response.parent ?? undefined, 'xMotivo').trim()
    const code = Number(textOf(response))
    // A nota autorizada traz o protocolo ao lado; com uma nota só, o aviso é dela.
    const list = invoices.length === 1 ? lists.get(invoices[0].nfe)! : general
    if (code > LAST_ACCEPTED) {
      list.add('error', `A SEFAZ recusou. Rejeição ${code}: ${reason.replace(/^rejei[çc][ãa]o:?\s*/i, '')}`, line, code)
    } else if (code) {
      list.add('info', `Resposta da SEFAZ gravada no XML: ${code} - ${reason}. Não consultei a situação atual.`, line)
    }
  }

  if (hasSchema) {
    for (const { nfe, infNFe } of invoices) {
      const list = lists.get(nfe)!
      if (checkRules) {
        for (const { level, message, code, element } of checkNfeRules(infNFe)) {
          list.add(level, message, element && formatted.lines.get(element), code)
        }
      }
      if (!find(nfe, 'Signature')) {
        list.add('warning', 'A nota não tem assinatura digital. O programa emissor a coloca antes do envio; sem ela, a SEFAZ recusa.')
      }
      checkProtocol(reading.root, infNFe, nfe, list, formatted)
      if (!list.has('error')) {
        list.add(
          'success',
          `Nota válida no esquema ${SCHEMA_VERSION}${checkRules ? ' e nas regras conferidas' : ''}${list.has('warning') ? ', com pontos de atenção' : ''}.`,
        )
      }
    }
  } else if (!schemaErrors.length && !general.has('error')) {
    general.add('success', 'XML bem escrito: todas as tags estão abertas e fechadas corretamente.')
  }

  // Depois de uma tag fora do lugar, o validador pula o restante do mesmo grupo.
  if (schemaErrors.some(({ message }) => message.includes('This element is not expected'))) {
    general.add('info', 'O que vem depois de uma tag fora do lugar, no mesmo grupo, não foi conferido. Corrija e confira de novo.')
  }

  for (const issue of reading.issues) general.add(issue.level, issue.message)
  return {
    issues: general.sorted(),
    invoices: invoices.map(({ label, nfe }) => ({ label, issues: lists.get(nfe)!.sorted() })),
  }
}

/** O protocolo da SEFAZ precisa ser desta nota e desta versão do conteúdo. */
function checkProtocol(
  root: XmlElement,
  infNFe: XmlElement,
  nfe: XmlElement,
  list: IssueList,
  { lines }: FormattedXml,
): void {
  const protocol = find(root, 'protNFe', 'infProt')
  if (!protocol) return
  const lineOf = (tag: string) => {
    const element = find(protocol, tag)
    return element && lines.get(element)
  }
  const key = textOf(protocol, 'chNFe')
  if (key && `NFe${key}` !== attributeOf(infNFe, 'Id')) {
    list.add('error', 'O protocolo de autorização é de outra nota: a chave de acesso é diferente.', lineOf('chNFe'))
  }
  const digest = textOf(protocol, 'digVal').trim()
  const signed = textOf(nfe, 'Signature', 'SignedInfo', 'Reference', 'DigestValue').trim()
  if (digest && signed && digest !== signed) {
    list.add('warning', 'O protocolo foi dado a outra versão desta nota: o resumo da assinatura (digVal) é diferente.', lineOf('digVal'))
  }
}

const LEVELS = ['success', 'error', 'warning', 'info'] as const

/** Reúne mensagens iguais em um aviso só, com todas as linhas. */
class IssueList {
  private issues = new Map<string, Issue & { lines: number[] }>()

  /** `rejection` é o número da rejeição, que vira um link para a base de conhecimento. */
  add(level: Issue['level'], message: string, line?: number, rejection?: number): void {
    const issue = this.issues.get(message) ?? {
      level,
      message,
      lines: [],
      ...(rejection && { help: rejectionHelp(rejection) }),
    }
    if (line && !issue.lines.includes(line)) issue.lines.push(line)
    this.issues.set(message, issue)
  }

  has = (level: Issue['level']) => [...this.issues.values()].some((issue) => issue.level === level)

  sorted(): Issue[] {
    const list = [...this.issues.values()]
    return list.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
  }
}

export function findInvoices(root: XmlElement): Invoice[] {
  const name = localName(root)
  const found =
    name === 'NFe'
      ? [root]
      : ['nfeProc', 'enviNFe'].includes(name)
        ? childElements(root).filter((element) => localName(element) === 'NFe')
        : []
  return found.flatMap((nfe) => {
    const infNFe = find(nfe, 'infNFe')
    if (!infNFe) return []
    const type = textOf(infNFe, 'ide', 'mod') === '65' ? 'NFC-e' : 'NF-e'
    return [{ label: `${type} ${textOf(infNFe, 'ide', 'nNF')}`.trim(), nfe, infNFe }]
  })
}

function isSigned(element: XmlElement): boolean {
  return localName(element) === 'Signature' || childElements(element).some(isSigned)
}

function describe(root: XmlElement, invoices: Invoice[]): string[] {
  if (!invoices.length) return [`<${root.name}>`]
  if (invoices.length > 1) return [plural(invoices.length, 'nota', 'notas')]
  const [{ label, infNFe }] = invoices
  const items = childElements(infNFe).filter((element) => localName(element) === 'det').length
  const total = Number(textOf(infNFe, 'total', 'ICMSTot', 'vNF'))
  const series = textOf(infNFe, 'ide', 'serie')
  return [
    label,
    ...(series ? [`série ${series}`] : []),
    plural(items, 'item', 'itens'),
    ...(total ? [total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })] : []),
  ]
}
