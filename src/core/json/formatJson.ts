import type { JsonEntry, JsonNode } from './parseJson'

/** Escreve o JSON de novo. Só mudam os espaços, e o que for pedido em `options`. */

export interface FormatJsonOptions {
  /** Recuo de cada nível. Vazio põe tudo em uma linha. */
  indent: string
  /** Deixa em uma linha os grupos pequenos, que só têm valores simples. */
  joinShort: boolean
  sortNames: boolean
  /** Mostra "ç" no lugar de ç e "/" no lugar de \/. O significado é o mesmo. */
  readable: boolean
}

const ESCAPES = /\\(?:u[dD][89abAB][0-9a-fA-F]{2}\\u[dD][c-fC-F][0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|.)/g
/** Letras, acentos, números e símbolos. Espaços e caracteres invisíveis continuam como código. */
const VISIBLE = /^[\p{L}\p{M}\p{N}\p{P}\p{S}]$/u

export const toReadable = (raw: string): string =>
  raw.includes('\\')
    ? raw.replace(ESCAPES, (escape: string) => {
        if (escape !== '\\/' && escape[1] !== 'u') return escape
        const char = JSON.parse(`"${escape}"`) as string
        return VISIBLE.test(char) && char !== '"' && char !== '\\' ? char : escape
      })
    : raw

/** Tamanho máximo de um grupo em uma linha só. */
const SHORT_GROUP = 70

const byName = new Intl.Collator('pt-BR', { numeric: true })

export function formatJson(root: JsonNode, { indent, joinShort, sortNames, readable }: FormatJsonOptions): string {
  const text = readable ? toReadable : (raw: string) => raw
  const order = (entries: JsonEntry[]) =>
    sortNames ? entries.toSorted((a, b) => byName.compare(a.name, b.name)) : entries

  const isSimple = (node: JsonNode): boolean =>
    node.kind === 'object' ? !node.entries.length : node.kind !== 'array' || !node.items.length

  const wrap = (open: string, parts: string[], close: string, depth: number, canJoin: boolean) => {
    if (!parts.length) return open + close
    if (!indent) return open + parts.join(',') + close
    if (joinShort && canJoin && depth > 0) {
      const space = open === '{' ? ' ' : ''
      const line = open + space + parts.join(', ') + space + close
      if (line.length <= SHORT_GROUP) return line
    }
    const inner = indent.repeat(depth + 1)
    return `${open}\n${inner}${parts.join(`,\n${inner}`)}\n${indent.repeat(depth)}${close}`
  }

  const write = (node: JsonNode, depth: number): string => {
    if (node.kind === 'array') {
      const items = node.items.map((item) => write(item, depth + 1))
      return wrap('[', items, ']', depth, node.items.every(isSimple))
    }
    if (node.kind !== 'object') return node.kind === 'string' ? text(node.raw) : node.raw
    const fields = order(node.entries).map(
      ({ raw, value }) => `${text(raw)}:${indent && ' '}${write(value, depth + 1)}`,
    )
    return wrap('{', fields, '}', depth, node.entries.every(({ value }) => isSimple(value)))
  }

  return write(root, 0)
}
