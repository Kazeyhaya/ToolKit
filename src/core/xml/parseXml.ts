/**
 * Leitura do XML que guarda cada trecho como foi colado, para a formatação
 * mexer só nos espaços entre as tags.
 */

export interface XmlElement {
  kind: 'element'
  name: string
  /** Atributos como foram escritos, ainda com as aspas. */
  attributes: { name: string; raw: string }[]
  children: XmlNode[]
  parent: XmlElement | null
  selfClosing: boolean
  /** Posição no texto colado, do "<" de abertura ao fim do fechamento. */
  start: number
  end: number
}

export interface XmlText {
  /** "markup" reúne comentários, instruções e DOCTYPE. */
  kind: 'text' | 'cdata' | 'markup'
  raw: string
  start: number
}

export type XmlNode = XmlElement | XmlText

export interface XmlTree {
  root: XmlElement
  /** Tudo o que está no nível mais alto, inclusive a raiz. */
  nodes: XmlNode[]
}

/** Erro de escrita do XML, com a posição no texto colado. */
export class XmlSyntaxError extends Error {
  offset: number

  constructor(message: string, offset: number) {
    super(message)
    this.offset = offset
  }
}

const NAME = /[\p{L}_:][\p{L}\p{N}_:.·-]*/uy
const SPACE = /\s*/y
const ATTRIBUTE_VALUE = /"[^"<]*"|'[^'<]*'/y
const ENTITY = /&(?!(?:#\d+|#x[\da-f]+|[\p{L}_:][\p{L}\p{N}_:.-]*);)/iu
const MARKUP = [
  { open: '<!--', close: '-->', kind: 'markup', label: 'comentário' },
  { open: '<![CDATA[', close: ']]>', kind: 'cdata', label: 'bloco CDATA' },
  { open: '<?', close: '?>', kind: 'markup', label: 'instrução <?' },
] as const

export function parseXml(source: string): XmlTree {
  const nodes: XmlNode[] = []
  let root: XmlElement | null = null
  let current: XmlElement | null = null
  let position = 0

  const match = (pattern: RegExp): string => {
    pattern.lastIndex = position
    const found = pattern.exec(source)?.[0] ?? ''
    position += found.length
    return found
  }

  const add = (node: XmlNode) => {
    if (current) current.children.push(node)
    else nodes.push(node)
  }

  const readText = () => {
    const start = position
    const next = source.indexOf('<', position)
    position = next < 0 ? source.length : next
    const raw = source.slice(start, position)
    if (!current && raw.trim()) {
      const offset = start + raw.search(/\S/)
      throw new XmlSyntaxError(
        root ? 'Há texto depois do fim do XML.' : 'O XML precisa começar com uma tag, mas há um texto antes.',
        offset,
      )
    }
    checkEntities(raw, start)
    if (current || raw.trim()) add({ kind: 'text', raw, start })
  }

  const readMarkup = (): boolean => {
    const type = MARKUP.find(({ open }) => source.startsWith(open, position))
    const start = position
    if (type) {
      const end = source.indexOf(type.close, position + type.open.length)
      if (end < 0) throw new XmlSyntaxError(`O ${type.label} foi aberto e não foi fechado com ${type.close}`, start)
      position = end + type.close.length
      if (type.kind === 'cdata' && !current) throw new XmlSyntaxError('Há texto fora da tag principal.', start)
      if (/^<\?xml\s/i.test(source.slice(start, position)) && source.slice(0, start).trim()) {
        throw new XmlSyntaxError('A declaração <?xml ...?> só pode aparecer no começo. Há dois XML colados juntos?', start)
      }
    } else if (source.startsWith('<!DOCTYPE', position)) {
      position = findDoctypeEnd(source, position)
    } else return false
    add({ kind: type?.kind ?? 'markup', raw: source.slice(start, position), start })
    return true
  }

  const readClosing = () => {
    const start = position
    position += 2
    const name = match(NAME)
    match(SPACE)
    if (!current) throw new XmlSyntaxError(`A tag </${name}> fecha algo que não foi aberto.`, start)
    if (name !== current.name) {
      throw new XmlSyntaxError(
        `A tag <${current.name}>, aberta na linha ${lineAt(source, current.start)}, deveria ser fechada aqui, mas veio </${name}>.`,
        start,
      )
    }
    if (source[position] !== '>') throw new XmlSyntaxError(`Falta o ">" no fim de </${name}.`, start)
    position++
    current.end = position
    current = current.parent
  }

  const readOpening = () => {
    const start = position
    position++
    const name = match(NAME)
    if (!name) {
      throw new XmlSyntaxError('Há um "<" que não abre uma tag. Dentro de um texto, ele deve ser escrito como &lt;', start)
    }
    if (root && !current) {
      throw new XmlSyntaxError(
        `O XML já terminou em </${root.name}>, mas há outra tag <${name}>. Cole um XML de cada vez.`,
        start,
      )
    }
    const element: XmlElement = {
      kind: 'element',
      name,
      attributes: [],
      children: [],
      parent: current,
      selfClosing: false,
      start,
      end: start,
    }
    for (;;) {
      const space = match(SPACE)
      if (source.startsWith('/>', position)) {
        element.selfClosing = true
        position += 2
        break
      }
      if (source[position] === '>') {
        position++
        break
      }
      const at = position
      const attribute = match(NAME)
      if (!attribute || !space) throw new XmlSyntaxError(`A tag <${name}> não foi fechada com ">".`, start)
      match(SPACE)
      if (source[position] !== '=') throw new XmlSyntaxError(`O atributo ${attribute} de <${name}> está sem valor.`, at)
      position++
      match(SPACE)
      const raw = match(ATTRIBUTE_VALUE)
      if (!raw) {
        throw new XmlSyntaxError(`O valor do atributo ${attribute} de <${name}> precisa estar entre aspas.`, at)
      }
      checkEntities(raw, position - raw.length)
      if (element.attributes.some((other) => other.name === attribute)) {
        throw new XmlSyntaxError(`O atributo ${attribute} aparece duas vezes em <${name}>.`, at)
      }
      element.attributes.push({ name: attribute, raw })
    }
    element.end = position
    add(element)
    root ??= element
    if (!element.selfClosing) current = element
  }

  while (position < source.length) {
    if (source[position] !== '<') readText()
    else if (source.startsWith('</', position)) readClosing()
    else if (!readMarkup()) readOpening()
  }

  // O TypeScript não acompanha as atribuições feitas dentro das funções acima.
  const open = current as XmlElement | null
  if (open) throw new XmlSyntaxError(`A tag <${open.name}> foi aberta e não foi fechada. O XML está incompleto?`, open.start)
  const found = root as XmlElement | null
  if (!found) throw new XmlSyntaxError('Nenhuma tag encontrada.', 0)
  return { root: found, nodes }
}

function checkEntities(raw: string, start: number): void {
  const index = raw.search(ENTITY)
  if (index >= 0) {
    throw new XmlSyntaxError('Há um "&" solto. Em XML, ele deve ser escrito como &amp;', start + index)
  }
}

/** O DOCTYPE pode trazer declarações entre colchetes, com outros ">" dentro. */
function findDoctypeEnd(source: string, start: number): number {
  let depth = 0
  for (let i = start; i < source.length; i++) {
    if (source[i] === '[') depth++
    else if (source[i] === ']') depth--
    else if (source[i] === '>' && depth <= 0) return i + 1
  }
  throw new XmlSyntaxError('O DOCTYPE não foi fechado.', start)
}

/** Linha (a partir de 1) de uma posição do texto. */
export function lineAt(source: string, offset: number): number {
  let line = 1
  for (let i = source.indexOf('\n'); i >= 0 && i < offset; i = source.indexOf('\n', i + 1)) line++
  return line
}

/* ---------- Consulta ---------- */

/** Nome sem o prefixo do namespace: "ds:Signature" vira "Signature". */
export const localName = (element: XmlElement) => element.name.slice(element.name.indexOf(':') + 1)

export const childElements = (element: XmlElement): XmlElement[] =>
  element.children.filter((node) => node.kind === 'element')

/** Segue um caminho de nomes a partir do elemento e devolve o primeiro que existir. */
export function find(element: XmlElement | undefined, ...path: string[]): XmlElement | undefined {
  let found = element
  for (const name of path) found = found && childElements(found).find((child) => localName(child) === name)
  return found
}

/** Todos os elementos com esse nome, em qualquer nível. */
export function findAll(element: XmlElement, name: string): XmlElement[] {
  const inner = childElements(element).flatMap((child) => findAll(child, name))
  return localName(element) === name ? [element, ...inner] : inner
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const decode = (raw: string) =>
  raw.replace(/&(#x?)?([\da-z]+);/gi, (entity, number: string | undefined, name: string) => {
    if (!number) return ENTITIES[name] ?? entity
    const code = Number.parseInt(name, number === '#' ? 10 : 16)
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity
  })

/** Texto de um elemento sem filhos. Vazio quando ele não existe. */
export function textOf(element: XmlElement | undefined, ...path: string[]): string {
  const target = find(element, ...path)
  if (!target) return ''
  return target.children
    .map((node) => (node.kind === 'text' ? decode(node.raw) : node.kind === 'cdata' ? node.raw.slice(9, -3) : ''))
    .join('')
}

export function attributeOf(element: XmlElement, name: string): string {
  const raw = element.attributes.find((attribute) => attribute.name === name)?.raw
  return raw ? decode(raw.slice(1, -1)) : ''
}
