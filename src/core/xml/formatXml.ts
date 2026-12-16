import type { XmlElement, XmlNode, XmlTree } from './parseXml'

export interface FormattedXml {
  text: string
  /** Elemento que começa em cada linha (a partir de 1) do texto formatado. */
  elements: Map<number, XmlElement>
  /** Linha de cada elemento no texto formatado. */
  lines: Map<XmlElement, number>
}

const isBlank = (node: XmlNode) => node.kind === 'text' && !node.raw.trim()

const openingTag = ({ name, attributes, selfClosing }: XmlElement) =>
  `<${name}${attributes.map((attribute) => ` ${attribute.name}=${attribute.raw}`).join('')}${selfClosing ? '/' : ''}>`

/**
 * Elementos com texto são copiados sem mudança: ali, qualquer espaço faz parte
 * do conteúdo. Só os que contêm apenas outras tags podem ser reorganizados.
 */
function keepsContent(element: XmlElement): boolean {
  const { attributes, children } = element
  if (attributes.some(({ name, raw }) => name === 'xml:space' && raw.slice(1, -1) === 'preserve')) return true
  return (
    children.every((node) => node.kind === 'text' || node.kind === 'cdata') ||
    children.some((node) => node.kind === 'cdata' || (node.kind === 'text' && !isBlank(node)))
  )
}

/** O texto sai sempre em UTF-8, então a declaração precisa dizer o mesmo. */
const declareUtf8 = (raw: string) =>
  /^<\?xml\s/i.test(raw) ? raw.replace(/(\sencoding\s*=\s*)(["'])[^"']*\2/i, '$1$2UTF-8$2') : raw

/** Codificação escrita na declaração <?xml ...?>, se houver. */
export function declaredEncoding({ nodes }: XmlTree): string {
  const [first] = nodes
  if (first?.kind !== 'markup' || !/^<\?xml\s/i.test(first.raw)) return ''
  return /\sencoding\s*=\s*["']([^"']*)/i.exec(first.raw)?.[1] ?? ''
}

/** Uma tag por linha, com o recuo indicado. Só mudam os espaços entre as tags. */
export function indentXml(source: string, { nodes }: XmlTree, indent: string): FormattedXml {
  const output: string[] = []
  const elements = new Map<number, XmlElement>()
  const lines = new Map<XmlElement, number>()
  let line = 1

  const push = (text: string, depth: number) => {
    output.push(indent.repeat(depth) + text)
    line += text.split('\n').length
  }

  const write = (node: XmlNode, depth: number): void => {
    if (isBlank(node)) return
    if (node.kind !== 'element') return push(declareUtf8(node.raw), depth)

    elements.set(line, node)
    lines.set(node, line)
    const opening = openingTag(node)
    if (node.selfClosing) return push(opening, depth)
    if (keepsContent(node)) {
      for (const inner of descendants(node)) lines.set(inner, line)
      return push(opening + innerSource(source, node), depth)
    }
    push(opening, depth)
    for (const child of node.children) write(child, depth + 1)
    push(`</${node.name}>`, depth)
  }

  for (const node of nodes) write(node, 0)
  return { text: output.join('\n'), elements, lines }
}

/** Tudo em uma linha, sem espaços entre as tags. */
export function compactXml(source: string, { nodes }: XmlTree): string {
  const write = (node: XmlNode): string => {
    if (isBlank(node)) return ''
    if (node.kind !== 'element') return declareUtf8(node.raw)
    const opening = openingTag(node)
    if (node.selfClosing) return opening
    if (keepsContent(node)) return opening + innerSource(source, node)
    return `${opening}${node.children.map(write).join('')}</${node.name}>`
  }
  return nodes.map(write).join('')
}

/** Conteúdo e fechamento exatamente como foram colados. */
function innerSource(source: string, element: XmlElement): string {
  const [first] = element.children
  return first ? source.slice(first.start, element.end) : `</${element.name}>`
}

function* descendants(element: XmlElement): Generator<XmlElement> {
  for (const node of element.children) {
    if (node.kind !== 'element') continue
    yield node
    yield* descendants(node)
  }
}
