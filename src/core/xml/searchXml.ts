import { attributeOf, localName, type XmlElement } from './parseXml'

/** Busca no XML formatado, para o modo de análise: onde aparece, em que linha e em que campo. */

/** Tudo, só os nomes dos campos (as tags) ou só os valores (conteúdo e atributos). */
export type XmlSearchScope = 'all' | 'names' | 'values'

export interface XmlMatch {
  /** Linha do texto formatado, a partir de 1. */
  line: number
  /** Posição no texto inteiro, para selecionar no editor. */
  from: number
  to: number
}

/** Mais que isso não ajuda a achar nada: a lista avisa que parou. */
export const MAX_MATCHES = 2000

/** Os trechos de uma linha em que a busca vale, conforme o escopo. */
function segmentsOf(line: string, scope: XmlSearchScope): [start: number, end: number][] {
  if (scope === 'all') return [[0, line.length]]
  const found: [number, number][] = []
  const collect = (pattern: RegExp) => {
    for (const match of line.matchAll(pattern)) {
      const start = match.index + match[0].indexOf(match[1])
      found.push([start, start + match[1].length])
    }
  }
  if (scope === 'names') collect(/<\/?([\w.:-]+)/g)
  else {
    collect(/>([^<]+)</g)
    collect(/=\s*"([^"]*)"/g)
  }
  return found
}

/** Sem diferenciar maiúsculas. Uma busca vazia não acha nada. */
export function searchXml(text: string, query: string, scope: XmlSearchScope): XmlMatch[] {
  const wanted = query.trim().toLowerCase()
  if (!wanted) return []
  const matches: XmlMatch[] = []
  let offset = 0
  let number = 0
  for (const line of text.split('\n')) {
    number++
    const lower = line.toLowerCase()
    for (const [start, end] of segmentsOf(line, scope)) {
      let at = lower.indexOf(wanted, start)
      while (at >= 0 && at + wanted.length <= end) {
        matches.push({ line: number, from: offset + at, to: offset + at + wanted.length })
        if (matches.length >= MAX_MATCHES) return matches
        at = lower.indexOf(wanted, at + wanted.length)
      }
    }
    offset += line.length + 1
  }
  return matches
}

/** Onde o campo fica na nota, ex.: "infNFe › det 3 › prod › vOutro". O item vem do nItem. */
export function xmlPath(element: XmlElement): string {
  const names: string[] = []
  for (let current: XmlElement | null = element; current; current = current.parent) {
    const item = localName(current) === 'det' ? attributeOf(current, 'nItem') : ''
    names.unshift(item ? `det ${item}` : localName(current))
  }
  // A raiz (NFe, nfeProc) e o primeiro nível se repetem em todas as linhas: só ocupam espaço.
  return names.slice(names.length > 3 ? 1 : 0).join(' › ')
}

/** O campo da linha. Numa linha de fechamento, como </prod>, o campo que ela fecha. */
export function elementAt(elements: Map<number, XmlElement>, line: number, lineText: string): XmlElement | undefined {
  const closing = /^\s*<\/([\w.:-]+)/.exec(lineText)?.[1]
  for (let current = line; current > 0; current--) {
    let element = elements.get(current)
    if (!element) continue
    if (!closing) return element
    while (element && element.name !== closing) element = element.parent ?? undefined
    return element
  }
  return undefined
}

/**
 * Em que linha do texto colado cada campo começa. Serve quando o XML mostrado é o próprio
 * texto, durante a edição, e não o formatado: os erros vão para as linhas certas.
 */
export function sourceLines(source: string, root: XmlElement): { byLine: Map<number, XmlElement>; lineOf: Map<XmlElement, number> } {
  const byLine = new Map<number, XmlElement>()
  const lineOf = new Map<XmlElement, number>()
  let line = 1
  let counted = 0
  const visit = (element: XmlElement) => {
    // Os campos vêm na ordem do texto: basta contar as quebras de linha desde o anterior.
    for (let at = source.indexOf('\n', counted); at >= 0 && at < element.start; at = source.indexOf('\n', at + 1)) line++
    counted = Math.max(counted, element.start)
    lineOf.set(element, line)
    if (!byLine.has(line)) byLine.set(line, element)
    for (const child of element.children) if (child.kind === 'element') visit(child)
  }
  visit(root)
  return { byLine, lineOf }
}
